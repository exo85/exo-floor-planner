"""Stores plans in Home Assistant, with a revision number and older versions.

Every plan has its own file in `.storage`, so a big plan does not slow down the others.
A small index file lists them. Removing the integration keeps these files.
"""

import logging
import secrets
from typing import Any, Final, TypedDict

from homeassistant.auth.models import User
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DOMAIN, SIGNAL_CHANGED, SIGNAL_LOADED
from .rights import can_edit, can_open, keep_rights
from .schema import PlanInvalidError, image_ids, parse_plan

_LOGGER = logging.getLogger(__name__)

STORAGE_VERSION: Final = 1
MAX_VERSIONS: Final = 10


class Version(TypedDict):
    """One saved state of a plan."""

    revision: int
    updated_at: str
    updated_by: str | None
    plan: dict[str, Any]


class Record(TypedDict):
    """What is stored for a plan. `history` has the newest version first."""

    id: str
    current: Version
    history: list[Version]


class Summary(TypedDict):
    """What a list of plans shows."""

    id: str
    name: str
    revision: int
    updated_at: str
    updated_by: str | None
    problem: str | None


class PlanNotFoundError(Exception):
    """There is no such plan or version."""


class RevisionConflictError(Exception):
    """Somebody else saved the plan in the meantime."""


