"""One file with all plans and their pictures, to keep or to take to another system.

A backup is a zip file:

    backup.json          what it is, when it was made, and which plans are in it
    plans/<id>.json      a plan, the same as an exported one
    pictures/<id>.<ext>  the background pictures, and own 3D models

Home Assistant's own backup has the plans and pictures as well.
"""

import asyncio
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from http import HTTPStatus
import io
import json
import logging
import re
import tempfile
from typing import IO, Any, Final
import zipfile
import zlib

from aiohttp import web
from aiohttp.web_request import FileField
from homeassistant.components.http import KEY_HASS_USER, HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import Unauthorized
from homeassistant.util import dt as dt_util

from .images import CONTENT_TYPES, MAX_BYTES, ImageRejectedError, ImageStore
from .schema import PlanInvalidError, image_ids, parse_plan
from .storage import PlanStore, async_loaded_plans

_LOGGER = logging.getLogger(__name__)

BACKUP_URL: Final = "/api/exo_floor_planner/backup"
KIND: Final = "exo_floor_planner_backup"
VERSION: Final = 1
MANIFEST: Final = "backup.json"

MAX_FILE_BYTES: Final = 256 * 1024 * 1024
MAX_PLAN_BYTES: Final = 8 * 1024 * 1024
MAX_PLANS: Final = 100
CHUNK: Final = 256 * 1024

# It becomes the name of a file, so nothing else is allowed in it.
_PLAN_ID = re.compile(r"[0-9a-z]{1,32}")


class BackupError(Exception):
    """The file is not a backup, or it is damaged."""


class BackupTooLargeError(BackupError):
    """The file has too many bytes."""

    def __init__(self) -> None:
        """Initialize."""
        super().__init__(f"The file is larger than {MAX_FILE_BYTES // 1024**2} MB")


@dataclass(slots=True, frozen=True)
class SavedPlan:
    """A plan in a backup. The plan itself is not checked yet."""

    id: str
    name: str
    updated_at: str | None
    plan: Any


def write_backup(
    file: IO[bytes], plans: Iterable[SavedPlan], images: ImageStore, created_at: str
) -> None:
    """Write a backup. This blocks: run it in the executor."""
    plans = list(plans)
    # Files from before 1980 are allowed too.
    with zipfile.ZipFile(
        file, "w", zipfile.ZIP_DEFLATED, strict_timestamps=False
    ) as archive:
        manifest = {
            "kind": KIND,
            "version": VERSION,
            "created_at": created_at,
            "plans": [
                {"id": p.id, "name": p.name, "updated_at": p.updated_at} for p in plans
            ],
        }
        archive.writestr(MANIFEST, _dumps(manifest))
        for plan in plans:
            archive.writestr(f"plans/{plan.id}.json", _dumps(plan.plan))
        for image_id in sorted(set[str]().union(*(image_ids(p.plan) for p in plans))):
            if found := images.find(image_id):
                path, _ = found
                # Pictures are compressed already, and models are mostly pictures.
                archive.write(path, f"pictures/{path.name}", zipfile.ZIP_STORED)


def _dumps(data: Any) -> str:
    return json.dumps(data, ensure_ascii=False, indent=2)


@contextmanager
def _clear_errors() -> Iterator[None]:
    """Turn everything that a damaged or strange file can cause into one error."""
    try:
        yield
    except (
        zipfile.BadZipFile,
        zipfile.LargeZipFile,
        zlib.error,
        EOFError,
        # An unknown kind of compression.
        NotImplementedError,
        OSError,
        # A password, or lists inside lists without an end.
        RuntimeError,
        # Not JSON, or not text at all.
        ValueError,
    ) as err:
        raise BackupError("This is not a backup, or it is damaged") from err


