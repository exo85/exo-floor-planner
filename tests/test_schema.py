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


def _drop_version_35(plan: dict[str, Any]) -> None:
    """Before version 35, nothing changed its look on a condition."""
    assert plan.pop("piece_mark_size") == 2.5
    for floor in plan["floors"]:
        for item in floor["furniture"] + floor["devices"]:
            assert item.pop("looks") == []
        for piece in floor["furniture"]:
            assert piece.pop("mark_size") is None


def _drop_version_34(plan: dict[str, Any]) -> None:
    """Before version 34, nothing was locked."""
    _drop_version_35(plan)
    for floor in plan["floors"]:
        for item in floor["furniture"] + floor["devices"]:
            assert item.pop("locked") is False


def _drop_version_33(plan: dict[str, Any]) -> None:
    """Before version 33, nothing belonged together."""
    _drop_version_34(plan)
    for floor in plan["floors"]:
        for item in floor["furniture"] + floor["devices"]:
            assert item.pop("group") is None


def _drop_version_32(plan: dict[str, Any]) -> None:
    """Before version 32, no furniture stood out as a button."""
    _drop_version_33(plan)
    assert plan.pop("piece_mark") == "none"
    assert plan.pop("piece_mark_color") is None
    for floor in plan["floors"]:
        for piece in floor["furniture"]:
            assert piece.pop("mark") is None
            assert piece.pop("mark_color") is None


def _drop_version_31(plan: dict[str, Any]) -> None:
    """Before version 31, nothing leaned like a roof."""
    _drop_version_32(plan)
    for floor in plan["floors"]:
        for piece in floor["furniture"]:
            assert piece.pop("tilt") == 0


def _drop_version_30(plan: dict[str, Any]) -> None:
    """Before version 30, every door and window had one wing."""
    _drop_version_31(plan)
    for floor in plan["floors"]:
        for opening in floor["openings"]:
            assert opening.pop("wings") == []


def _drop_version_28(plan: dict[str, Any]) -> None:
    """Before version 28, nobody knew where a robot or a car is."""
    _drop_version_30(plan)
    for floor in plan["floors"]:
        for piece in floor["furniture"]:
            assert piece.pop("travel") is None


def _drop_version_27(plan: dict[str, Any]) -> None:
    """Before version 27, no furniture told about the work at home."""
    _drop_version_28(plan)
    for floor in plan["floors"]:
        for piece in floor["furniture"]:
            assert piece.pop("chores") == []


def _drop_version_26(plan: dict[str, Any]) -> None:
    """Before version 26, no roof had solar modules."""
    _drop_version_27(plan)
    for floor in plan["floors"]:
        if floor["roof"] is not None:
            assert floor["roof"].pop("solar") == []


def _drop_version_25(plan: dict[str, Any]) -> None:
    """Before version 25, nobody could choose what a screen shows."""
    _drop_version_26(plan)
    for floor in plan["floors"]:
        for piece in floor["furniture"]:
            assert piece.pop("screen") is None


def _drop_version_24(plan: dict[str, Any]) -> None:
    """Before version 24, nobody could bring their own 3D models."""
    _drop_version_25(plan)
    for floor in plan["floors"]:
        for piece in floor["furniture"]:
            assert (piece.pop("model"), piece.pop("out")) == (None, 100)


def _drop_version_23(plan: dict[str, Any]) -> None:
    """Before version 23, nobody could choose how stairs and kitchens are built."""
    _drop_version_24(plan)
    assert plan.pop("lengths") == "auto"
    for floor in plan["floors"]:
        for piece in floor["furniture"]:
            assert (piece.pop("stairs"), piece.pop("units")) == (None, None)


def _drop_version_22(plan: dict[str, Any]) -> None:
    """Before version 22, there were no roofs and no weather."""
    _drop_version_23(plan)
    assert (plan.pop("weather"), plan.pop("sunlight")) == ("auto", True)
    for floor in plan["floors"]:
        assert floor.pop("roof") is None


