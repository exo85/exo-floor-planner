"""Pictures to trace, own 3D models. Stored outside `www`, served only after login."""

import asyncio
from http import HTTPStatus
import logging
from pathlib import Path
import re
import secrets
import time
from typing import IO, Any, Final

from aiohttp import web
from aiohttp.web_request import FileField
from homeassistant.components.http import KEY_HASS_USER, HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import Unauthorized
from PIL import Image, UnidentifiedImageError

from .const import DOMAIN
from .glb import HEAD as GLB_HEAD, ModelError, check_glb
from .storage import async_loaded_plans

_LOGGER = logging.getLogger(__name__)

IMAGE_URL: Final = "/api/exo_floor_planner/images"
MAX_BYTES: Final = 15 * 1024 * 1024
MAX_SIDE: Final = 8192
# SVG is not allowed: it can contain scripts.
FORMATS: Final = {
    "PNG": ("png", "image/png"),
    "JPEG": ("jpg", "image/jpeg"),
    "WEBP": ("webp", "image/webp"),
}
MODEL: Final = ("glb", "model/gltf-binary")
CONTENT_TYPES: Final = dict([*FORMATS.values(), MODEL])
# Keep a new picture for a while, even if no saved plan uses it yet.
UNUSED_SECONDS: Final = 24 * 60 * 60

_ID = re.compile(r"[0-9a-f]{32}")


class ImageRejectedError(Exception):
    """The picture can not be used."""


class ImageTooLargeError(ImageRejectedError):
    """The file has too many bytes."""

    def __init__(self) -> None:
        """Initialize."""
        super().__init__(f"The file is larger than {MAX_BYTES // 1024**2} MB")


class ImageStore:
    """A folder with pictures and models. All methods block: use the executor."""

    def __init__(self, folder: Path) -> None:
        """Initialize."""
        self._folder = folder

    def find(self, image_id: str) -> tuple[Path, str] | None:
        """Return the file and content type of a picture."""
        if not _ID.fullmatch(image_id):
            return None
        for extension, content_type in CONTENT_TYPES.items():
            path = self._folder / f"{image_id}.{extension}"
            if path.is_file():
                return path, content_type
        return None

    def add(self, file: IO[bytes], image_id: str | None = None) -> dict[str, Any]:
        """Check a file by its content, not by its name, and store it.

        Files from a backup bring their id, because plans refer to it.
        """
        file.seek(0, 2)
        if file.tell() > MAX_BYTES:
            raise ImageTooLargeError
        file.seek(0)
        if file.read(len(GLB_HEAD)) == GLB_HEAD:
            return self._add_model(file, image_id)
        file.seek(0)
        try:
            with Image.open(file, formats=list(FORMATS)) as image:
                extension, _ = FORMATS[str(image.format)]
                width, height = image.size
                if max(width, height) > MAX_SIDE:
                    raise ImageRejectedError(
                        f"The picture is larger than {MAX_SIDE} pixels"
                    )
                image.verify()
        except (
            UnidentifiedImageError,
            Image.DecompressionBombError,
            OSError,
            SyntaxError,
            ValueError,
        ) as err:
            raise ImageRejectedError(
                "This is not a PNG, JPEG or WebP picture, or it is damaged"
            ) from err

        file.seek(0)
        image_id = self._write(file.read(), extension, image_id)
        return {"image_id": image_id, "width": width, "height": height}

    def _add_model(self, file: IO[bytes], model_id: str | None) -> dict[str, Any]:
        file.seek(0)
        data = file.read()
        try:
            check_glb(data)
        except ModelError as err:
            raise ImageRejectedError(str(err)) from err
        return {"image_id": self._write(data, MODEL[0], model_id)}

    def _write(self, data: bytes, extension: str, file_id: str | None) -> str:
        if file_id is None:
            file_id = secrets.token_hex(16)
        elif not _ID.fullmatch(file_id):
            raise ImageRejectedError("The file has a wrong name")
        self._folder.mkdir(parents=True, exist_ok=True)
        (self._folder / f"{file_id}.{extension}").write_bytes(data)
        return file_id

    def remove_unused(self, used: set[str]) -> None:
        """Delete files that no plan and no older version uses."""
        if not self._folder.is_dir():
            return
        limit = time.time() - UNUSED_SECONDS
        for path in self._folder.iterdir():
            if (
                _ID.fullmatch(path.stem)
                and path.suffix.removeprefix(".") in CONTENT_TYPES
                and path.stem not in used
                and path.stat().st_mtime < limit
            ):
                _LOGGER.debug("Deleting unused file %s", path.name)
                path.unlink(missing_ok=True)


class ImageUploadView(HomeAssistantView):
    """Receives a picture. Only for those who may edit a plan."""

    url = IMAGE_URL
    name = "api:exo_floor_planner:images"

    def __init__(self, hass: HomeAssistant, images: ImageStore) -> None:
        """Initialize."""
        self._hass = hass
        self._images = images
        self._lock = asyncio.Lock()

    async def post(self, request: web.Request) -> web.Response:
        """Store the picture from the form field `file`."""
        user = request[KEY_HASS_USER]
        plans = async_loaded_plans(self._hass)
        if not (user.is_admin or (plans and plans.async_edits_any(user))):
            raise Unauthorized
        # A little more than the picture, for the form around it.
        request._client_max_size = MAX_BYTES + 64 * 1024  # noqa: SLF001
        try:
            try:
                field = (await request.post()).get("file")
            except web.HTTPRequestEntityTooLarge as err:
                raise ImageTooLargeError from err
            if not isinstance(field, FileField):
                raise ImageRejectedError("The form has no file")
            # One at a time: big pictures need memory.
            async with self._lock:
                result = await self._hass.async_add_executor_job(
                    self._images.add, field.file
                )
        except ImageTooLargeError as err:
            return self.json_message(
                str(err), HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "too_large"
            )
        except ImageRejectedError as err:
            return self.json_message(str(err), HTTPStatus.BAD_REQUEST, "bad_image")
        return self.json(result)


class ImageView(HomeAssistantView):
    """Sends a picture to a logged-in user. `<img>` uses a signed path."""

    url = IMAGE_URL + "/{image_id}"
    name = "api:exo_floor_planner:image"

    def __init__(self, hass: HomeAssistant, images: ImageStore) -> None:
        """Initialize."""
        self._hass = hass
        self._images = images

    async def get(self, request: web.Request, image_id: str) -> web.StreamResponse:
        """Send the picture."""
        found = await self._hass.async_add_executor_job(self._images.find, image_id)
        if found is None:
            return self.json_message("Picture not found", HTTPStatus.NOT_FOUND)
        path, content_type = found
        return web.FileResponse(
            path,
            headers={
                "Content-Type": content_type,
                "Cache-Control": "private, max-age=86400",
                "X-Content-Type-Options": "nosniff",
            },
        )


def image_store(hass: HomeAssistant) -> ImageStore:
    """Return the store in the configuration folder, so backups include it."""
    return ImageStore(Path(hass.config.path(DOMAIN, "images")))
