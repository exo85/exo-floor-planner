"""Test who may open and change a plan, and what somebody sees of it."""

from collections.abc import Callable
from copy import deepcopy
import json
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import area_registry as ar, entity_registry as er
import pytest

from custom_components.exo_floor_planner.rights import (
    can_edit,
    can_open,
    keep_rights,
    plan_for,
)
from custom_components.exo_floor_planner.schema import parse_plan

from .test_websocket import DEMO, Client, client, visitor  # noqa: F401

ANNA, BEN = "a" * 32, "b" * 32


def small(**rights: Any) -> dict[str, Any]:
    """Return a hall (left) and a bedroom (right) with a door between them."""
    return parse_plan(
        {
            "schema": 1,
            "rights": rights,
            "floors": [
                {
                    "id": "ground",
                    "name": "Ground",
                    "background": {"image_id": "c" * 32},
                    "rooms": [
                        {
                            "id": "hall",
                            "name": "Hall",
                            "points": [[0, 0], [4, 0], [4, 4], [0, 4]],
                            "sensors": {
                                "temperature": ["sensor.bed", "sensor.hall"],
                            },
                        },
                        {
                            "id": "bedroom",
                            "name": "Bedroom",
                            "area_id": "bedroom",
                            "points": [[4, 0], [8, 0], [8, 4], [4, 4]],
                            "sensors": {"presence": ["binary_sensor.bed"]},
                        },
                    ],
                    "walls": [
                        {"id": "between", "a": [4, 0], "b": [4, 4]},
                        {"id": "street", "a": [0, 0], "b": [4, 0]},
                    ],
                    "openings": [
                        {
                            "id": "inner",
                            "wall_id": "between",
                            "offset": 2,
                            "type": "door",
                            "contact_entity": "binary_sensor.inner",
                        },
                        {
                            "id": "front",
                            "wall_id": "street",
                            "offset": 2,
                            "type": "door",
                            "lock_entity": "lock.front",
                        },
                    ],
                    "furniture": [
                        {
                            "id": "bed",
                            "type": "bed",
                            "x": 6,
                            "y": 2,
                            "w": 2,
                            "d": 2,
                            "h": 0.5,
                            "entity": "light.bed",
                        },
                        {
                            "id": "shelf",
                            "type": "shelf",
                            "x": 1,
                            "y": 1,
                            "w": 1,
                            "d": 0.3,
                            "h": 2,
                            "entity": "switch.shelf",
                            "door_entities": ["binary_sensor.shelf", None],
                            "values": [{"entity": "sensor.bed"}],
                        },
                    ],
                    "devices": [
                        {"id": "d1", "entity_id": "sensor.bed", "x": 6, "y": 1},
                        {"id": "d2", "entity_id": "light.hall", "x": 2, "y": 2},
                        {"id": "d3", "entity_id": "switch.boiler", "x": 1, "y": 3},
                    ],
                },
                {
                    "id": "attic",
                    "name": "Attic",
                    "devices": [
                        {"id": "d1", "entity_id": "light.attic", "x": 0, "y": 0}
                    ],
                },
            ],
        }
    )


def part(plan: dict[str, Any], kind: str, name: str, floor: int = 0) -> dict[str, Any]:
    """Return one thing of the plan."""
    return next(i for i in plan["floors"][floor][kind] if i["id"] == name)


def nobody(area: str) -> set[str]:
    """Without anything in the areas of Home Assistant."""
    return set()


def seen(plan: dict[str, Any], user: str = BEN) -> tuple[dict[str, Any], dict]:
    """Return what somebody gets."""
    return plan_for(plan, user, False, nobody)


def test_everybody_sees_everything_at_first() -> None:
    """A plan without rights is as before, for everybody."""
    plan = small()
    assert can_open(plan, BEN, False)
    assert not can_edit(plan, BEN, False)
    assert can_edit(plan, BEN, True)
    got, access = seen(plan)
    assert access == {
        "can_edit": False,
        "hidden_entities": [],
        "hidden_places": [],
        "hidden_buttons": [],
    }
    # A picture to trace is only for the editor, and could show anything.
    assert got["floors"][0]["background"]["image_id"] is None
    got["floors"][0]["background"] = plan["floors"][0]["background"]
    assert got == plan


def test_a_plan_for_some_people() -> None:
    """Only the chosen people open it. Who edits it also sees it."""
    plan = small(open=[ANNA], edit=["c"])
    assert can_open(plan, ANNA, False)
    assert not can_open(plan, BEN, False)
    assert can_open(plan, BEN, True)
    assert can_open(plan, "c", False)
    assert can_edit(plan, "c", False)
    assert not can_edit(plan, ANNA, False)


