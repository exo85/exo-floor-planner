"""Test uploading own 3D models."""

from http import HTTPStatus
import json
import struct
from typing import Any

from homeassistant.core import HomeAssistant
import pytest

from custom_components.exo_floor_planner.glb import MAX_TRIANGLES
from custom_components.exo_floor_planner.images import IMAGE_URL

from .conftest import MockConfigEntry
from .test_images import upload


def triangle(**changes: Any) -> dict[str, Any]:
    """Describe a model with one triangle."""
    return {
        "asset": {"version": "2.0"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
        "accessors": [
            {
                "bufferView": 0,
                "componentType": 5126,
                "count": 3,
                "type": "VEC3",
                "min": [0, 0, 0],
                "max": [1, 1, 0],
            }
        ],
        "bufferViews": [{"buffer": 0, "byteLength": 36}],
        "buffers": [{"byteLength": 36}],
        **changes,
    }


def glb(model: Any = None, version: int = 2) -> bytes:
    """Write a model as a .glb file."""
    text = json.dumps(triangle() if model is None else model).encode()
    text += b" " * (-len(text) % 4)
    data = struct.pack("<9f", 0, 0, 0, 1, 0, 0, 0, 1, 0)
    chunks = struct.pack("<I4s", len(text), b"JSON") + text
    chunks += struct.pack("<I4s", len(data), b"BIN\0") + data
    return struct.pack("<4sII", b"glTF", version, 12 + len(chunks)) + chunks


async def test_upload_and_load(
    hass: HomeAssistant,
    setup_integration: MockConfigEntry,
    hass_client: Any,
    hass_client_no_auth: Any,
) -> None:
    """A model can be uploaded, and only people with a login get it."""
    client = await hass_client()
    data = glb()
    response = await upload(client, data)
    assert response.status == HTTPStatus.OK
    result = await response.json()
    assert result == {"image_id": result["image_id"]}
    url = f"{IMAGE_URL}/{result['image_id']}"
    assert (await (await hass_client_no_auth()).get(url)).status == (
        HTTPStatus.UNAUTHORIZED
    )
    response = await client.get(url)
    assert response.headers["Content-Type"] == "model/gltf-binary"
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert await response.read() == data


async def test_only_editors_upload(
    hass: HomeAssistant,
    setup_integration: MockConfigEntry,
    hass_client: Any,
    hass_read_only_access_token: str,
) -> None:
    """Other users can not upload."""
    client = await hass_client(hass_read_only_access_token)
    assert (await upload(client, glb())).status == HTTPStatus.UNAUTHORIZED


MANY = triangle(
    accessors=[{"componentType": 5126, "count": 30_000, "type": "VEC3"}],
    nodes=[{"mesh": 0}] * (MAX_TRIANGLES // 10_000 + 1),
)


@pytest.mark.parametrize(
    ("data", "message"),
    [
        (glb()[:60], "damaged"),
        (glb()[:12], "damaged"),
        (glb([]), "damaged"),
        (glb(version=1), "version 2"),
        (glb(triangle(buffers=[{"uri": "https://example.com/a.bin"}])), "other files"),
        (glb(triangle(images=[{"uri": "data:image/png;base64,AAAA"}])), "other files"),
        (
            glb(triangle(extensionsRequired=["KHR_draco_mesh_compression"])),
            "KHR_draco_mesh_compression",
        ),
        (glb(triangle(meshes=[])), "nothing to see"),
        (glb(triangle(nodes=[{"mesh": 9}])), "nothing to see"),
        (glb(triangle(accessors="no")), "damaged"),
        (glb(MANY), "triangles"),
    ],
    ids=[
        "cut_off",
        "only_head",
        "no_object",
        "old",
        "address",
        "picture_as_text",
        "compressed",
        "empty",
        "wrong_mesh",
        "wrong_list",
        "too_many",
    ],
)
async def test_refuses_other_models(
    hass: HomeAssistant,
    setup_integration: MockConfigEntry,
    hass_client: Any,
    data: bytes,
    message: str,
) -> None:
    """What the browser can not show, or should not load, gets a clear message."""
    response = await upload(await hass_client(), data)
    assert response.status == HTTPStatus.BAD_REQUEST
    assert message in (await response.json())["message"]


async def test_deep_json(
    hass: HomeAssistant, setup_integration: MockConfigEntry, hass_client: Any
) -> None:
    """Lists in lists without an end do no harm."""
    text = b"[" * 200_000
    chunks = struct.pack("<I4s", len(text), b"JSON") + text
    data = struct.pack("<4sII", b"glTF", 2, 12 + len(chunks)) + chunks
    response = await upload(await hass_client(), data)
    assert response.status == HTTPStatus.BAD_REQUEST
