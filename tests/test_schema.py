"""Test the checks for plans, with the same files as the frontend."""

import json
from pathlib import Path
from typing import Any

import pytest

from custom_components.exo_floor_planner.schema import (
    SCHEMA_VERSION,
    PlanInvalidError,
    image_ids,
    migrate,
    parse_plan,
)

PLANS = Path(__file__).parent / "fixtures" / "plans"


def files(kind: str) -> list[Any]:
    """Return all files of one kind as test parameters."""
    return [
        pytest.param(json.loads(path.read_text("utf-8")), id=path.stem)
        for path in sorted((PLANS / kind).glob("*.json"))
    ]


@pytest.mark.parametrize("plan", files("valid"))
def test_valid(plan: dict[str, Any]) -> None:
    """Good plans are accepted, and are complete afterwards."""
    result = parse_plan(plan)
    assert parse_plan(result) == result


@pytest.mark.parametrize("case", files("invalid"))
def test_invalid(case: dict[str, Any]) -> None:
    """Bad plans are refused at the same places as in the frontend."""
    with pytest.raises(PlanInvalidError) as err:
        parse_plan(case["plan"])
    assert [problem.path for problem in err.value.problems] == case["problems"]


def test_fills_in_missing_fields() -> None:
    """A short plan becomes complete, without shared lists between floors."""
    plan = parse_plan({"schema": 1, "floors": [{"id": "a"}, {"id": "b"}]})
    assert plan["name"] == "Home"
    first, second = plan["floors"]
    assert first["height"] == 2.5
    assert first["rooms"] == []
    assert first["rooms"] is not second["rooms"]
    assert first["background"] is not second["background"]


def test_leaves_out_unknown_fields() -> None:
    """Fields that we do not know are not stored."""
    plan = parse_plan({"schema": 1, "evil": 1, "floors": [{"id": "a", "evil": 2}]})
    assert "evil" not in json.dumps(plan)


def test_message_is_short() -> None:
    """Many problems do not make an endless message."""
    room = {"id": "!", "points": 1}
    with pytest.raises(PlanInvalidError, match=r"\(and 15 more\)"):
        parse_plan({"schema": 1, "floors": [{"id": "a", "rooms": [room] * 10}]})


def test_migrate() -> None:
    """Old plans go through every step."""
    steps = {
        1: lambda plan: {**plan, "title": plan["name"]},
        2: lambda plan: {**plan, "title": plan["title"] + "!"},
    }
    assert migrate({"schema": 1, "name": "Home"}, steps, 3) == {
        "schema": 3,
        "name": "Home",
        "title": "Home!",
    }


def _drop_name_places(plan: dict[str, Any]) -> None:
    """Before version 6, nobody could move the name of a room."""
    for floor in plan["floors"]:
        for place in [*floor["rooms"], *floor["grounds"]]:
            assert place.pop("name_at") is None


def test_old_plan_becomes_the_current_version() -> None:
    """Nothing of an old plan is lost, and what is new looks as before."""
    old = json.loads((PLANS / "valid" / "version-1.json").read_text())
    plan = parse_plan(old)
    assert plan["schema"] == SCHEMA_VERSION == 6
    assert plan.pop("alarm_entity") is None
    floor = plan["floors"][0]
    assert floor["devices"][0].pop("thresholds") is None
    assert floor["devices"][0].pop("camera") is None
    assert (plan.pop("theme"), plan.pop("theme_night"), plan.pop("accent")) == (
        "home",
        None,
        None,
    )
    assert floor.pop("outside_color") is None
    assert floor.pop("outside_material") == "paint"
    assert floor.pop("grounds") == []
    for room in floor["rooms"]:
        assert room.pop("name_at") is None
        assert room.pop("floor_color") is None
        assert room.pop("wall_material") == "paint"
    for wall in floor["walls"]:
        assert wall.pop("color") is None
        assert wall.pop("material") is None
    for piece in floor["furniture"]:
        assert piece.pop("wood_color") is None
        assert piece.pop("door_entities") == []
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_3_stays_as_it_is() -> None:
    """Cameras get a direction only when somebody chooses one."""
    old = json.loads((PLANS / "valid" / "version-3.json").read_text())
    plan = parse_plan(old)
    for floor in plan["floors"]:
        for device in floor["devices"]:
            assert device.pop("camera") is None
    assert plan.pop("alarm_entity") is None
    _drop_name_places(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_4_stays_as_it_is() -> None:
    """Nobody gets a shield on the plan without choosing an alarm."""
    old = json.loads((PLANS / "valid" / "version-4.json").read_text())
    plan = parse_plan(old)
    assert plan.pop("alarm_entity") is None
    _drop_name_places(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_5_stays_as_it_is() -> None:
    """Names of rooms stay where they fit best until somebody moves them."""
    old = json.loads((PLANS / "valid" / "version-5.json").read_text())
    plan = parse_plan(old)
    _drop_name_places(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_image_ids_of_broken_plan() -> None:
    """Pictures of broken plans are found too, so they are not deleted."""
    assert image_ids(None) == set()
    assert image_ids({"floors": "x"}) == set()
    assert image_ids(
        {"schema": 9, "floors": [{"background": {"image_id": "abc"}}, 5]}
    ) == {"abc"}