def test_lines_of_a_button() -> None:
    """A line does not name what somebody may not see."""
    plan = small()
    part(plan, "devices", "d1")["seen_by"] = [ANNA]
    row = {"icon": None, "text": "Bed", "shows": ["state", "sensor.bed"], "size": 100}
    part(plan, "furniture", "shelf")["style"] = {"rows": [row]}
    got, _ = seen(plan)
    rows = part(got, "furniture", "shelf")["style"]["rows"]
    assert rows == [{**row, "shows": ["state"]}]
    assert '"sensor.bed"' not in json.dumps(got)


def test_screens_do_not_tell_about_hidden_things() -> None:
    """A TV does not show a camera that somebody may not see."""
    plan = small()
    part(plan, "devices", "d1")["entity_id"] = "camera.bed"
    part(plan, "devices", "d1")["seen_by"] = [ANNA]
    rule = {"entity": "binary_sensor.bell", "state": "on", "shows": "f" * 32}
    part(plan, "furniture", "shelf")["screen"] = {
        "shows": "camera.bed",
        "rules": [{**rule, "shows": "camera.bed"}, rule],
    }
    got, access = seen(plan)
    assert part(got, "furniture", "shelf")["screen"] == {"shows": None, "rules": [rule]}
    assert access["hidden_entities"] == ["camera.bed"]


def test_a_hidden_screen_hides_its_camera() -> None:
    """Files are no entities."""
    plan = small()
    part(plan, "furniture", "shelf")["seen_by"] = []
    part(plan, "furniture", "shelf")["screen"] = {
        "shows": "camera.garden",
        "rules": [{"entity": "event.bell", "state": "on", "shows": "f" * 32}],
    }
    _, access = seen(plan)
    assert {"camera.garden", "event.bell"} <= set(access["hidden_entities"])
    assert "f" * 32 not in access["hidden_entities"]


def test_chores_do_not_tell_about_hidden_things() -> None:
    """A bin does not name a sensor that somebody may not see."""
    plan = small()
    part(plan, "devices", "d1")["seen_by"] = [ANNA]
    chore = {"name": None, "color": None, "limit": None}
    entity = part(plan, "devices", "d1")["entity_id"]
    part(plan, "furniture", "shelf")["chores"] = [
        {**chore, "entity": entity},
        {**chore, "entity": "sensor.paper"},
    ]
    got, _ = seen(plan)
    left = part(got, "furniture", "shelf")["chores"]
    assert left == [{**chore, "entity": "sensor.paper"}]
    part(plan, "furniture", "shelf")["seen_by"] = []
    _, access = seen(plan)
    assert "sensor.paper" in access["hidden_entities"]


def test_conditions_do_not_tell_about_hidden_things() -> None:
    """A condition with a hidden sensor is gone. One about the thing itself stays."""
    plan = small()
    floor = plan["floors"][0]
    bed = next(f for f in floor["furniture"] if f["id"] == "bed")
    look = {
        "test": "is",
        "value": "on",
        "color": None,
        "outline": "on",
        "outline_color": "#e53935",
    }
    other = {**bed, "id": "sofa", "x": 1, "y": 1, "entity": None}
    other["looks"] = [
        {**look, "entity": "sensor.secret"},
        {**look, "entity": None},
    ]
    bed["looks"] = [{**look, "entity": "sensor.secret"}]
    bed["seen_by"] = [ANNA]
    floor["furniture"].append(other)
    got, _ = seen(plan)
    sofa = next(f for f in got["floors"][0]["furniture"] if f["id"] == "sofa")
    assert [rule["entity"] for rule in sofa["looks"]] == [None]


def test_a_car_does_not_tell_about_hidden_things() -> None:
    """Its battery is not named to somebody who may not see it, and vice versa."""
    plan = small()
    part(plan, "devices", "d1")["seen_by"] = [ANNA]
    entity = part(plan, "devices", "d1")["entity_id"]
    links = {"place": "device_tracker.car", "battery": entity, "charging": None}
    part(plan, "furniture", "shelf")["travel"] = links
    got, _ = seen(plan)
    left = part(got, "furniture", "shelf")["travel"]
    assert left == {**links, "battery": None}
    part(plan, "furniture", "shelf")["seen_by"] = []
    _, access = seen(plan)
    assert "device_tracker.car" in access["hidden_entities"]


