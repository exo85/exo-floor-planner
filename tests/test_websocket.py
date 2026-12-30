"""Test the websocket API and the storage behind it."""

from copy import deepcopy
import json
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
import pytest

from custom_components.exo_floor_planner.const import DOMAIN

from .conftest import MockConfigEntry

DEMO = json.loads(
    (Path(__file__).parent / "fixtures/plans/valid/demo-house.json").read_text("utf-8")
)
SMALL = {"schema": 1, "name": "Home", "floors": [{"id": "ground"}]}


class Client:
    """Sends commands and returns results."""

    def __init__(self, socket: Any) -> None:
        """Initialize."""
        self.socket = socket

    async def send(self, command: str, **data: Any) -> dict[str, Any]:
        """Send a command and return the whole answer."""
        await self.socket.send_json_auto_id(
            {"type": f"exo_floor_planner/{command}", **data}
        )
        return await self.socket.receive_json()

    async def ok(self, command: str, **data: Any) -> Any:
        """Send a command that must work."""
        answer = await self.send(command, **data)
        assert answer["success"], answer
        return answer["result"]

    async def error(self, command: str, **data: Any) -> dict[str, str]:
        """Send a command that must fail."""
        answer = await self.send(command, **data)
        assert not answer["success"], answer
        return answer["error"]


@pytest.fixture
async def client(
    hass: HomeAssistant, setup_integration: MockConfigEntry, hass_ws_client: Any
) -> Client:
    """Return a connection of an admin."""
    return Client(await hass_ws_client(hass))


@pytest.fixture
async def visitor(
    hass: HomeAssistant,
    setup_integration: MockConfigEntry,
    hass_ws_client: Any,
    hass_read_only_access_token: str,
) -> Client:
    """Return a connection of a user who is not an admin."""
    return Client(await hass_ws_client(hass, hass_read_only_access_token))


def named(name: str) -> dict[str, Any]:
    """Return a small plan with a name."""
    return {**deepcopy(SMALL), "name": name}


async def test_save_and_reload(
    hass: HomeAssistant,
    client: Client,
    setup_integration: MockConfigEntry,
    hass_storage: dict[str, Any],
) -> None:
    """The demo plan is stored, and is the same after a restart."""
    assert await client.ok("plan/list") == []
    summary = await client.ok("plan/save", plan=DEMO)
    assert summary["revision"] == 1
    assert summary["name"] == "Demo house"

    # Only what is on disk survives.
    assert summary["id"] in hass_storage[DOMAIN]["data"]["plans"]
    assert await hass.config_entries.async_reload(setup_integration.entry_id)
    plan = await client.ok("plan/get", plan_id=summary["id"])
    assert plan["plan"] == DEMO
    assert plan["revision"] == 1


async def test_revision_conflict(client: Client) -> None:
    """The second person does not overwrite the work of the first."""
    plan_id = (await client.ok("plan/save", plan=named("Start")))["id"]
    first = await client.ok(
        "plan/save", plan_id=plan_id, base_revision=1, plan=named("First")
    )
    assert first["revision"] == 2

    error = await client.error(
        "plan/save", plan_id=plan_id, base_revision=1, plan=named("Second")
    )
    assert error["code"] == "revision_conflict"
    assert (await client.ok("plan/get", plan_id=plan_id))["plan"]["name"] == "First"


async def test_versions(client: Client) -> None:
    """The last 10 versions stay, and one can go back to them."""
    plan_id = (await client.ok("plan/save", plan=named("v1")))["id"]
    for revision in range(1, 14):
        await client.ok(
            "plan/save",
            plan_id=plan_id,
            base_revision=revision,
            plan=named(f"v{revision + 1}"),
        )
    versions = await client.ok("plan/versions", plan_id=plan_id)
    assert [v["revision"] for v in versions] == list(range(14, 3, -1))
    assert "plan" not in versions[0]

    old = await client.ok("plan/get", plan_id=plan_id, revision=5)
    assert old["plan"]["name"] == "v5"
    summary = await client.ok(
        "plan/restore", plan_id=plan_id, revision=5, base_revision=14
    )
    assert summary["revision"] == 15
    assert summary["name"] == "v5"
    # The version from before going back is not lost.
    before = await client.ok("plan/get", plan_id=plan_id, revision=14)
    assert before["plan"]["name"] == "v14"
    gone = await client.error("plan/get", plan_id=plan_id, revision=1)
    assert gone["code"] == "not_found"


async def test_invalid_plan(client: Client) -> None:
    """A bad plan is refused with a clear message, and nothing changes."""
    plan_id = (await client.ok("plan/save", plan=named("Good")))["id"]
    bad = named("Bad")
    bad["floors"][0]["rooms"] = [{"id": "r1", "points": [[0, 0]]}]
    error = await client.error("plan/save", plan_id=plan_id, base_revision=1, plan=bad)
    assert error["code"] == "invalid_plan"
    assert "floors[0].rooms[0].points: needs at least 3" in error["message"]
    assert (await client.ok("plan/get", plan_id=plan_id))["revision"] == 1