class BackupFile:
    """A backup from somebody. All methods block: run them in the executor.

    The file can contain anything. Nothing is unpacked: only files with names that we
    know are read, and never more than what is allowed.
    """

    def __init__(self, file: IO[bytes]) -> None:
        """Open the file and read what is in it."""
        file.seek(0, 2)
        if file.tell() > MAX_FILE_BYTES:
            raise BackupTooLargeError
        file.seek(0)
        with _clear_errors():
            self._archive = zipfile.ZipFile(file)
            manifest = self._read_json(MANIFEST)
        if not isinstance(manifest, dict) or manifest.get("kind") != KIND:
            raise BackupError("This is not a backup of Exo Floor Planner")
        version = manifest.get("version")
        if not isinstance(version, int) or version > VERSION:
            raise BackupError(
                "This backup is from a newer version. Update Exo Floor Planner first"
            )
        self.created_at = _text(manifest.get("created_at"))
        self.plans = self._read_plans(manifest.get("plans"))

    def _read_plans(self, entries: Any) -> dict[str, SavedPlan]:
        if not isinstance(entries, list) or len(entries) > MAX_PLANS:
            raise BackupError("The list of plans in this backup is damaged")
        plans: dict[str, SavedPlan] = {}
        for entry in entries:
            plan_id = entry.get("id") if isinstance(entry, dict) else None
            if (
                not isinstance(plan_id, str)
                or not _PLAN_ID.fullmatch(plan_id)
                or plan_id in plans
            ):
                raise BackupError("The list of plans in this backup is damaged")
            with _clear_errors():
                plan = self._read_json(f"plans/{plan_id}.json")
            plans[plan_id] = SavedPlan(
                id=plan_id,
                name=_text(entry.get("name")) or "",
                updated_at=_text(entry.get("updated_at")),
                plan=plan,
            )
        return plans

    def _read(self, name: str, limit: int) -> bytes | None:
        try:
            info = self._archive.getinfo(name)
        except KeyError:
            return None
        with self._archive.open(info) as file:
            # What the file says about its own size can be wrong.
            data = file.read(limit + 1)
        if len(data) > limit:
            raise BackupError(f"{name} in this backup is too large")
        return data

    def _read_json(self, name: str) -> Any:
        if (data := self._read(name, MAX_PLAN_BYTES)) is None:
            raise BackupError(f"{name} is missing in this backup")
        return json.loads(data)

    def _picture_name(self, image_id: str) -> str | None:
        for extension in CONTENT_TYPES:
            name = f"pictures/{image_id}.{extension}"
            if name in self._archive.NameToInfo:
                return name
        return None

    def missing_pictures(self, plan: Any, images: ImageStore) -> int:
        """Count the pictures and models of a plan that are neither here nor there."""
        return sum(
            images.find(image_id) is None and self._picture_name(image_id) is None
            for image_id in image_ids(plan)
        )

    def restore_pictures(self, plan: Any, images: ImageStore) -> int:
        """Store the pictures and models of a plan, and return how many are missing.

        They keep their id. A picture that is there already is never replaced.
        """
        missing = 0
        for image_id in image_ids(plan):
            if images.find(image_id):
                continue
            name = self._picture_name(image_id)
            try:
                with _clear_errors():
                    data = self._read(name, MAX_BYTES) if name else None
                if data is None:
                    missing += 1
                    continue
                images.add(io.BytesIO(data), image_id)
            except (BackupError, ImageRejectedError) as err:
                # A plan without its background is better than no plan.
                _LOGGER.warning("Can not restore picture %s: %s", image_id, err)
                missing += 1
        return missing


def _text(value: Any) -> str | None:
    return value[:100] if isinstance(value, str) else None


def _describe(
    backup: BackupFile, current: dict[str, dict[str, Any]], images: ImageStore
) -> dict[str, Any]:
    """Say what is in a backup, compared to the plans that are here now."""
    found = []
    for saved in backup.plans.values():
        problem = None
        floors = rooms = 0
        plan = saved.plan
        try:
            plan = parse_plan(saved.plan)
        except PlanInvalidError as err:
            problem = str(err)
        else:
            floors = len(plan["floors"])
            rooms = sum(len(floor["rooms"]) for floor in plan["floors"])
        here = current.get(saved.id)
        found.append(
            {
                "id": saved.id,
                "name": plan["name"] if problem is None else saved.name,
                "updated_at": saved.updated_at,
                "floors": floors,
                "rooms": rooms,
                "missing_pictures": backup.missing_pictures(saved.plan, images),
                "problem": problem,
                "existing": here
                and {
                    "name": here["name"],
                    "updated_at": here["updated_at"],
                    "same": problem is None and here["plan"] == plan,
                },
            }
        )
    return {"created_at": backup.created_at, "plans": found}


class _BackupView(HomeAssistantView):
    """What all addresses for backups have in common."""

    def __init__(self, hass: HomeAssistant, images: ImageStore) -> None:
        """Initialize."""
        self._hass = hass
        self._images = images

    def _plans(self, request: web.Request) -> PlanStore:
        if not request[KEY_HASS_USER].is_admin:
            raise Unauthorized
        if (plans := async_loaded_plans(self._hass)) is None:
            raise web.HTTPServiceUnavailable(text="Exo Floor Planner is not running")
        return plans