def test_wings_do_not_tell_about_hidden_things() -> None:
    """A window with several wings has a sensor for each of them."""
    plan = small()
    window = part(plan, "openings", "inner")
    window["type"] = "window"
    window["wings"] = [
        {"kind": "left", "contact_entity": "binary_sensor.left_wing"},
        {"kind": "fixed"},
        {"kind": "right", "contact_entity": "binary_sensor.right_wing"},
    ]
    window["seen_by"] = [ANNA]
    plan = parse_plan(plan)
    got, access = seen(plan)
    assert {"binary_sensor.left_wing", "binary_sensor.right_wing"} <= set(
        access["hidden_entities"]
    )
    wings = part(got, "openings", "inner")["wings"]
    assert [w["kind"] for w in wings] == ["left", "fixed", "right"]
    assert [w["contact_entity"] for w in wings] == [None, None, None]
    assert "_wing" not in json.dumps(got)


def test_a_device_for_some_people() -> None:
    """For all others it is not there, wherever it is used."""
    plan = small()
    part(plan, "devices", "d1")["seen_by"] = [ANNA]
    before = deepcopy(plan)
    got, access = seen(plan)
    assert [d["id"] for d in got["floors"][0]["devices"]] == ["d2", "d3"]
    assert part(got, "furniture", "shelf")["values"] == []
    assert part(got, "rooms", "hall")["sensors"]["temperature"] == ["sensor.hall"]
    assert access["hidden_entities"] == ["sensor.bed"]
    # The stored plan is not touched, and nobody learns who else sees something.
    assert plan == before
    assert ANNA not in json.dumps(got)

    got, access = seen(plan, ANNA)
    assert len(got["floors"][0]["devices"]) == 3
    assert access["hidden_entities"] == []
    assert ANNA not in json.dumps(got)


def test_an_empty_list_is_for_nobody() -> None:
    """Only administrators and editors see it."""
    plan = small(edit=["c"])
    part(plan, "devices", "d2")["seen_by"] = []
    assert seen(plan)[1]["hidden_entities"] == ["light.hall"]
    for user, is_admin in ((BEN, True), ("c", False)):
        got, access = plan_for(plan, user, is_admin, nobody)
        assert got == plan
        assert access["can_edit"] is True
        assert access["hidden_entities"] == []


def test_a_room_for_some_people() -> None:
    """The room stays as an empty shape. What is in it is gone."""
    plan = small()
    part(plan, "rooms", "bedroom")["seen_by"] = [ANNA]
    got, access = plan_for(
        plan, BEN, False, lambda area: {"climate.bed"} if area == "bedroom" else set()
    )
    room = part(got, "rooms", "bedroom")
    assert room["points"] == part(plan, "rooms", "bedroom")["points"]
    assert (room["name"], room["area_id"], room["sensors"]) == ("", None, {})
    assert access["hidden_places"] == ["bedroom"]
    assert access["hidden_entities"] == [
        "binary_sensor.bed",
        "binary_sensor.inner",
        "climate.bed",
        "light.bed",
        "sensor.bed",
    ]
    # The door is there, but not whether it is open.
    assert part(got, "openings", "inner")["contact_entity"] is None
    assert part(got, "openings", "front")["lock_entity"] == "lock.front"
    assert [f["id"] for f in got["floors"][0]["furniture"]] == ["shelf"]
    text = json.dumps(got)
    assert "edroom" not in text.replace('"id": "bedroom"', "")
    assert "bed" not in text.replace('"id": "bedroom"', "")


def test_furniture_and_doors_for_some_people() -> None:
    """Furniture is gone, a door only loses its sensors."""
    plan = small()
    part(plan, "furniture", "shelf")["seen_by"] = []
    part(plan, "openings", "front")["seen_by"] = []
    got, access = seen(plan)
    assert [f["id"] for f in got["floors"][0]["furniture"]] == ["bed"]
    assert part(got, "openings", "front")["lock_entity"] is None
    assert access["hidden_entities"] == [
        "binary_sensor.shelf",
        "lock.front",
        "sensor.bed",
        "switch.shelf",
    ]


def test_a_floor_for_some_people() -> None:
    """The floor is gone. Without any floor, there is nothing to open."""
    plan = small()
    plan["floors"][1]["seen_by"] = [ANNA]
    got, access = seen(plan)
    assert [f["name"] for f in got["floors"]] == ["Ground"]
    assert access["hidden_entities"] == ["light.attic"]
    plan["floors"][0]["seen_by"] = [ANNA]
    assert not can_open(plan, BEN, False)
    assert can_open(plan, ANNA, False)


