"""Test saving everything in one file, and restoring it."""

from http import HTTPStatus
import io
import json
from pathlib import Path
from typing import Any
from unittest.mock import patch
import zipfile

import aiohttp
from homeassistant.core import HomeAssistant
import pytest

from custom_components.exo_floor_planner import backup
from custom_components.exo_floor_planner.backup import BACKUP_URL
from custom_components.exo_floor_planner.images import IMAGE_URL
from custom_components.exo_floor_planner.storage import PlanStore

from .conftest import MockConfigEntry
from .test_glb import glb
from .test_images import picture, upload

PLANS = Path(__file__).parent / "fixtures" / "plans" / "valid"
PICTURE_ID = "0123456789abcdef0123456789abcdef"


def small_plan(name: str = "Home", image_id: str | None = None) -> dict[str, Any]:
    """Return a plan with one floor."""
    background = {"image_id": image_id} if image_id else {}
    return {
        "schema": 3,
        "name": name,
        "floors": [{"id": "ground", "name": "Ground", "background": background}],
    }


def make_zip(files: dict[str, Any]) -> bytes:
    """Return a zip file. Everything that is not bytes becomes JSON."""
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, data in files.items():
            archive.writestr(
                name, data if isinstance(data, bytes) else json.dumps(data)
            )
    return buffer.getvalue()


def manifest(*ids: Any, **changes: Any) -> dict[str, Any]:
    """Return what a backup says about itself."""
    return {
        "kind": "exo_floor_planner_backup",
        "version": 1,
        "created_at": "2026-12-01T10:00:00+01:00",
        "plans": [{"id": i, "name": "Home", "updated_at": None} for i in ids],
        **changes,
    }


async def send(client: Any, action: str, data: bytes, ids: Any = None) -> Any:
    """Send a backup like the browser does."""
    form = aiohttp.FormData()
    form.add_field("file", data, filename="b.zip", content_type="application/zip")
    if ids is not None:
        form.add_field("plans", ids if isinstance(ids, str) else json.dumps(ids))
    return await client.post(f"{BACKUP_URL}/{action}", data=form)


@pytest.fixture
def plans(setup_integration: MockConfigEntry) -> PlanStore:
    """Return the plans of the running integration."""
    return setup_integration.runtime_data.plans


async def test_everything_comes_back(
    hass: HomeAssistant,
    plans: PlanStore,
    hass_client: Any,
    hass_client_no_auth: Any,
    hass_ws_client: Any,
) -> None:
    """Plans and pictures come back as they were, also after all of them are gone."""
    client = await hass_client()
    image_id = (await (await upload(client, picture())).json())["image_id"]
    house = json.loads((PLANS / "demo-house.json").read_text())
    house["floors"][0]["background"]["image_id"] = image_id
    model_id = (await (await upload(client, glb())).json())["image_id"]
    layer = {"z0": 0, "z1": 1, "points": [[0, 0], [1, 0], [1, 1]]}
    model = {"id": model_id, "name": "Chair", "color": "#336699", "layers": [layer]}
    house["floors"][0]["furniture"][0]["model"] = model
    first = await plans.async_create(house, "Ann")
    second = await plans.async_create(small_plan("Cabin"), "Ann")
    before = plans.async_get(first["id"])["plan"]

    # The browser downloads it with a signed path, without a header for the login.
    stranger = await hass_client_no_auth()
    assert (await stranger.get(BACKUP_URL)).status == HTTPStatus.UNAUTHORIZED
    socket = await hass_ws_client(hass)
    await socket.send_json_auto_id({"type": "auth/sign_path", "path": BACKUP_URL})
    signed = (await socket.receive_json())["result"]["path"]
    response = await stranger.get(signed)
    assert response.status == HTTPStatus.OK
    assert response.headers["Content-Type"] == "application/zip"
    assert response.headers["Content-Disposition"].endswith('.zip"')
    data = await response.read()
    assert response.headers["Content-Length"] == str(len(data))

    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        assert archive.testzip() is None
        assert sorted(archive.namelist()) == sorted(
            [
                "backup.json",
                f"plans/{first['id']}.json",
                f"plans/{second['id']}.json",
                f"pictures/{image_id}.png",
                f"pictures/{model_id}.glb",
            ]
        )
        # Nobody has to know who saved a plan.
        assert "Ann" not in archive.read("backup.json").decode()

    # Another system, or the same one after everything was deleted.
    await plans.async_delete(first["id"])
    await plans.async_delete(second["id"])
    folder = Path(hass.config.path("exo_floor_planner", "images"))
    (folder / f"{image_id}.png").unlink()
    (folder / f"{model_id}.glb").unlink()

    found = await (await send(client, "check", data)).json()
    assert [(p["id"], p["name"]) for p in found["plans"]] == [
        (first["id"], "Demo house"),
        (second["id"], "Cabin"),
    ]
    assert found["plans"][0] | {"id": "", "updated_at": ""} == {
        "id": "",
        "name": "Demo house",
        "updated_at": "",
        "floors": 3,
        "rooms": sum(len(floor["rooms"]) for floor in house["floors"]),
        "missing_pictures": 0,
        "problem": None,
        "existing": None,
    }
    assert plans.async_list() == []

    response = await send(client, "restore", data, [first["id"]])
    assert response.status == HTTPStatus.OK
    result = await response.json()
    assert result["missing_pictures"] == 0
    # Only the chosen plan, and with its old id.
    assert [p["id"] for p in plans.async_list()] == [first["id"]]
    assert plans.async_get(first["id"])["plan"] == before
    response = await client.get(f"{IMAGE_URL}/{image_id}")
    assert await response.read() == picture()
    response = await client.get(f"{IMAGE_URL}/{model_id}")
    assert await response.read() == glb()