async def test_import_and_export(client: Client) -> None:
    """A file makes a new plan, and never replaces one."""
    first = await client.ok("plan/import", data=DEMO)
    data = await client.ok("plan/export", plan_id=first["id"])
    second = await client.ok("plan/import", data=data)
    assert second["id"] != first["id"]
    assert len(await client.ok("plan/list")) == 2
    for wrong in ([1], "text", None, {"schema": 99, "floors": []}):
        error = await client.error("plan/import", data=wrong)
        assert error["code"] == "invalid_plan"


async def test_delete(client: Client, hass_storage: dict[str, Any]) -> None:
    """Deleting removes the plan and its file, and nothing else."""
    keep = await client.ok("plan/save", plan=named("Keep"))
    gone = await client.ok("plan/save", plan=named("Gone"))
    await client.ok("plan/delete", plan_id=gone["id"])
    assert [p["name"] for p in await client.ok("plan/list")] == ["Keep"]
    assert f"{DOMAIN}.plan_{gone['id']}" not in hass_storage
    assert f"{DOMAIN}.plan_{keep['id']}" in hass_storage
    assert (await client.error("plan/delete", plan_id="x"))["code"] == "not_found"


async def test_only_admins_write(client: Client, visitor: Client) -> None:
    """Everybody can read, only admins can change something."""
    plan_id = (await client.ok("plan/save", plan=named("Home")))["id"]
    assert len(await visitor.ok("plan/list")) == 1
    assert (await visitor.ok("plan/get", plan_id=plan_id))["plan"]["name"] == "Home"

    for command, data in (
        ("plan/save", {"plan": named("New")}),
        (
            "plan/save",
            {"plan_id": plan_id, "base_revision": 1, "plan": named("Hacked")},
        ),
        ("plan/import", {"data": named("New")}),
        # Older versions and the file have what somebody may not see.
        ("plan/versions", {"plan_id": plan_id}),
        ("plan/export", {"plan_id": plan_id}),
        ("plan/restore", {"plan_id": plan_id, "revision": 1, "base_revision": 1}),
        ("plan/delete", {"plan_id": plan_id}),
    ):
        assert (await visitor.error(command, **data))["code"] == "unauthorized"
    assert [p["name"] for p in await client.ok("plan/list")] == ["Home"]


async def test_subscribe(
    hass: HomeAssistant,
    client: Client,
    visitor: Client,
    setup_integration: MockConfigEntry,
) -> None:
    """Every screen hears about changes, also after the integration was reloaded."""
    await visitor.ok("subscribe")
    assert (await visitor.socket.receive_json())["event"] == {
        "type": "list",
        "plans": [],
    }
    summary = await client.ok("plan/save", plan=named("Home"))
    event = (await visitor.socket.receive_json())["event"]
    assert event == {"type": "changed", "plan": {**summary, "can_edit": False}}

    assert await hass.config_entries.async_reload(setup_integration.entry_id)
    event = (await visitor.socket.receive_json())["event"]
    assert event == {"type": "list", "plans": [{**summary, "can_edit": False}]}

    await client.ok("plan/delete", plan_id=summary["id"])
    event = (await visitor.socket.receive_json())["event"]
    assert event == {"type": "removed", "plan_id": summary["id"]}


async def test_not_loaded(
    hass: HomeAssistant, client: Client, setup_integration: MockConfigEntry
) -> None:
    """A stopped integration gives a message instead of an endless wait."""
    await hass.config_entries.async_unload(setup_integration.entry_id)
    assert (await client.error("plan/list"))["code"] == "not_loaded"
    assert (await client.error("subscribe"))["code"] == "not_loaded"


async def test_removing_keeps_the_plan(
    hass: HomeAssistant, client: Client, setup_integration: MockConfigEntry
) -> None:
    """Remove the integration, add it again: the plan is still there."""
    await client.ok("plan/save", plan=named("Home"))
    await hass.config_entries.async_remove(setup_integration.entry_id)
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    assert [p["name"] for p in await client.ok("plan/list")] == ["Home"]


async def test_plan_from_newer_version(
    hass: HomeAssistant,
    client: Client,
    setup_integration: MockConfigEntry,
    hass_storage: dict[str, Any],
) -> None:
    """A plan that we do not understand is reported, and its file is not touched."""
    plan_id = (await client.ok("plan/save", plan=named("Home")))["id"]
    await hass.config_entries.async_unload(setup_integration.entry_id)
    stored = hass_storage[f"{DOMAIN}.plan_{plan_id}"]["data"]
    stored["current"]["plan"]["schema"] = 99
    before = deepcopy(stored)
    assert await hass.config_entries.async_setup(setup_integration.entry_id)
    [summary] = await client.ok("plan/list")
    assert "Update Exo Floor Planner first" in summary["problem"]
    assert (await client.error("plan/get", plan_id=plan_id))["code"] == "not_found"
    assert hass_storage[f"{DOMAIN}.plan_{plan_id}"]["data"] == before