def test_buttons_for_some_people() -> None:
    """What only belongs to a hidden button is not sent."""
    plan = parse_plan(DEMO)
    plan["rights"]["buttons"] = {"wiring": [], "people": [ANNA], "presets": []}
    got, access = seen(plan)
    assert access["hidden_buttons"] == ["people", "presets", "wiring"]
    assert got["circuits"] == got["people"] == got["presets"] == []
    assert not any(floor["wiring"] for floor in got["floors"])
    assert seen(plan, ANNA)[1]["hidden_buttons"] == ["presets", "wiring"]


def test_the_weather_for_some_people() -> None:
    """Without its button, nobody learns where the weather comes from."""
    plan = parse_plan({**DEMO, "weather": "weather.home"})
    assert seen(plan)[0]["weather"] == "weather.home"
    plan["rights"]["buttons"] = {"weather": [ANNA]}
    assert seen(plan)[0]["weather"] == "off"
    assert seen(plan, ANNA)[0]["weather"] == "weather.home"


@pytest.mark.parametrize("kind", ["floors", "rooms", "grounds", "furniture", "devices"])
def test_what_is_left_is_always_a_valid_plan(kind: str) -> None:
    """Hide each thing of the demo house, and check that nothing of it is left."""
    demo = parse_plan(DEMO)
    for i, floor in enumerate(demo["floors"]):
        items = [floor] if kind == "floors" else floor[kind]
        for j in range(len(items)):
            plan = deepcopy(demo)
            target = plan["floors"][i]
            (target if kind == "floors" else target[kind][j])["seen_by"] = []
            got, access = seen(plan)
            assert parse_plan(got) == got
            text = json.dumps(got)
            for entity in access["hidden_entities"]:
                assert f'"{entity}"' not in text


def test_an_action_with_something_hidden() -> None:
    """A button that switches something hidden only loses this action."""
    plan = small()
    part(plan, "devices", "d3")["seen_by"] = []
    part(plan, "devices", "d2")["tap_action"] = {
        "action": "perform-action",
        "perform_action": "switch.turn_on",
        "target": {"entity_id": ["switch.boiler"]},
    }
    got, _ = seen(plan)
    assert part(got, "devices", "d2")["tap_action"] == {"action": "none"}


def test_saving_does_not_change_the_rights() -> None:
    """An editor who is no administrator, or an older version, can not."""
    old = small(edit=["c"], open=[ANNA])
    part(old, "rooms", "bedroom")["seen_by"] = [ANNA]
    part(old, "devices", "d1", 1)["seen_by"] = []
    new = small(edit=["c", BEN])
    part(new, "rooms", "hall")["seen_by"] = [BEN]
    # Moved to the other floor.
    moved = new["floors"][0]["furniture"].pop()
    part(old, "furniture", moved["id"])["seen_by"] = [ANNA]
    new["floors"][1]["furniture"].append(moved)
    copy = {**part(new, "devices", "d2"), "id": "new", "seen_by": [ANNA]}
    new["floors"][0]["devices"].append(copy)

    kept = keep_rights(old, new)
    assert kept["rights"] == old["rights"]
    assert part(kept, "rooms", "bedroom")["seen_by"] == [ANNA]
    assert part(kept, "rooms", "hall")["seen_by"] is None
    # Two floors can have the same id for different things.
    assert part(kept, "devices", "d1")["seen_by"] is None
    assert part(kept, "devices", "d1", 1)["seen_by"] == []
    assert part(kept, "furniture", moved["id"], 1)["seen_by"] == [ANNA]
    # A copy keeps what it was copied with.
    assert part(kept, "devices", "new")["seen_by"] == [ANNA]


# Over the connection


@pytest.fixture
async def visitor_id(hass: HomeAssistant, hass_read_only_access_token: str) -> str:
    """Return the id of the user who is no admin."""
    token = hass.auth.async_validate_access_token(hass_read_only_access_token)
    return token.user.id


type Save = Callable[[dict[str, Any]], Any]