class BackupView(_BackupView):
    """Sends a backup. The browser downloads it with a signed path."""

    url = BACKUP_URL
    name = "api:exo_floor_planner:backup"

    async def get(self, request: web.Request) -> web.StreamResponse:
        """Send all plans and their pictures as one file."""
        plans = self._plans(request)
        now = dt_util.now()
        saved = [
            SavedPlan(p["id"], p["name"], p["updated_at"], p["plan"])
            for p in plans.async_current().values()
        ]

        def make() -> tuple[IO[bytes], int]:
            file = tempfile.TemporaryFile()  # noqa: SIM115
            try:
                write_backup(file, saved, self._images, now.isoformat())
                size = file.tell()
                file.seek(0)
            except BaseException:
                file.close()
                raise
            return file, size

        file, size = await self._hass.async_add_executor_job(make)
        try:
            response = web.StreamResponse(
                headers={
                    "Content-Type": "application/zip",
                    "Content-Length": str(size),
                    "Content-Disposition": (
                        f'attachment; filename="exo-floor-planner-{now.date()}.zip"'
                    ),
                    "Cache-Control": "no-store",
                    "X-Content-Type-Options": "nosniff",
                }
            )
            await response.prepare(request)
            while chunk := await self._hass.async_add_executor_job(file.read, CHUNK):
                await response.write(chunk)
            await response.write_eof()
        finally:
            await self._hass.async_add_executor_job(file.close)
        return response


class BackupRestoreView(_BackupView):
    """Receives a backup: first to look at it, then to restore plans from it."""

    url = BACKUP_URL + "/{action:check|restore}"
    name = "api:exo_floor_planner:backup:restore"

    def __init__(self, hass: HomeAssistant, images: ImageStore) -> None:
        """Initialize."""
        super().__init__(hass, images)
        self._lock = asyncio.Lock()

    async def post(self, request: web.Request, action: str) -> web.Response:
        """Read the form field `file`, and for restoring also `plans`, a list of ids."""
        plans = self._plans(request)
        # A little more than the file, for the form around it.
        request._client_max_size = MAX_FILE_BYTES + 64 * 1024  # noqa: SLF001
        try:
            try:
                form = await request.post()
            except web.HTTPRequestEntityTooLarge as err:
                raise BackupTooLargeError from err
            field = form.get("file")
            if not isinstance(field, FileField):
                raise BackupError("The form has no file")
            # One at a time: a backup needs memory.
            async with self._lock:
                backup = await self._hass.async_add_executor_job(BackupFile, field.file)
                if action == "check":
                    result = await self._hass.async_add_executor_job(
                        _describe, backup, plans.async_current(), self._images
                    )
                else:
                    user = request[KEY_HASS_USER].name
                    result = await self._async_restore(
                        backup, _chosen(form.get("plans"), backup), plans, user
                    )
        except BackupTooLargeError as err:
            return self.json_message(
                str(err), HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "too_large"
            )
        except BackupError as err:
            return self.json_message(str(err), HTTPStatus.BAD_REQUEST, "bad_backup")
        return self.json(result)

    async def _async_restore(
        self,
        backup: BackupFile,
        chosen: list[SavedPlan],
        plans: PlanStore,
        user: str | None,
    ) -> dict[str, Any]:
        def check() -> list[dict[str, Any]]:
            try:
                return [parse_plan(saved.plan) for saved in chosen]
            except PlanInvalidError as err:
                raise BackupError(str(err)) from err

        # Everything is checked before anything is changed.
        parsed = await self._hass.async_add_executor_job(check)
        missing = 0
        summaries = []
        for saved, plan in zip(chosen, parsed, strict=True):
            missing += await self._hass.async_add_executor_job(
                backup.restore_pictures, plan, self._images
            )
            summaries.append(await plans.async_put(saved.id, plan, user))
        return {"plans": summaries, "missing_pictures": missing}


def _chosen(field: Any, backup: BackupFile) -> list[SavedPlan]:
    """Return the plans that somebody chose."""
    try:
        ids = json.loads(field)
    except (TypeError, ValueError, RecursionError) as err:
        raise BackupError("The form does not say which plans to restore") from err
    if not isinstance(ids, list) or not ids:
        raise BackupError("The form does not say which plans to restore")
    try:
        return [backup.plans[plan_id] for plan_id in dict.fromkeys(ids)]
    except (KeyError, TypeError) as err:
        raise BackupError("There is no such plan in this backup") from err