async def test_replaced_plan_stays_as_earlier_version(
    hass: HomeAssistant, plans: PlanStore, hass_client: Any
) -> None:
    """Restoring never loses the plan that is there now."""
    client = await hass_client()
    plan_id = (await plans.async_create(small_plan("Old"), None))["id"]
    data = await (await client.get(BACKUP_URL)).read()
    found = await (await send(client, "check", data)).json()
    assert found["plans"][0]["existing"]["same"] is True

    await plans.async_save(plan_id, 1, small_plan("New"), None)
    found = await (await send(client, "check", data)).json()
    assert found["plans"][0]["name"] == "Old"
    assert found["plans"][0]["existing"]["name"] == "New"
    assert found["plans"][0]["existing"]["same"] is False

    result = await (await send(client, "restore", data, [plan_id])).json()
    assert result["plans"][0]["revision"] == 3
    assert plans.async_get(plan_id)["plan"]["name"] == "Old"
    assert plans.async_get(plan_id, 2)["plan"]["name"] == "New"


async def test_pictures_from_a_backup_are_checked(
    hass: HomeAssistant, plans: PlanStore, hass_client: Any
) -> None:
    """A picture must be one, and never replaces another. The plan comes anyway."""
    client = await hass_client()
    svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    bad = make_zip(
        {
            "backup.json": manifest("a1", "a2"),
            "plans/a1.json": small_plan("One", PICTURE_ID),
            "plans/a2.json": small_plan("Two", "f" * 32),
            f"pictures/{PICTURE_ID}.png": svg,
        }
    )
    found = await (await send(client, "check", bad)).json()
    assert [p["missing_pictures"] for p in found["plans"]] == [0, 1]
    result = await (await send(client, "restore", bad, ["a1", "a2"])).json()
    assert result["missing_pictures"] == 2
    folder = Path(hass.config.path("exo_floor_planner", "images"))
    assert not folder.exists()
    assert len(plans.async_list()) == 2

    def with_picture(data: bytes) -> bytes:
        return make_zip(
            {
                "backup.json": manifest("a1"),
                "plans/a1.json": small_plan("One", PICTURE_ID),
                f"pictures/{PICTURE_ID}.png": data,
            }
        )

    for size in (40, 50):
        data = with_picture(picture(size=(size, 30)))
        result = await (await send(client, "restore", data, ["a1"])).json()
        assert result["missing_pictures"] == 0
    assert (folder / f"{PICTURE_ID}.png").read_bytes() == picture(size=(40, 30))