async def test_the_server_decides(
    hass: HomeAssistant,
    client: Client,  # noqa: F811
    visitor: Client,  # noqa: F811
    visitor_id: str,
) -> None:
    """A visitor gets a plan without the hidden things, with nothing to work around."""
    areas = ar.async_get(hass)
    bedroom = areas.async_create("Bedroom")
    entities = er.async_get(hass)
    entry = entities.async_get_or_create(
        "light", "demo", "1", suggested_object_id="ceiling"
    )
    entities.async_update_entity(entry.entity_id, area_id=bedroom.id)

    plan = small()
    room = part(plan, "rooms", "bedroom")
    room["area_id"] = bedroom.id
    plan_id = (await client.ok("plan/save", plan=plan))["id"]
    assert (await visitor.ok("plan/list"))[0]["can_edit"] is False
    assert (await client.ok("plan/list"))[0]["can_edit"] is True

    room["seen_by"] = [ANNA]
    await client.ok("plan/save", plan_id=plan_id, base_revision=1, plan=plan)
    got = await visitor.ok("plan/get", plan_id=plan_id)
    assert "light.ceiling" in got["access"]["hidden_entities"]
    assert "light.bed" not in json.dumps(got["plan"])
    assert (await client.ok("plan/get", plan_id=plan_id))["plan"] == plan

    # Older versions and the file have everything in them.
    for command, more in (
        ("plan/get", {"revision": 1}),
        ("plan/versions", {}),
        ("plan/export", {}),
        ("plan/save", {"base_revision": 2, "plan": plan}),
        ("plan/restore", {"revision": 1, "base_revision": 2}),
        ("plan/delete", {}),
    ):
        error = await visitor.error(command, plan_id=plan_id, **more)
        assert error["code"] == "unauthorized", command

    # Not for this person at all: it is as if there was no plan.
    plan["rights"]["open"] = [ANNA]
    await client.ok("plan/save", plan_id=plan_id, base_revision=2, plan=plan)
    assert await visitor.ok("plan/list") == []
    error = await visitor.error("plan/get", plan_id=plan_id)
    assert error["code"] == "not_found"


async def test_an_editor_who_is_no_administrator(
    client: Client,  # noqa: F811
    visitor: Client,  # noqa: F811
    visitor_id: str,
) -> None:
    """They change the plan, but not who sees what, and make or delete no plan."""
    plan = small(edit=[visitor_id])
    part(plan, "rooms", "bedroom")["seen_by"] = [ANNA]
    plan_id = (await client.ok("plan/save", plan=plan))["id"]
    got = await visitor.ok("plan/get", plan_id=plan_id)
    assert got["access"]["can_edit"] is True
    assert got["plan"] == plan

    changed = deepcopy(plan)
    changed["name"] = "New name"
    changed["rights"] = {"open": None, "edit": [], "buttons": {}}
    part(changed, "rooms", "bedroom")["seen_by"] = None
    await visitor.ok("plan/save", plan_id=plan_id, base_revision=1, plan=changed)
    stored = (await client.ok("plan/get", plan_id=plan_id))["plan"]
    assert stored == {**plan, "name": "New name"}
    assert len(await visitor.ok("plan/versions", plan_id=plan_id)) == 2

    for command, more in (
        ("plan/delete", {"plan_id": plan_id}),
        ("plan/save", {"plan": plan}),
        ("plan/import", {"data": plan}),
    ):
        assert (await visitor.error(command, **more))["code"] == "unauthorized"


async def test_going_back_does_not_show_hidden_things_again(
    client: Client,  # noqa: F811
    visitor: Client,  # noqa: F811
) -> None:
    """An older version comes back without its old rights."""
    plan = small()
    plan_id = (await client.ok("plan/save", plan=plan))["id"]
    part(plan, "devices", "d2")["seen_by"] = []
    await client.ok("plan/save", plan_id=plan_id, base_revision=1, plan=plan)
    await client.ok("plan/restore", plan_id=plan_id, revision=1, base_revision=2)
    got = await visitor.ok("plan/get", plan_id=plan_id)
    assert got["access"]["hidden_entities"] == ["light.hall"]


async def test_news_only_for_who_may_open_it(
    client: Client,  # noqa: F811
    visitor: Client,  # noqa: F811
) -> None:
    """A plan goes away when it is closed for somebody, and comes back."""
    plan = small()
    plan_id = (await client.ok("plan/save", plan=plan))["id"]
    await visitor.socket.send_json_auto_id({"type": "exo_floor_planner/subscribe"})
    assert (await visitor.socket.receive_json())["success"]

    async def news() -> dict[str, Any]:
        return (await visitor.socket.receive_json())["event"]

    assert [p["id"] for p in (await news())["plans"]] == [plan_id]
    closed = {**plan, "rights": {"open": [ANNA]}}
    await client.ok("plan/save", plan_id=plan_id, base_revision=1, plan=closed)
    assert await news() == {"type": "removed", "plan_id": plan_id}
    await client.ok("plan/save", plan_id=plan_id, base_revision=2, plan=plan)
    event = await news()
    assert event["type"] == "changed"
    assert event["plan"]["can_edit"] is False