class PlanStore:
    """Keeps all plans in memory and on disk."""

    def __init__(self, hass: HomeAssistant) -> None:
        """Initialize without reading anything."""
        self._hass = hass
        self._index: Store[dict[str, list[str]]] = Store(hass, STORAGE_VERSION, DOMAIN)
        self._records: dict[str, Record] = {}
        # Plans on disk that can not be shown: broken, or made by a newer version.
        self._problems: dict[str, str] = {}

    def _file(self, plan_id: str) -> Store[Record]:
        return Store(self._hass, STORAGE_VERSION, f"{DOMAIN}.plan_{plan_id}")

    async def async_load(self) -> None:
        """Read all plans, and bring old ones to the current format."""
        index = await self._index.async_load() or {"plans": []}
        for plan_id in index["plans"]:
            record = await self._file(plan_id).async_load()
            if record is None:
                _LOGGER.error("The file of plan %s is missing", plan_id)
                continue
            self._records[plan_id] = record
            try:
                record["current"]["plan"] = parse_plan(record["current"]["plan"])
            except PlanInvalidError as err:
                # The file stays as it is, so nothing is lost.
                _LOGGER.error("Can not use plan %s: %s", plan_id, err)
                self._problems[plan_id] = str(err)
        async_dispatcher_send(self._hass, SIGNAL_LOADED, self)

    @callback
    def async_list(self) -> list[Summary]:
        """Return all plans, oldest first."""
        return [self._summary(record) for record in self._records.values()]

    def _summary(self, record: Record) -> Summary:
        current = record["current"]
        plan = current["plan"]
        return {
            "id": record["id"],
            "name": str(plan.get("name", "")) if isinstance(plan, dict) else "",
            "revision": current["revision"],
            "updated_at": current["updated_at"],
            "updated_by": current["updated_by"],
            "problem": self._problems.get(record["id"]),
        }

    def _record(self, plan_id: str) -> Record:
        if (record := self._records.get(plan_id)) is None:
            raise PlanNotFoundError(f"There is no plan {plan_id}")
        return record

    @callback
    def async_access(self, plan_id: str, user: User) -> tuple[bool, bool]:
        """Return whether somebody may open a plan, and whether they may change it."""
        plan = self._record(plan_id)["current"]["plan"]
        if plan_id in self._problems:
            # Nobody can say who may see it.
            return user.is_admin, user.is_admin
        return (
            can_open(plan, user.id, user.is_admin),
            can_edit(plan, user.id, user.is_admin),
        )

    @callback
    def async_edits_any(self, user: User) -> bool:
        """Return whether somebody may change at least one plan."""
        return user.is_admin or any(
            self.async_access(plan_id, user)[1] for plan_id in self._records
        )

    @callback
    def async_current(self) -> dict[str, dict[str, Any]]:
        """Return all plans as they are now, with their id and name.

        Also those that can not be shown: a newer version may be able to.
        """
        return {
            record["id"]: {**self._summary(record), "plan": record["current"]["plan"]}
            for record in self._records.values()
        }

    @callback
    def async_get(self, plan_id: str, revision: int | None = None) -> Version:
        """Return a plan, or an older version of it."""
        record = self._record(plan_id)
        if revision is None or revision == record["current"]["revision"]:
            if plan_id in self._problems:
                raise PlanNotFoundError(self._problems[plan_id])
            return record["current"]
        for version in record["history"]:
            if version["revision"] == revision:
                return {**version, "plan": _parse_old(version["plan"])}
        raise PlanNotFoundError(f"Version {revision} is not stored any more")

    @callback
    def async_versions(self, plan_id: str) -> list[dict[str, Any]]:
        """Return all versions that are still stored, newest first."""
        record = self._record(plan_id)
        return [
            {key: value for key, value in version.items() if key != "plan"}
            for version in (record["current"], *record["history"])
        ]

    async def async_create(self, data: Any, user: str | None) -> Summary:
        """Store a new plan."""
        return await self._async_add(secrets.token_hex(8), data, user)

    async def async_put(self, plan_id: str, data: Any, user: str | None) -> Summary:
        """Store a plan from a backup under its old id, so that cards still find it.

        A plan that is there gets a new version. The one from before stays in its list
        of earlier versions.
        """
        if (record := self._records.get(plan_id)) is None:
            return await self._async_add(plan_id, data, user)
        return await self.async_save(plan_id, record["current"]["revision"], data, user)

    async def _async_add(self, plan_id: str, data: Any, user: str | None) -> Summary:
        plan = parse_plan(data)
        record: Record = {
            "id": plan_id,
            "current": _version(1, user, plan),
            "history": [],
        }
        await self._file(plan_id).async_save(record)
        self._records[plan_id] = record
        await self._async_save_index()
        return self._changed(record)

    async def async_save(
        self,
        plan_id: str,
        base_revision: int,
        data: Any,
        user: str | None,
        *,
        keep: bool = False,
    ) -> Summary:
        """Store a new version, if nobody else did since `base_revision`.

        With `keep`, it does not change who may see and edit what.
        """
        record = self._record(plan_id)
        current = record["current"]
        if base_revision != current["revision"]:
            raise RevisionConflictError(
                f"The plan was changed in the meantime (version {current['revision']},"
                f" your changes are based on version {base_revision})"
            )
        plan = parse_plan(data)
        if keep and plan_id not in self._problems:
            plan = keep_rights(current["plan"], plan)
        # Replace the record before waiting for the disk, so that a second save that
        # comes in right now sees the new revision.
        new: Record = {
            "id": plan_id,
            "current": _version(current["revision"] + 1, user, plan),
            "history": [current, *record["history"]][:MAX_VERSIONS],
        }
        problem = self._problems.pop(plan_id, None)
        self._records[plan_id] = new
        try:
            await self._file(plan_id).async_save(new)
        except BaseException:
            self._records[plan_id] = record
            if problem is not None:
                self._problems[plan_id] = problem
            raise
        return self._changed(new)

    async def async_restore(
        self, plan_id: str, revision: int, base_revision: int, user: str | None
    ) -> Summary:
        """Make an older version the current one. This is a new version as well."""
        version = self.async_get(plan_id, revision)
        return await self.async_save(
            plan_id, base_revision, version["plan"], user, keep=True
        )

    async def async_delete(self, plan_id: str) -> None:
        """Delete a plan with all its versions."""
        self._record(plan_id)
        del self._records[plan_id]
        self._problems.pop(plan_id, None)
        await self._async_save_index()
        await self._file(plan_id).async_remove()
        async_dispatcher_send(self._hass, SIGNAL_CHANGED, plan_id, None)

    async def _async_save_index(self) -> None:
        await self._index.async_save({"plans": list(self._records)})

    @callback
    def async_used_images(self) -> set[str]:
        """Return all background pictures that a plan or an older version uses."""
        return {
            image_id
            for record in self._records.values()
            for version in (record["current"], *record["history"])
            for image_id in image_ids(version["plan"])
        }

    def _changed(self, record: Record) -> Summary:
        summary = self._summary(record)
        async_dispatcher_send(self._hass, SIGNAL_CHANGED, record["id"], summary)
        return summary


@callback
def async_loaded_plans(hass: HomeAssistant) -> PlanStore | None:
    """Return the plans, or None when the integration is not running."""
    for entry in hass.config_entries.async_entries(DOMAIN):
        if entry.state is ConfigEntryState.LOADED:
            return entry.runtime_data.plans
    return None


def _version(revision: int, user: str | None, plan: dict[str, Any]) -> Version:
    return {
        "revision": revision,
        "updated_at": dt_util.utcnow().isoformat(),
        "updated_by": user,
        "plan": plan,
    }


def _parse_old(plan: Any) -> dict[str, Any]:
    try:
        return parse_plan(plan)
    except PlanInvalidError as err:
        raise PlanNotFoundError(f"This version can not be used: {err}") from err
