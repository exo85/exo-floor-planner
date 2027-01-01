"""Who may open and change a plan, and what somebody sees of it.

The plan says it itself: `rights` for the whole plan, and `seen_by` for a floor, a room,
an area outside, a device, furniture, a door or a window. None is everybody, a list only
these users. Administrators and those who may edit the plan always see all of it,
because nobody can edit what they do not see.

What somebody may not see never leaves the server. This is about the plan only: Home
Assistant itself still tells every user about every entity.
"""

from collections.abc import Callable, Iterator
from copy import deepcopy
import json
import math
from typing import Any, Final

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import device_registry as dr, entity_registry as er

type Json = dict[str, Any]

NO_RIGHTS: Final[Json] = {"open": None, "edit": [], "buttons": {}}
# What has its own `seen_by` on a floor.
KINDS: Final = ("rooms", "grounds", "openings", "furniture", "devices")
_LINKS: Final = ("contact_entity", "cover_entity", "lock_entity")
# How far a door is looked for on both sides of its wall, in metres.
_BESIDE: Final = 0.1


def _is_for(seen_by: list[str] | None, user_id: str) -> bool:
    return seen_by is None or user_id in seen_by


def can_edit(plan: Json, user_id: str, is_admin: bool) -> bool:
    """Return whether somebody may change this plan."""
    return is_admin or user_id in plan["rights"]["edit"]


def can_open(plan: Json, user_id: str, is_admin: bool) -> bool:
    """Return whether somebody may see this plan at all."""
    if can_edit(plan, user_id, is_admin):
        return True
    return _is_for(plan["rights"]["open"], user_id) and any(
        _is_for(floor["seen_by"], user_id) for floor in plan["floors"]
    )


@callback
def entities_of_areas(hass: HomeAssistant) -> Callable[[str], set[str]]:
    """Return a function that lists the entities of an area."""

    def entities(area_id: str) -> set[str]:
        registry = er.async_get(hass)
        found = {e.entity_id for e in er.async_entries_for_area(registry, area_id)}
        for device in dr.async_entries_for_area(dr.async_get(hass), area_id):
            found |= {
                entity.entity_id
                for entity in er.async_entries_for_device(
                    registry, device.id, include_disabled_entities=True
                )
                # Its own area counts more than the one of its device.
                if entity.area_id in (None, area_id)
            }
        return found

    return entities


def plan_for(
    plan: Json,
    user_id: str,
    is_admin: bool,
    entities_of_area: Callable[[str], set[str]],
) -> tuple[Json, Json]:
    """Return the plan as somebody may see it, and what is missing."""
    access: Json = {
        "can_edit": can_edit(plan, user_id, is_admin),
        "hidden_entities": [],
        "hidden_places": [],
        "hidden_buttons": [],
    }
    if access["can_edit"]:
        return plan, access
    buttons = {
        name
        for name, users in plan["rights"]["buttons"].items()
        if not _is_for(users, user_id)
    }
    plan = deepcopy(plan)
    hidden: set[str] = set()
    places: list[str] = []
    floors = []
    for floor in plan["floors"]:
        if _is_for(floor["seen_by"], user_id):
            floors.append(floor)
            places += _hide_on_floor(floor, user_id, hidden, entities_of_area)
        else:
            hidden |= _entities_on(floor)
            for room in (*floor["rooms"], *floor["grounds"]):
                if room["area_id"]:
                    hidden |= entities_of_area(room["area_id"])
    plan["floors"] = floors
    _forget(plan, hidden, buttons)
    # Nobody has to know who else sees something.
    plan["rights"] = deepcopy(NO_RIGHTS)
    for floor in floors:
        floor["seen_by"] = None
        # The picture to trace is only used by the editor.
        floor["background"]["image_id"] = None
        for kind in KINDS:
            for item in floor[kind]:
                item["seen_by"] = None
    access["hidden_entities"] = sorted(hidden)
    access["hidden_places"] = places
    access["hidden_buttons"] = sorted(buttons)
    return plan, access