def _drop_version_20(plan: dict[str, Any]) -> None:
    """Before version 20, nobody could decide about each line of a button."""
    _drop_version_22(plan)
    for floor in plan["floors"]:
        for item in [*floor["devices"], *floor["furniture"]]:
            if item.get("style"):
                assert item["style"].pop("rows") is None
                assert item["style"].pop("show_icon") is True


def _drop_version_19(plan: dict[str, Any]) -> None:
    """Before version 19, everybody saw everything."""
    _drop_version_20(plan)
    assert plan.pop("rights") == {"open": None, "edit": [], "buttons": {}}
    for floor in plan["floors"]:
        assert floor.pop("seen_by") is None
        for kind in ("rooms", "grounds", "openings", "furniture", "devices"):
            for item in floor.get(kind, []):
                assert item.pop("seen_by") is None


def _drop_version_18(plan: dict[str, Any]) -> None:
    """Before version 18, nobody could choose the text or the icon of a button."""
    _drop_version_19(plan)
    for floor in plan["floors"]:
        for item in [*floor["devices"], *floor["furniture"]]:
            assert item.pop("style") is None
        for piece in floor["furniture"]:
            assert piece.pop("plate_colors") == {}


def _drop_version_17(plan: dict[str, Any]) -> None:
    """Before version 17, a button had one value, and the light followed the sun."""
    _drop_version_18(plan)
    assert plan.pop("daytime") == "auto"
    for preset in plan.get("presets", []):
        assert preset.pop("daytime") is None
    for floor in plan["floors"]:
        for item in [*floor["devices"], *floor["furniture"]]:
            assert item.pop("values") == []
            assert item.pop("show_period") is True
        for piece in floor["furniture"]:
            assert piece.pop("tap_action") is None
            assert piece.pop("show_state") is False


def _drop_version_16(plan: dict[str, Any]) -> None:
    """Before version 16, all lamps gave the usual light."""
    _drop_version_17(plan)
    for floor in plan["floors"]:
        for lamp in [*floor["devices"], *floor["furniture"]]:
            assert lamp.pop("light") is None


def _drop_version_15(plan: dict[str, Any]) -> None:
    """Before version 15, nobody could save presets."""
    _drop_version_16(plan)
    assert plan.pop("presets") == []


def _drop_version_14(plan: dict[str, Any]) -> None:
    """Before version 14, nothing warned about open windows."""
    _drop_version_15(plan)
    assert plan.pop("warn_open") == "useful"


def _drop_version_13(plan: dict[str, Any]) -> None:
    """Before version 13, the colours of a button with a value were its outline."""
    _drop_version_14(plan)
    assert plan.pop("main_box") is None
    for floor in plan["floors"]:
        for device in floor["devices"]:
            assert device.pop("period") is None
            lines = {n: device.pop(f"outline_{n}") for n in ("on", "off")}
            if device["display"] == "label":
                for name, line in lines.items():
                    assert device[f"color_{name}"] is None
                    device[f"color_{name}"] = line
            else:
                assert lines == {"on": None, "off": None}


def _drop_version_12(plan: dict[str, Any]) -> None:
    """Before version 12, textures were not turned, and cabinets had usual fronts."""
    _drop_version_13(plan)
    for floor in plan["floors"]:
        assert floor.pop("outside_turn") == 0
        for room in floor["rooms"]:
            assert (room.pop("floor_turn"), room.pop("wall_turn")) == (0, 0)
        for thing in [*floor["walls"], *floor["grounds"]]:
            assert thing.pop("turn") == 0
        for piece in floor["furniture"]:
            assert piece.pop("part_colors") == {}
            for name in ("doors", "drawers", "drawers_at"):
                assert piece.pop(name) is None


def _drop_version_11(plan: dict[str, Any]) -> None:
    """Before version 11, nobody could draw the electrical installation."""
    _drop_version_12(plan)
    assert plan.pop("circuits") == []
    for floor in plan["floors"]:
        assert floor.pop("wiring") == []


