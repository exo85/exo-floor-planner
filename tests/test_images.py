"""Test uploading and showing background pictures."""

from http import HTTPStatus
import io
import os
from pathlib import Path
import time
from typing import Any

import aiohttp
from homeassistant.core import HomeAssistant
from PIL import Image
import pytest

from custom_components.exo_floor_planner.images import IMAGE_URL, MAX_BYTES, ImageStore

from .conftest import MockConfigEntry


def picture(kind: str = "PNG", size: tuple[int, int] = (40, 30)) -> bytes:
    """Return a small picture."""
    buffer = io.BytesIO()
    Image.new("RGB", size, "white").save(buffer, kind)
    return buffer.getvalue()


async def upload(client: Any, data: bytes, name: str = "plan.png") -> Any:
    """Send a picture like the browser does."""
    form = aiohttp.FormData()
    form.add_field("file", data, filename=name, content_type="image/png")
    return await client.post(IMAGE_URL, data=form)


@pytest.fixture
def folder(hass: HomeAssistant) -> Path:
    """Return the folder with the pictures."""
    return Path(hass.config.path("exo_floor_planner", "images"))


@pytest.mark.parametrize(
    ("kind", "content_type"),
    [("PNG", "image/png"), ("JPEG", "image/jpeg"), ("WEBP", "image/webp")],
)
async def test_upload_and_show(
    hass: HomeAssistant,
    setup_integration: MockConfigEntry,
    hass_client: Any,
    hass_client_no_auth: Any,
    hass_ws_client: Any,
    kind: str,
    content_type: str,
) -> None:
    """A picture can be uploaded, and shown with a signed path only."""
    client = await hass_client()
    data = picture(kind)
    response = await upload(client, data)
    assert response.status == HTTPStatus.OK
    result = await response.json()
    assert (result["width"], result["height"]) == (40, 30)
    url = f"{IMAGE_URL}/{result['image_id']}"

    stranger = await hass_client_no_auth()
    assert (await stranger.get(url)).status == HTTPStatus.UNAUTHORIZED

    socket = await hass_ws_client(hass)
    await socket.send_json_auto_id({"type": "auth/sign_path", "path": url})
    signed = (await socket.receive_json())["result"]["path"]
    response = await stranger.get(signed)
    assert response.status == HTTPStatus.OK
    assert response.headers["Content-Type"] == content_type
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert await response.read() == data


async def test_only_admins_upload(
    hass: HomeAssistant,
    setup_integration: MockConfigEntry,
    hass_client: Any,
    hass_read_only_access_token: str,
    folder: Path,
) -> None:
    """Other users can not upload."""
    client = await hass_client(hass_read_only_access_token)
    assert (await upload(client, picture())).status == HTTPStatus.UNAUTHORIZED
    assert not folder.exists()


@pytest.mark.parametrize(
    "data",
    [
        b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        b"%PDF-1.7",
        b"",
        picture()[:60],
        picture("GIF"),
    ],
    ids=["svg", "pdf", "empty", "damaged", "gif"],
)
async def test_refuses_other_files(
    hass: HomeAssistant,
    setup_integration: MockConfigEntry,
    hass_client: Any,
    folder: Path,
    data: bytes,
) -> None:
    """The content counts, not the name."""
    response = await upload(await hass_client(), data)
    assert response.status == HTTPStatus.BAD_REQUEST
    assert "not a PNG, JPEG or WebP" in (await response.json())["message"]
    assert not folder.exists()


async def test_size_limits(
    hass: HomeAssistant, setup_integration: MockConfigEntry, hass_client: Any
) -> None:
    """Files that are too large get a clear message."""
    client = await hass_client()
    response = await upload(client, b"x" * (MAX_BYTES + 1))
    assert response.status == HTTPStatus.REQUEST_ENTITY_TOO_LARGE
    response = await upload(client, b"x" * (MAX_BYTES + 200 * 1024))
    assert response.status == HTTPStatus.REQUEST_ENTITY_TOO_LARGE
    response = await upload(client, picture(size=(9000, 10)))
    assert response.status == HTTPStatus.BAD_REQUEST
    assert "8192 pixels" in (await response.json())["message"]


async def test_unknown_picture(
    hass: HomeAssistant, setup_integration: MockConfigEntry, hass_client: Any
) -> None:
    """A picture that does not exist is not found."""
    response = await (await hass_client()).get(f"{IMAGE_URL}/{'0' * 32}")
    assert response.status == HTTPStatus.NOT_FOUND


def test_nothing_outside_the_folder(tmp_path: Path) -> None:
    """Ids that look like a path find nothing."""
    (tmp_path / "secret.png").write_bytes(picture())
    images = ImageStore(tmp_path / "images")
    for image_id in ("../secret", "..", "secret", "", "0" * 31, "0" * 32 + "\n"):
        assert images.find(image_id) is None


async def test_unused_pictures_are_deleted(
    hass: HomeAssistant,
    setup_integration: MockConfigEntry,
    hass_client: Any,
    hass_ws_client: Any,
    folder: Path,
) -> None:
    """Old pictures go when no version uses them. New and used ones stay."""
    client = await hass_client()
    used, old, new = [
        (await (await upload(client, picture())).json())["image_id"] for _ in range(3)
    ]
    long_ago = time.time() - 3 * 24 * 60 * 60
    for image_id in (used, old):
        os.utime(folder / f"{image_id}.png", (long_ago, long_ago))
    (folder / "my-own-file.png").write_bytes(b"")
    os.utime(folder / "my-own-file.png", (long_ago, long_ago))

    socket = await hass_ws_client(hass)
    floor = {"id": "a", "background": {"image_id": used}}
    await socket.send_json_auto_id(
        {
            "type": "exo_floor_planner/plan/save",
            "plan": {"schema": 1, "floors": [floor]},
        }
    )
    plan_id = (await socket.receive_json())["result"]["id"]
    # The next version does not use the picture any more, but the old version does.
    await socket.send_json_auto_id(
        {
            "type": "exo_floor_planner/plan/save",
            "plan_id": plan_id,
            "base_revision": 1,
            "plan": {"schema": 1, "floors": [{"id": "a"}]},
        }
    )
    assert (await socket.receive_json())["success"]
    left = {path.name for path in folder.iterdir()}
    assert left == {f"{used}.png", f"{new}.png", "my-own-file.png"}