def _hide_on_floor(
    floor: Json,
    user_id: str,
    hidden: set[str],
    entities_of_area: Callable[[str], set[str]],
) -> list[str]:
    """Take away what somebody may not see. Fill `hidden`, return the empty rooms."""
    rooms = [
        room
        for room in (*floor["rooms"], *floor["grounds"])
        if not _is_for(room["seen_by"], user_id)
    ]

    def is_hidden(item: Json) -> bool:
        return not _is_for(item["seen_by"], user_id) or _is_in(floor, rooms, item)

    for kind in ("furniture", "devices"):
        for item in floor[kind]:
            if is_hidden(item):
                hidden |= _entities_of(item)
        floor[kind] = [item for item in floor[kind] if not is_hidden(item)]
    floor["wiring"] = [p for p in floor["wiring"] if not _is_in(floor, rooms, p)]
    walls = {wall["id"]: wall for wall in floor["walls"]}
    for opening in floor["openings"]:
        if not _is_for(opening["seen_by"], user_id) or any(
            _contains(room["points"], point)
            for point in _beside(opening, walls[opening["wall_id"]])
            for room in rooms
        ):
            hidden |= _entities_of(opening)
    for room in rooms:
        for sensors in room.get("sensors", {}).values():
            hidden |= set(sensors)
        if room["area_id"]:
            hidden |= entities_of_area(room["area_id"])
        room.update(name="", name_at=None, area_id=None)
        if "sensors" in room:
            room["sensors"] = {}
    return [room["id"] for room in rooms]


def _is_in(floor: Json, hidden_rooms: list[Json], item: Json) -> bool:
    """Return whether something is in a hidden room. A room counts before the garden."""
    point = (item["x"], item["y"])
    around = [r["id"] for r in hidden_rooms if _contains(r["points"], point)]
    rooms = [r["id"] for r in floor["rooms"] if _contains(r["points"], point)]
    # A visible room can stand on a hidden lawn.
    return any(i in rooms for i in around) or (bool(around) and not rooms)


def _contains(polygon: list[list[float]], point: tuple[float, float]) -> bool:
    x, y = point
    inside = False
    for (ax, ay), (bx, by) in zip(polygon, (*polygon[1:], polygon[0]), strict=True):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            inside = not inside
    return inside


def _beside(opening: Json, wall: Json) -> Iterator[tuple[float, float]]:
    """Return a point on each side of a door."""
    (ax, ay), (bx, by) = wall["a"], wall["b"]
    length = math.dist(wall["a"], wall["b"]) or 1
    dx, dy = (bx - ax) / length, (by - ay) / length
    x, y = ax + dx * opening["offset"], ay + dy * opening["offset"]
    away = wall["thickness"] / 2 + _BESIDE
    yield x - dy * away, y + dx * away
    yield x + dy * away, y - dx * away


def _entities_of(item: Json) -> set[str]:
    """Return every entity that a device, furniture, or a door has."""
    camera = item.get("camera") or {}
    screen = item.get("screen") or {"shows": None, "rules": ()}
    found = {
        item.get("entity_id"),
        item.get("entity"),
        camera.get("motion_entity"),
        screen["shows"],
        *(entity for r in screen["rules"] for entity in (r["entity"], r["shows"])),
        *(item.get(link) for link in _LINKS),
        *(wing["contact_entity"] for wing in item.get("wings", ())),
        *item.get("door_entities", ()),
        *(value["entity"] for value in item.get("values", ())),
        *(look["entity"] for look in item.get("looks", ())),
        *(chore["entity"] for chore in item.get("chores", ())),
        *(item.get("travel") or {}).values(),
    }
    # A screen can also show a file.
    return {entity for entity in found if entity and "." in entity}


def _entities_on(floor: Json) -> set[str]:
    found: set[str] = set()
    for kind in ("openings", "furniture", "devices"):
        for item in floor[kind]:
            found |= _entities_of(item)
    for room in floor["rooms"]:
        for sensors in room["sensors"].values():
            found |= set(sensors)
    return found