@pytest.mark.parametrize(
    ("data", "message"),
    [
        (b"", "not a backup, or it is damaged"),
        (b"PK\x03\x04 nonsense", "not a backup, or it is damaged"),
        (json.dumps(small_plan()).encode(), "not a backup, or it is damaged"),
        (make_zip({"photo.jpg": b"x"}), "backup.json is missing"),
        (make_zip({"backup.json": b"\xff\xfe"}), "damaged"),
        (make_zip({"backup.json": b"[" * 200_000}), "damaged"),
        (make_zip({"backup.json": {"kind": "other"}}), "not a backup of Exo"),
        (make_zip({"backup.json": manifest(version=2)}), "newer version"),
        (make_zip({"backup.json": manifest(plans={})}), "list of plans"),
        (make_zip({"backup.json": manifest("a", "a"), "plans/a.json": {}}), "list"),
        (make_zip({"backup.json": manifest("../../secrets")}), "list of plans"),
        (make_zip({"backup.json": manifest(5)}), "list of plans"),
        (make_zip({"backup.json": manifest("a1")}), "plans/a1.json is missing"),
        (make_zip({"backup.json": manifest(*map(str, range(101)))}), "list of plans"),
    ],
)
async def test_refuses_other_files(
    hass: HomeAssistant, plans: PlanStore, hass_client: Any, data: bytes, message: str
) -> None:
    """Wrong and damaged files get a clear message, and change nothing."""
    client = await hass_client()
    for action in ("check", "restore"):
        response = await send(client, action, data, ["a1"])
        assert response.status == HTTPStatus.BAD_REQUEST
        assert message in (await response.json())["message"]
    assert plans.async_list() == []


async def test_nothing_changes_when_one_plan_is_broken(
    hass: HomeAssistant, plans: PlanStore, hass_client: Any
) -> None:
    """A plan that can not be used says why. The others can still be restored."""
    client = await hass_client()
    data = make_zip(
        {
            "backup.json": manifest("a1", "a2"),
            "plans/a1.json": small_plan("Good"),
            "plans/a2.json": {"schema": 99, "floors": []},
        }
    )
    found = await (await send(client, "check", data)).json()
    assert found["plans"][0]["problem"] is None
    assert "Update Exo Floor Planner first" in found["plans"][1]["problem"]
    response = await send(client, "restore", data, ["a1", "a2"])
    assert response.status == HTTPStatus.BAD_REQUEST
    assert plans.async_list() == []
    assert (await send(client, "restore", data, ["a1"])).status == HTTPStatus.OK
    assert [p["id"] for p in plans.async_list()] == ["a1"]


@pytest.mark.parametrize("ids", [None, "", "x", "[]", "5", ["b9"], [["a1"]], [{}]])
async def test_needs_plans_from_the_backup(
    hass: HomeAssistant, plans: PlanStore, hass_client: Any, ids: Any
) -> None:
    """Without a choice, nothing happens."""
    data = make_zip({"backup.json": manifest("a1"), "plans/a1.json": small_plan()})
    response = await send(await hass_client(), "restore", data, ids)
    assert response.status == HTTPStatus.BAD_REQUEST
    assert plans.async_list() == []


async def test_size_limits(
    hass: HomeAssistant, plans: PlanStore, hass_client: Any
) -> None:
    """A file can not fill the memory, also when it is small but becomes large."""
    client = await hass_client()
    with patch.object(backup, "MAX_PLAN_BYTES", 1000):
        data = make_zip({"backup.json": b" " * 5000})
        assert len(data) < 1000
        response = await send(client, "check", data)
        assert response.status == HTTPStatus.BAD_REQUEST
        assert "too large" in (await response.json())["message"]
    with patch.object(backup, "MAX_FILE_BYTES", 1000):
        for size in (1001, 200 * 1024):
            response = await send(client, "check", b"x" * size)
            assert response.status == HTTPStatus.REQUEST_ENTITY_TOO_LARGE


async def test_only_admins(
    hass: HomeAssistant,
    plans: PlanStore,
    hass_client: Any,
    hass_read_only_access_token: str,
) -> None:
    """Other users can neither save nor restore everything."""
    client = await hass_client(hass_read_only_access_token)
    assert (await client.get(BACKUP_URL)).status == HTTPStatus.UNAUTHORIZED
    data = make_zip({"backup.json": manifest("a1"), "plans/a1.json": small_plan()})
    for action in ("check", "restore"):
        response = await send(client, action, data, ["a1"])
        assert response.status == HTTPStatus.UNAUTHORIZED
    assert plans.async_list() == []


async def test_not_running(
    hass: HomeAssistant, setup_integration: MockConfigEntry, hass_client: Any
) -> None:
    """Without the integration there is a clear answer."""
    client = await hass_client()
    assert await hass.config_entries.async_unload(setup_integration.entry_id)
    response = await client.get(BACKUP_URL)
    assert response.status == HTTPStatus.SERVICE_UNAVAILABLE