def _drop_version_10(plan: dict[str, Any]) -> None:
    """Before version 10, there were no people on a plan."""
    _drop_version_11(plan)
    assert plan.pop("people") == []


def _drop_version_9(plan: dict[str, Any]) -> None:
    """Before version 9, nobody could choose sensors or colours for heat maps."""
    _drop_version_10(plan)
    assert plan.pop("heat") == {}
    for floor in plan["floors"]:
        for room in floor["rooms"]:
            assert room.pop("sensors") == {}


def _drop_version_7(plan: dict[str, Any]) -> None:
    """Before version 7, floors had no holes, and devices no colours for on and off."""
    _drop_version_9(plan)
    for floor in plan["floors"]:
        assert floor.pop("holes") == []
        for device in floor["devices"]:
            assert device.pop("color_on") is None
            assert device.pop("color_off") is None


def _drop_version_6(plan: dict[str, Any]) -> None:
    """Before version 6, nobody could move the name of a room, or lift furniture."""
    _drop_version_7(plan)
    for floor in plan["floors"]:
        for place in [*floor["rooms"], *floor["grounds"]]:
            assert place.pop("name_at") is None
        for piece in floor["furniture"]:
            assert piece.pop("z") == 0


def test_old_plan_becomes_the_current_version() -> None:
    """Nothing of an old plan is lost, and what is new looks as before."""
    old = json.loads((PLANS / "valid" / "version-1.json").read_text())
    plan = parse_plan(old)
    assert plan["schema"] == SCHEMA_VERSION == 35
    assert plan.pop("alarm_entity") is None
    floor = plan["floors"][0]
    assert floor["devices"][0].pop("thresholds") is None
    assert floor["devices"][0].pop("camera") is None
    _drop_version_7(plan)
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
        assert piece.pop("z") == 0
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
    _drop_version_6(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_4_stays_as_it_is() -> None:
    """Nobody gets a shield on the plan without choosing an alarm."""
    old = json.loads((PLANS / "valid" / "version-4.json").read_text())
    plan = parse_plan(old)
    assert plan.pop("alarm_entity") is None
    _drop_version_6(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_5_looks_as_before() -> None:
    """What hangs on a wall stays there. Its height is the one of the piece itself."""
    old = json.loads((PLANS / "valid" / "version-5.json").read_text())
    plan = parse_plan(old)
    hung = {
        piece["type"]: (piece["h"], piece["z"])
        for piece in plan["floors"][0]["furniture"]
        if piece["z"]
    }
    assert hung == {"wall_cabinet": (0.7, 1.45), "wall_tv": (0.826, 0.924)}
    for piece, before in zip(
        plan["floors"][0]["furniture"], old["floors"][0]["furniture"], strict=True
    ):
        if piece["z"]:
            piece["z"], piece["h"] = 0, round(piece["h"] + piece["z"], 3)
            assert piece["h"] == before["h"]
    _drop_version_6(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_6_stays_as_it_is() -> None:
    """Nobody has chosen colours for on and off yet."""
    old = json.loads((PLANS / "valid" / "version-6.json").read_text())
    plan = parse_plan(old)
    _drop_version_7(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_7_stays_as_it_is() -> None:
    """Version 8 only knows more themes."""
    old = json.loads((PLANS / "valid" / "version-7.json").read_text())
    plan = parse_plan(old)
    _drop_version_9(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_8_stays_as_it_is() -> None:
    """The sensors of a room are found by themselves until somebody chooses them."""
    old = json.loads((PLANS / "valid" / "version-8.json").read_text())
    plan = parse_plan(old)
    _drop_version_9(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_9_stays_as_it_is() -> None:
    """People are found by themselves until somebody changes how they are shown."""
    old = json.loads((PLANS / "valid" / "version-9.json").read_text())
    plan = parse_plan(old)
    _drop_version_10(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_10_stays_as_it_is() -> None:
    """A plan without breakers looks as before."""
    old = json.loads((PLANS / "valid" / "version-10.json").read_text())
    plan = parse_plan(old)
    _drop_version_11(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_11_stays_as_it_is() -> None:
    """No texture is turned, and cabinets have as many doors as before."""
    old = json.loads((PLANS / "valid" / "version-11.json").read_text())
    plan = parse_plan(old)
    _drop_version_12(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_12_looks_as_before() -> None:
    """What was a line around a button still is, and counters show what they did."""
    old = json.loads((PLANS / "valid" / "version-12.json").read_text())
    plan = parse_plan(old)
    _drop_version_13(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_13_stays_as_it_is() -> None:
    """It warns about open windows when it matters."""
    old = json.loads((PLANS / "valid" / "version-13.json").read_text())
    plan = parse_plan(old)
    assert plan["warn_open"] == "useful"
    assert plan["main_box"] == old["main_box"]
    assert plan["schema"] == SCHEMA_VERSION


def test_version_14_stays_as_it_is() -> None:
    """It has no presets."""
    old = json.loads((PLANS / "valid" / "version-14.json").read_text())
    plan = parse_plan(old)
    _drop_version_15(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_15_stays_as_it_is() -> None:
    """Its lamps give the usual light."""
    old = json.loads((PLANS / "valid" / "version-15.json").read_text())
    plan = parse_plan(old)
    _drop_version_16(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_16_stays_as_it_is() -> None:
    """Every button has one value."""
    old = json.loads((PLANS / "valid" / "version-16.json").read_text())
    plan = parse_plan(old)
    _drop_version_17(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_17_stays_as_it_is() -> None:
    """All buttons have their usual look."""
    old = json.loads((PLANS / "valid" / "version-17.json").read_text())
    plan = parse_plan(old)
    _drop_version_18(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_18_stays_as_it_is() -> None:
    """Everybody still sees everything."""
    old = json.loads((PLANS / "valid" / "version-18.json").read_text())
    plan = parse_plan(old)
    _drop_version_19(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_19_stays_as_it_is() -> None:
    """All buttons keep their text."""
    old = json.loads((PLANS / "valid" / "version-19.json").read_text())
    plan = parse_plan(old)
    _drop_version_20(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_20_stays_as_it_is() -> None:
    """Everybody sees the new button until somebody decides otherwise."""
    old = json.loads((PLANS / "valid" / "version-20.json").read_text())
    plan = parse_plan(old)
    assert "news" not in plan["rights"]["buttons"]
    assert plan["rights"] == old["rights"]
    assert plan["schema"] == SCHEMA_VERSION


def test_version_21_stays_as_it_is() -> None:
    """No house gets a roof by itself."""
    old = json.loads((PLANS / "valid" / "version-21.json").read_text())
    plan = parse_plan(old)
    _drop_version_22(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_22_stays_as_it_is() -> None:
    """All stairs look as before."""
    old = json.loads((PLANS / "valid" / "version-22.json").read_text())
    plan = parse_plan(old)
    _drop_version_23(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_23_stays_as_it_is() -> None:
    """All furniture stays the one from the list."""
    old = json.loads((PLANS / "valid" / "version-23.json").read_text())
    plan = parse_plan(old)
    _drop_version_24(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_24_stays_as_it_is() -> None:
    """A TV shows what its player plays, as before."""
    old = json.loads((PLANS / "valid" / "version-24.json").read_text())
    plan = parse_plan(old)
    _drop_version_25(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_25_stays_as_it_is() -> None:
    """No roof gets solar modules by itself."""
    old = json.loads((PLANS / "valid" / "version-25.json").read_text())
    plan = parse_plan(old)
    _drop_version_26(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_26_stays_as_it_is() -> None:
    """No bin says when it goes out by itself."""
    old = json.loads((PLANS / "valid" / "version-26.json").read_text())
    plan = parse_plan(old)
    _drop_version_27(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_27_stays_as_it_is() -> None:
    """Every car is where it was drawn."""
    old = json.loads((PLANS / "valid" / "version-27.json").read_text())
    plan = parse_plan(old)
    _drop_version_28(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_30_stays_as_it_is() -> None:
    """Nothing leans."""
    old = json.loads((PLANS / "valid" / "version-30.json").read_text())
    plan = parse_plan(old)
    _drop_version_31(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_31_stays_as_it_is() -> None:
    """No furniture is marked."""
    old = json.loads((PLANS / "valid" / "version-31.json").read_text())
    plan = parse_plan(old)
    _drop_version_32(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_32_stays_as_it_is() -> None:
    """Nothing belongs together."""
    old = json.loads((PLANS / "valid" / "version-32.json").read_text())
    plan = parse_plan(old)
    _drop_version_33(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_33_stays_as_it_is() -> None:
    """Nothing is locked."""
    old = json.loads((PLANS / "valid" / "version-33.json").read_text())
    plan = parse_plan(old)
    _drop_version_34(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_version_34_stays_as_it_is() -> None:
    """No conditions, and lines are as wide as before."""
    old = json.loads((PLANS / "valid" / "version-34.json").read_text())
    plan = parse_plan(old)
    _drop_version_35(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


@pytest.mark.parametrize("version", [28, 29])
def test_versions_before_wings_stay_as_they_are(version: int) -> None:
    """All windows have one wing until somebody adds more."""
    old = json.loads((PLANS / "valid" / f"version-{version}.json").read_text())
    plan = parse_plan(old)
    _drop_version_30(plan)
    assert plan == {**old, "schema": SCHEMA_VERSION}


def test_files_that_a_plan_needs() -> None:
    """Pictures to trace and own 3D models, also in a broken plan."""
    plan = json.loads((PLANS / "valid" / "all-fields.json").read_text())
    background = plan["floors"][0]["background"]["image_id"]
    assert image_ids(plan) == {
        background,
        "00112233445566778899aabbccddeeff",
        "ffeeddccbbaa99887766554433221100",
        "0123456789abcdef0123456789abcdef",
    }
    screens = [{"screen": 5}, {"screen": {"shows": 5, "rules": [7, {"shows": 7}]}}]
    pieces = ["no", {"model": 5}, {"model": {"id": 5}}, *screens]
    broken = {"floors": [{"furniture": pieces}, 7]}
    assert image_ids(broken) == set()


def test_wrong_device_in_an_old_plan() -> None:
    """What is wrong stays where it was, also when its colour moves."""
    device = {"id": "d1", "entity_id": "light.a", "x": 0, "y": 0, "display": "label"}
    with pytest.raises(PlanInvalidError) as error:
        parse_plan(
            {
                "schema": 12,
                "floors": [{"id": "a", "devices": [{**device, "color_on": 5}, "no"]}],
            }
        )
    assert [p.path for p in error.value.problems] == [
        "floors[0].devices[0].outline_on",
        "floors[0].devices[1]",
    ]


def test_wrong_furniture_in_an_old_plan() -> None:
    """What is wrong in an old plan is found, and nothing breaks before that."""
    pieces = [
        {"id": "f1", "type": "wall_tv", "x": 0, "y": 0, "w": "wide", "d": 0.1, "h": 1},
        {"id": "f2", "type": 5, "x": 0, "y": 0, "w": 1, "d": 0.1, "h": 1},
        "not a piece",
    ]
    with pytest.raises(PlanInvalidError) as error:
        parse_plan({"schema": 5, "floors": [{"id": "a", "furniture": pieces}]})
    assert [p.path for p in error.value.problems] == [
        "floors[0].furniture[0].w",
        "floors[0].furniture[1].type",
        "floors[0].furniture[2]",
    ]
    for floors in ("none", [5, {"id": "a", "furniture": "none"}]):
        with pytest.raises(PlanInvalidError):
            parse_plan({"schema": 5, "floors": floors})


def test_image_ids_of_broken_plan() -> None:
    """Pictures of broken plans are found too, so they are not deleted."""
    assert image_ids(None) == set()
    assert image_ids({"floors": "x"}) == set()
    assert image_ids(
        {"schema": 9, "floors": [{"background": {"image_id": "abc"}}, 5]}
    ) == {"abc"}