def _forget(plan: Json, hidden: set[str], buttons: set[str]) -> None:
    """Remove the hidden entities from everywhere else, and what buttons bring."""

    def without(item: Json, *names: str) -> None:
        for name in names:
            if item[name] in hidden:
                item[name] = None

    def visible(entities: list[str]) -> list[str]:
        return [entity for entity in entities if entity not in hidden]

    without(plan, "alarm_entity")
    if "weather" in buttons or plan["weather"] in hidden:
        plan["weather"] = "off"
    plan["people"] = [
        person
        for person in plan["people"]
        if "people" not in buttons and person["entity"] not in hidden
    ]
    for person in plan["people"]:
        without(person, "room_entity")
    if "wiring" in buttons:
        plan["circuits"] = []
    for circuit in plan["circuits"]:
        without(circuit, "entity")
        circuit["entities"] = visible(circuit["entities"])
    plan["presets"] = [] if "presets" in buttons else plan["presets"]
    for preset in plan["presets"]:
        if preset["when_entity"] in hidden:
            preset["when"] = None
        without(preset, "when_entity", "run")
    for floor in plan["floors"]:
        floor["devices"] = [d for d in floor["devices"] if d["entity_id"] not in hidden]
        floor["wiring"] = [] if "wiring" in buttons else floor["wiring"]
        for point in floor["wiring"]:
            point["controls"] = visible(point["controls"])
        for opening in floor["openings"]:
            without(opening, *_LINKS)
            for wing in opening["wings"]:
                without(wing, "contact_entity")
        for room in floor["rooms"]:
            room["sensors"] = {k: visible(v) for k, v in room["sensors"].items()}
        for piece in floor["furniture"]:
            without(piece, "entity")
            if screen := piece["screen"]:
                without(screen, "shows")
                screen["rules"] = [
                    rule
                    for rule in screen["rules"]
                    if not {rule["entity"], rule["shows"]} & hidden
                ]
            piece["chores"] = [c for c in piece["chores"] if c["entity"] not in hidden]
            if piece["travel"]:
                without(piece["travel"], "place", "battery", "charging")
            piece["door_entities"] = [
                None if entity in hidden else entity
                for entity in piece["door_entities"]
            ]
        for item in (*floor["furniture"], *floor["devices"]):
            item["values"] = [v for v in item["values"] if v["entity"] not in hidden]
            item["looks"] = [k for k in item["looks"] if k["entity"] not in hidden]
            for row in (item.get("style") or {}).get("rows") or ():
                row["shows"] = [e for e in row["shows"] if e not in hidden]
            if item.get("camera"):
                without(item["camera"], "motion_entity")
            for action in ("tap_action", "hold_action"):
                if item.get(action) and _mentions(item[action], hidden):
                    item[action] = {"action": "none"}


def _mentions(action: Json, hidden: set[str]) -> bool:
    text = json.dumps(action)
    return any(entity in text for entity in hidden)


def keep_rights(old: Json, new: Json) -> Json:
    """Return the new plan with the rights of the old one.

    For somebody who may edit the plan, but not decide who sees what, and for going back
    to an older version: what is hidden now must not come back by accident.
    """
    new = {**deepcopy(new), "rights": deepcopy(old["rights"])}
    floors = {floor["id"]: floor["seen_by"] for floor in old["floors"]}
    here: dict[tuple[str, str, str], list[str] | None] = {}
    # What was moved to another floor keeps its id.
    anywhere: dict[tuple[str, str], list[str] | None] = {}
    for floor in old["floors"]:
        for kind in KINDS:
            for item in floor[kind]:
                here[kind, floor["id"], item["id"]] = item["seen_by"]
                if item["seen_by"] is not None:
                    anywhere[kind, item["id"]] = item["seen_by"]
    for floor in new["floors"]:
        floor["seen_by"] = floors.get(floor["id"], floor["seen_by"])
        for kind in KINDS:
            for item in floor[kind]:
                key = (kind, floor["id"], item["id"])
                moved = anywhere.get((kind, item["id"]), item["seen_by"])
                item["seen_by"] = here.get(key, moved)
    return new
