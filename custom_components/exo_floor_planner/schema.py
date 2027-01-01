"""Checks every plan before it is stored, with messages a person understands.

The rules are the same as in frontend/src/core/schema.ts. Both are tested with the
files in tests/fixtures/plans, so they can not drift apart.
"""

from collections.abc import Callable
from copy import deepcopy
from dataclasses import dataclass
import json
import math
import re
from typing import Any, Final

SCHEMA_VERSION: Final = 35

MAX_FLOORS: Final = 30
MAX_ROOMS: Final = 1000
MAX_WALLS: Final = 10000
MAX_ITEMS: Final = 5000
MAX_POINTS: Final = 1000
MAX_COORDINATE: Final = 10000
MAX_TEXT: Final = 200
MAX_THRESHOLDS: Final = 10
# Sensors of one piece of furniture.
MAX_DOORS: Final = 40
MAX_VALUES: Final = 4
# Own words in one button.
MAX_LINES: Final = 4
MAX_ROWS: Final = 8
# Doors, or drawers, of one piece of furniture.
MAX_FRONT: Final = 12
MAX_UNITS: Final = 24
MAX_LAYERS: Final = 8
MAX_SCREEN_RULES: Final = 10
MAX_LOOKS: Final = 8
MAX_CHORES: Final = 6
MAX_LAYER_POINTS: Final = 40
MAX_SENSORS: Final = 50
MAX_PEOPLE: Final = 50
MAX_CIRCUITS: Final = 200
MAX_PRESETS: Final = 30
MAX_MEMBERS: Final = 500
MAX_POINTS_TOGETHER: Final = 12
# People in one list of who sees something.
MAX_USERS: Final = 100

PRESET_ICONS: Final = (
    "day",
    "night",
    "away",
    "holiday",
    "security",
    "energy",
    "home",
    "movie",
    "party",
    "work",
    "star",
)
PRESET_LAYERS: Final = (
    "energy",
    "people",
    "security",
    "wiring",
    "temperature",
    "difference",
    "humidity",
    "co2",
    "air",
    "power",
    "efficiency",
)
PRESET_MOMENTS: Final = ("day", "night", "time", "away", "armed", "entity")
PRESET_VIEWS: Final = ("2d", "3d")
DAYTIMES: Final = ("auto", "day", "night")

FLOOR_MATERIALS: Final = (
    "wood",
    "dark_wood",
    "wide_planks",
    "herringbone",
    "chevron",
    "parquet",
    "tile",
    "large_tile",
    "small_tile",
    "hexagon",
    "checker",
    "marble",
    "terrazzo",
    "stone",
    "slate",
    "brick",
    "concrete",
    "carpet",
    "grass",
    "decking",
    "paving",
    "gravel",
    "sand",
    "water",
    "none",
)
WALL_MATERIALS: Final = (
    "paint",
    "plaster",
    "stripes",
    "dots",
    "panels",
    "wainscot",
    "acoustic",
    "wood",
    "tile",
    "metro",
    "brick",
    "stone",
    "concrete",
)
THEMES: Final = (
    "home",
    "neon",
    "blueprint",
    "day",
    "focus",
    "synthwave",
    "cozy",
    "evening",
    "winter",
    "model",
    "pastel",
    "paper",
    "night",
    "ink",
)
OPENING_TYPES: Final = ("door", "window", "sliding_door", "garage_door", "opening")
DEVICE_DISPLAYS: Final = ("auto", "icon", "label", "picture", "hidden")
MEASURES: Final = ("temperature", "humidity", "co2", "air", "power", "energy")
ROOM_SENSORS: Final = (*MEASURES, "presence")
PART_ROLES: Final = ("top", "body", "front", "handle", "legs", "cushion")
BUTTON_COLORS: Final = ("color_on", "outline_on", "color_off", "outline_off")
COUNT_PERIODS: Final = ("day", "week", "month", "quarter", "year")
DRAWER_PLACES: Final = ("above", "below", "left", "right")
RAILINGS: Final = ("none", "left", "right", "both")
STAIR_TURNS: Final = ("right", "left")
KITCHEN_UNITS: Final = (
    "doors",
    "drawers",
    "open",
    "sink",
    "hob",
    "dishwasher",
    "washer",
    "space",
    "corner",
    "tall",
    "tall_oven",
    "fridge",
)
KITCHEN_ABOVE: Final = ("none", "cabinet", "shelf", "hood")
LENGTH_SYSTEMS: Final = ("auto", "metric", "imperial")
PERSON_ICONS: Final = (
    "person",
    "man",
    "woman",
    "child",
    "baby",
    "elder",
    "guest",
    "cat",
    "dog",
    "star",
    "heart",
)
PIECE_MARKS: Final = ("none", "outline", "glow", "dot")
MARK_SIZES: Final = (1, 12)
LOOK_TESTS: Final = ("is", "is_not", "above", "below")
LOOK_OUTLINES: Final = ("same", "on", "off")
OPEN_WARNINGS: Final = ("useful", "always", "never")

WIRING_KINDS: Final = (
    "socket",
    "switch",
    "light",
    "appliance",
    "junction",
    "network",
    "antenna",
)
HEAT_SCALES: Final = ("temperature", "difference", "humidity", "co2", "power")
ROOF_SIDES: Final = ("top", "right", "bottom", "left")
ROOF_STYLES: Final = ("flat", "gable", "hip", "shed")
# What can be there above the plan. Each can be for some people only.
RIGHTS_BUTTONS: Final = (
    "alarm",
    "energy",
    "heat",
    "people",
    "wiring",
    "security",
    "presets",
    "search",
    "news",
    "weather",
)
ACTIONS: Final = ("toggle", "more-info", "none", "navigate", "perform-action")


@dataclass(frozen=True, slots=True)
class Problem:
    """One thing that is wrong, and where."""

    path: str
    message: str

    def __str__(self) -> str:
        """Return a line for a person."""
        return f"{self.path}: {self.message}"


class PlanInvalidError(Exception):
    """The plan can not be stored."""

    def __init__(self, problems: list[Problem]) -> None:
        """Keep the problems, and use the first ones as the message."""
        self.problems = problems
        shown = "; ".join(str(problem) for problem in problems[:5])
        more = f" (and {len(problems) - 5} more)" if len(problems) > 5 else ""
        super().__init__(shown + more)


type Json = dict[str, Any]
type Check = Callable[[Any, str, list[Problem]], Any]


@dataclass(frozen=True, slots=True)
class Field:
    """A field of an object. Without a fallback, a missing field is left out."""

    check: Check
    fallback: Any = None
    required: bool = False
    has_fallback: bool = False


def _required(check: Check) -> Field:
    return Field(check, required=True)


def _optional(check: Check, fallback: Any) -> Field:
    return Field(check, fallback=fallback, has_fallback=True)


def _text(value: Any, path: str, problems: list[Problem]) -> Any:
    if not isinstance(value, str):
        problems.append(Problem(path, "must be text"))
    elif len(value) > MAX_TEXT:
        problems.append(Problem(path, f"must not be longer than {MAX_TEXT} characters"))
    return value


def _pattern(regex: str, message: str) -> Check:
    compiled = re.compile(regex)

    def check(value: Any, path: str, problems: list[Problem]) -> Any:
        if not isinstance(value, str) or not compiled.fullmatch(value):
            problems.append(Problem(path, message))
        return value

    return check


_id = _pattern(r"[A-Za-z0-9_-]{1,64}", "must be a short id of letters, digits, _ or -")
_entity_id = _pattern(
    r"[a-z0-9_]+\.[a-z0-9_]+", "must be an entity id like light.kitchen"
)
# A point of the electrical installation, or a device of Home Assistant.
_wiring_ref = _pattern(
    r"[A-Za-z0-9_-]{1,64}|[a-z0-9_]+\.[a-z0-9_]+",
    "must be the id of a point or an entity id",
)
_screen_source = _pattern(
    r"[0-9a-f]{32}|(camera|image|media_player)\.[a-z0-9_]+",
    "must be a camera, an image, a media player or the id of a file",
)
_startable = _pattern(
    r"(scene|script)\.[a-z0-9_]+",
    "must be a scene or a script like scene.good_night",
)
_time = _pattern(r"([01][0-9]|2[0-3]):[0-5][0-9]", "must be a time like 22:30")
_color = _pattern(r"#[0-9a-fA-F]{6}", "must be a colour like #a1b2c3")


def _number(minimum: float, maximum: float) -> Check:
    def check(value: Any, path: str, problems: list[Problem]) -> Any:
        # In Python, True is a number too.
        if (
            isinstance(value, bool)
            or not isinstance(value, int | float)
            or not math.isfinite(value)
        ):
            problems.append(Problem(path, "must be a number"))
        elif value < minimum or value > maximum:
            problems.append(
                Problem(path, f"must be between {minimum:g} and {maximum:g}")
            )
        return value

    return check


def _whole(minimum: int, maximum: int) -> Check:
    in_range = _number(minimum, maximum)

    def check(value: Any, path: str, problems: list[Problem]) -> Any:
        if isinstance(value, float) and math.isfinite(value) and value % 1:
            problems.append(Problem(path, "must be a whole number"))
            return value
        return in_range(value, path, problems)

    return check


_coordinate = _number(-MAX_COORDINATE, MAX_COORDINATE)


def _one_of(values: tuple[str, ...]) -> Check:
    def check(value: Any, path: str, problems: list[Problem]) -> Any:
        if not isinstance(value, str) or value not in values:
            problems.append(Problem(path, f"must be one of: {', '.join(values)}"))
        return value

    return check


def _or_none(inner: Check) -> Check:
    def check(value: Any, path: str, problems: list[Problem]) -> Any:
        return None if value is None else inner(value, path, problems)

    return check


def _point(value: Any, path: str, problems: list[Problem]) -> Any:
    if not isinstance(value, list) or len(value) != 2:
        problems.append(Problem(path, "must be a point like [1.5, 2]"))
        return value
    return [_coordinate(c, f"{path}[{i}]", problems) for i, c in enumerate(value)]


def _list(inner: Check, maximum: int, minimum: int = 0) -> Check:
    def check(value: Any, path: str, problems: list[Problem]) -> Any:
        if not isinstance(value, list):
            problems.append(Problem(path, "must be a list"))
            return value
        if len(value) < minimum:
            problems.append(Problem(path, f"needs at least {minimum} entries"))
        if len(value) > maximum:
            problems.append(Problem(path, f"must not have more than {maximum} entries"))
            return value
        return [inner(v, f"{path}[{i}]", problems) for i, v in enumerate(value)]

    return check


def _object(fields: dict[str, Field]) -> Check:
    """Check an object. Unknown fields are left out."""

    def check(value: Any, path: str, problems: list[Problem]) -> Any:
        if not isinstance(value, dict):
            problems.append(Problem(path or "plan", "must be an object"))
            return value
        result: Json = {}
        for name, field in fields.items():
            at = f"{path}.{name}" if path else name
            if name in value:
                result[name] = field.check(value[name], at, problems)
            elif field.required:
                problems.append(Problem(at, "is missing"))
            elif field.has_fallback:
                result[name] = deepcopy(field.fallback)
        return result

    return check


def _json(value: Any, path: str, problems: list[Problem]) -> Any:
    if not isinstance(value, dict):
        problems.append(Problem(path, "must be an object"))
    elif len(json.dumps(value)) > 5000:
        problems.append(Problem(path, "is too long"))
    return value


_action = _object(
    {
        "action": _required(_one_of(ACTIONS)),
        "navigation_path": Field(_text),
        "perform_action": Field(_entity_id),
        "data": Field(_json),
        "target": Field(_json),
    }
)

EMPTY_BACKGROUND: Final[Json] = {
    "image_id": None,
    "scale": 0.01,
    "x": 0,
    "y": 0,
    "rotation": 0,
    "opacity": 0.5,
}

_background = _object(
    {
        "image_id": _optional(_or_none(_id), None),
        "scale": _optional(_number(0.000001, 1000), 0.01),
        "x": _optional(_coordinate, 0),
        "y": _optional(_coordinate, 0),
        "rotation": _optional(_number(-360, 360), 0),
        "opacity": _optional(_number(0, 1), 0.5),
    }
)


def _yes_or_no(value: Any, path: str, problems: list[Problem]) -> Any:
    if not isinstance(value, bool):
        problems.append(Problem(path, "must be true or false"))
    return value


def _some(names: tuple[str, ...], check: Check) -> Check:
    """Check each name in the same way. What is missing stays missing."""
    return _object({name: Field(check) for name in names})


# Users of Home Assistant.
_users = _list(_id, MAX_USERS)
# Who sees it. None is everybody. See rights.py.
_seen_by = _optional(_or_none(_users), None)

# How far a texture is turned, in degrees.
_turn = _number(-360, 360)

_heat_range = _object(
    {"from": _required(_number(-1e6, 1e6)), "to": _required(_number(-1e6, 1e6))}
)

_room = _object(
    {
        "id": _required(_id),
        "name": _optional(_text, ""),
        "name_at": _optional(_or_none(_point), None),
        "area_id": _optional(_or_none(_text), None),
        "points": _required(_list(_point, MAX_POINTS, 3)),
        "floor_material": _optional(_one_of(FLOOR_MATERIALS), "wood"),
        "floor_color": _optional(_or_none(_color), None),
        "floor_turn": _optional(_turn, 0),
        "wall_material": _optional(_one_of(WALL_MATERIALS), "paint"),
        "wall_color": _optional(_or_none(_color), None),
        "wall_turn": _optional(_turn, 0),
        "sensors": _optional(_some(ROOM_SENSORS, _list(_entity_id, MAX_SENSORS)), {}),
        "seen_by": _seen_by,
    }
)

_wall = _object(
    {
        "id": _required(_id),
        "a": _required(_point),
        "b": _required(_point),
        "thickness": _optional(_number(0.01, 5), 0.12),
        "height": _optional(_or_none(_number(0.01, 100)), None),
        "color": _optional(_or_none(_color), None),
        "material": _optional(_or_none(_one_of(WALL_MATERIALS)), None),
        "turn": _optional(_turn, 0),
    }
)

_wing = _object(
    {
        "kind": _required(_one_of(("left", "right", "tilt", "fixed"))),
        "share": _optional(_number(0.05, 20), 1),
        "contact_entity": _optional(_or_none(_entity_id), None),
    }
)

_opening = _object(
    {
        "id": _required(_id),
        "wall_id": _required(_id),
        "offset": _required(_number(0, 2 * MAX_COORDINATE)),
        "type": _required(_one_of(OPENING_TYPES)),
        "width": _optional(_number(0.05, 100), 0.9),
        "height": _optional(_number(0.05, 100), 2.05),
        "sill": _optional(_number(0, 100), 0),
        "hinge": _optional(_one_of(("left", "right")), "left"),
        "swing": _optional(_one_of(("in", "out")), "in"),
        "wings": _optional(_list(_wing, 6), []),
        "contact_entity": _optional(_or_none(_entity_id), None),
        "cover_entity": _optional(_or_none(_entity_id), None),
        "lock_entity": _optional(_or_none(_entity_id), None),
        "seen_by": _seen_by,
    }
)

_ground = _object(
    {
        "id": _required(_id),
        "name": _optional(_text, ""),
        "name_at": _optional(_or_none(_point), None),
        "area_id": _optional(_or_none(_text), None),
        "points": _required(_list(_point, MAX_POINTS, 3)),
        "material": _optional(_one_of(FLOOR_MATERIALS), "grass"),
        "color": _optional(_or_none(_color), None),
        "turn": _optional(_turn, 0),
        "height": _optional(_number(0, 10), 0),
        "seen_by": _seen_by,
    }
)

_hole = _object(
    {
        "id": _required(_id),
        "points": _required(_list(_point, MAX_POINTS, 3)),
    }
)

# How strong its light is on the plan, in percent of the usual one.
_light = _optional(_or_none(_number(5, 400)), None)

# More values in the button of a device or a piece of furniture.
_values = _optional(
    _list(
        _object(
            {
                "entity": _required(_entity_id),
                "name": _optional(_or_none(_text), None),
                "period": _optional(_or_none(_one_of(COUNT_PERIODS)), None),
            }
        ),
        MAX_VALUES,
    ),
    [],
)
_show_period = _optional(_yes_or_no, True)


def _lines(value: Any, path: str, problems: list[Problem]) -> Any:
    """Check own words in a button."""
    if isinstance(value, str) and value.count("\n") >= MAX_LINES:
        problems.append(Problem(path, f"must not have more than {MAX_LINES} lines"))
    return _text(value, path, problems)


_icon = _pattern(
    r"[a-z][a-z0-9-]{0,40}:[a-z0-9_-]{1,80}",
    "must be the name of an icon like mdi:water-boiler",
)


# What somebody has chosen about a button, next to its colours.
def _shown(value: Any, path: str, problems: list[Problem]) -> Any:
    """Check what a line of a button says: the state of the device, or a value."""
    return value if value == "state" else _entity_id(value, path, problems)


_row = _object(
    {
        "icon": _optional(_or_none(_icon), None),
        "text": _optional(_text, ""),
        "shows": _optional(_list(_shown, MAX_VALUES + 1), []),
        "size": _optional(_number(50, 300), 100),
    }
)

_style = _optional(
    _or_none(
        _object(
            {
                "text": _optional(_or_none(_lines), None),
                "rows": _optional(_or_none(_list(_row, MAX_ROWS)), None),
                "show_icon": _optional(_yes_or_no, True),
                "stacked": _optional(_yes_or_no, False),
                "size": _optional(_number(50, 300), 100),
                "icon": _optional(_or_none(_icon), None),
                "fill_on": _optional(_or_none(_color), None),
                "fill_off": _optional(_or_none(_color), None),
                "turn": _optional(_number(-360, 360), 180),
                "opacity": _optional(_number(0, 100), 100),
            }
        )
    ),
    None,
)

_stairs = _object(
    {
        "steps": _optional(_or_none(_whole(6, 40)), None),
        "railing": _optional(_one_of(RAILINGS), "none"),
        "closed": _optional(_yes_or_no, False),
        "turn": _optional(_one_of(STAIR_TURNS), "right"),
    }
)

_unit = _object(
    {
        "kind": _required(_one_of(KITCHEN_UNITS)),
        "w": _optional(_number(0.1, 5), 0.6),
        "above": _optional(_one_of(KITCHEN_ABOVE), "none"),
    }
)

# How much of the size of a piece, from its left, its back or its bottom.
_part = _number(0, 1)


def _part_point(value: Any, path: str, problems: list[Problem]) -> Any:
    point = _point(value, path, problems)
    if isinstance(value, list) and len(value) == 2:
        for i, part in enumerate(value):
            if isinstance(part, int | float):
                _part(part, f"{path}[{i}]", problems)
    return point


_model_layer = _object(
    {
        "z0": _required(_part),
        "z1": _required(_part),
        "points": _required(_list(_part_point, MAX_LAYER_POINTS, 3)),
    }
)

_model = _object(
    {
        "id": _required(_id),
        "name": _optional(_text, ""),
        "color": _required(_color),
        "layers": _required(_list(_model_layer, MAX_LAYERS, 1)),
    }
)

_screen_rule = _object(
    {
        "entity": _required(_entity_id),
        "state": _optional(_text, "on"),
        "shows": _required(_screen_source),
    }
)

_screen = _object(
    {
        "shows": _optional(_or_none(_screen_source), None),
        "rules": _optional(_list(_screen_rule, MAX_SCREEN_RULES), []),
    }
)

_look = _object(
    {
        "entity": _optional(_or_none(_entity_id), None),
        "test": _optional(_one_of(LOOK_TESTS), "is"),
        "value": _optional(_text, ""),
        "color": _optional(_or_none(_color), None),
        "outline": _optional(_one_of(LOOK_OUTLINES), "same"),
        "outline_color": _optional(_color, "#e53935"),
    }
)
_looks = _optional(_list(_look, MAX_LOOKS), [])

_chore = _object(
    {
        "entity": _required(_entity_id),
        "name": _optional(_or_none(_text), None),
        "color": _optional(_or_none(_color), None),
        "limit": _optional(_or_none(_number(0, 100)), None),
    }
)

_travel = _object(
    {
        "place": _optional(_or_none(_entity_id), None),
        "battery": _optional(_or_none(_entity_id), None),
        "charging": _optional(_or_none(_entity_id), None),
    }
)

_furniture = _object(
    {
        "id": _required(_id),
        "type": _required(_id),
        "x": _required(_coordinate),
        "y": _required(_coordinate),
        "w": _required(_number(0.01, 100)),
        "d": _required(_number(0.01, 100)),
        "h": _required(_number(0.001, 100)),
        "z": _optional(_number(0, 100), 0),
        "rotation": _optional(_number(-360, 360), 0),
        "tilt": _optional(_number(0, 85), 0),
        "color": _optional(_or_none(_color), None),
        "wood_color": _optional(_or_none(_color), None),
        "part_colors": _optional(_some(PART_ROLES, _color), {}),
        "doors": _optional(_or_none(_whole(0, MAX_FRONT)), None),
        "drawers": _optional(_or_none(_whole(0, MAX_FRONT)), None),
        "drawers_at": _optional(_or_none(_one_of(DRAWER_PLACES)), None),
        "stairs": _optional(_or_none(_stairs), None),
        "units": _optional(_or_none(_list(_unit, MAX_UNITS, 1)), None),
        "model": _optional(_or_none(_model), None),
        "screen": _optional(_or_none(_screen), None),
        "chores": _optional(_list(_chore, MAX_CHORES), []),
        "travel": _optional(_or_none(_travel), None),
        "out": _optional(_number(0, 100), 100),
        "entity": _optional(_or_none(_entity_id), None),
        "door_entities": _optional(_list(_or_none(_entity_id), MAX_DOORS), []),
        "light": _light,
        "tap_action": _optional(_or_none(_action), None),
        "show_state": _optional(_yes_or_no, False),
        "values": _values,
        "show_period": _show_period,
        "style": _style,
        "plate_colors": _optional(_some(BUTTON_COLORS, _color), {}),
        "mark": _optional(_or_none(_one_of(PIECE_MARKS)), None),
        "mark_color": _optional(_or_none(_color), None),
        "mark_size": _optional(_or_none(_number(*MARK_SIZES)), None),
        "looks": _looks,
        "group": _optional(_or_none(_id), None),
        "locked": _optional(_yes_or_no, False),
        "seen_by": _seen_by,
    }
)

_threshold = _object(
    {
        "from": _required(_number(-1e9, 1e9)),
        "color": _required(_color),
    }
)

_camera = _object(
    {
        "direction": _optional(_number(-360, 360), 0),
        "angle": _optional(_number(1, 360), 90),
        "range": _optional(_number(0.1, 100), 6),
        "motion_entity": _optional(_or_none(_entity_id), None),
    }
)

_device = _object(
    {
        "id": _required(_id),
        "entity_id": _required(_entity_id),
        "x": _required(_coordinate),
        "y": _required(_coordinate),
        "z": _optional(_number(-100, 100), 1),
        "display": _optional(_one_of(DEVICE_DISPLAYS), "auto"),
        "label": _optional(_or_none(_text), None),
        "tap_action": _optional(_or_none(_action), None),
        "hold_action": _optional(_or_none(_action), None),
        "thresholds": _optional(_or_none(_list(_threshold, MAX_THRESHOLDS)), None),
        "color_on": _optional(_or_none(_color), None),
        "color_off": _optional(_or_none(_color), None),
        "outline_on": _optional(_or_none(_color), None),
        "outline_off": _optional(_or_none(_color), None),
        "period": _optional(_or_none(_one_of(COUNT_PERIODS)), None),
        "show_period": _show_period,
        "values": _values,
        "light": _light,
        "style": _style,
        "camera": _optional(_or_none(_camera), None),
        "looks": _looks,
        "group": _optional(_or_none(_id), None),
        "locked": _optional(_yes_or_no, False),
        "seen_by": _seen_by,
    }
)

_wiring_point = _object(
    {
        "id": _required(_id),
        "kind": _required(_one_of(WIRING_KINDS)),
        "x": _required(_coordinate),
        "y": _required(_coordinate),
        "z": _optional(_number(-100, 100), 0.3),
        "count": _optional(_whole(1, MAX_POINTS_TOGETHER), 1),
        "label": _optional(_or_none(_text), None),
        "circuit_id": _optional(_or_none(_id), None),
        "controls": _optional(_list(_wiring_ref, MAX_MEMBERS), []),
    }
)

_circuit = _object(
    {
        "id": _required(_id),
        "number": _optional(_text, ""),
        "name": _optional(_text, ""),
        "color": _optional(_or_none(_color), None),
        "amps": _optional(_or_none(_number(0.1, 1000)), None),
        "rcd": _optional(_text, ""),
        "entity": _optional(_or_none(_entity_id), None),
        "entities": _optional(_list(_entity_id, MAX_MEMBERS), []),
    }
)

_weather = _pattern(
    r"auto|off|weather\.[a-z0-9_]+", "must be auto, off or a weather entity"
)

_roof = _object(
    {
        "style": _optional(_one_of(ROOF_STYLES), "gable"),
        "pitch": _optional(_number(1, 70), 35),
        "overhang": _optional(_number(0, 3), 0.4),
        "turn": _optional(_turn, 0),
        "eaves": _optional(_or_none(_number(0, 100)), None),
        "color": _optional(_or_none(_color), None),
        "solar": _optional(_list(_one_of(ROOF_SIDES), len(ROOF_SIDES)), []),
    }
)

_floor = _object(
    {
        "id": _required(_id),
        "name": _optional(_text, ""),
        "ha_floor_id": _optional(_or_none(_text), None),
        "elevation": _optional(_number(-1000, 1000), 0),
        "height": _optional(_number(0.1, 100), 2.5),
        "background": _optional(_background, EMPTY_BACKGROUND),
        "outside_color": _optional(_or_none(_color), None),
        "outside_material": _optional(_one_of(WALL_MATERIALS), "paint"),
        "outside_turn": _optional(_turn, 0),
        "roof": _optional(_or_none(_roof), None),
        "rooms": _optional(_list(_room, MAX_ROOMS), []),
        "walls": _optional(_list(_wall, MAX_WALLS), []),
        "openings": _optional(_list(_opening, MAX_ITEMS), []),
        "grounds": _optional(_list(_ground, MAX_ROOMS), []),
        "holes": _optional(_list(_hole, MAX_ROOMS), []),
        "furniture": _optional(_list(_furniture, MAX_ITEMS), []),
        "devices": _optional(_list(_device, MAX_ITEMS), []),
        "wiring": _optional(_list(_wiring_point, MAX_ITEMS), []),
        "seen_by": _seen_by,
    }
)

_person = _object(
    {
        "entity": _required(_entity_id),
        "room_entity": _optional(_or_none(_entity_id), None),
        "color": _optional(_or_none(_color), None),
        "icon": _optional(_or_none(_one_of(PERSON_ICONS)), None),
        "hidden": _optional(_yes_or_no, False),
    }
)

_preset = _object(
    {
        "id": _required(_id),
        "name": _optional(_text, ""),
        "icon": _optional(_one_of(PRESET_ICONS), "star"),
        "theme": _optional(_or_none(_one_of(THEMES)), None),
        "daytime": _optional(_or_none(_one_of(DAYTIMES)), None),
        "view": _optional(_or_none(_one_of(PRESET_VIEWS)), None),
        "layer": _optional(_or_none(_one_of(PRESET_LAYERS)), None),
        "devices": _optional(_yes_or_no, True),
        "names": _optional(_yes_or_no, True),
        "run": _optional(_or_none(_startable), None),
        "when": _optional(_or_none(_one_of(PRESET_MOMENTS)), None),
        "when_entity": _optional(_or_none(_entity_id), None),
        "when_state": _optional(_text, "on"),
        "from": _optional(_time, "22:00"),
        "to": _optional(_time, "06:00"),
    }
)

_rights = _object(
    {
        "open": _optional(_or_none(_users), None),
        "edit": _optional(_users, []),
        "buttons": _optional(_some(RIGHTS_BUTTONS, _users), {}),
    }
)

_plan = _object(
    {
        "schema": _required(_number(1, SCHEMA_VERSION)),
        "name": _optional(_text, "Home"),
        "north": _optional(_number(-360, 360), 0),
        "theme": _optional(_one_of(THEMES), "home"),
        "theme_night": _optional(_or_none(_one_of(THEMES)), None),
        "daytime": _optional(_one_of(DAYTIMES), "auto"),
        "weather": _optional(_weather, "auto"),
        "sunlight": _optional(_yes_or_no, True),
        "lengths": _optional(_one_of(LENGTH_SYSTEMS), "auto"),
        "accent": _optional(_or_none(_color), None),
        "alarm_entity": _optional(_or_none(_entity_id), None),
        "main_box": _optional(_or_none(_id), None),
        "warn_open": _optional(_one_of(OPEN_WARNINGS), "useful"),
        "piece_mark": _optional(_one_of(PIECE_MARKS), "none"),
        "piece_mark_color": _optional(_or_none(_color), None),
        "piece_mark_size": _optional(_number(*MARK_SIZES), 2.5),
        "heat": _optional(_some(HEAT_SCALES, _heat_range), {}),
        "people": _optional(_list(_person, MAX_PEOPLE), []),
        "circuits": _optional(_list(_circuit, MAX_CIRCUITS), []),
        "presets": _optional(_list(_preset, MAX_PRESETS), []),
        "rights": _optional(_rights, {"open": None, "edit": [], "buttons": {}}),
        "floors": _required(_list(_floor, MAX_FLOORS, 1)),
    }
)

# Before version 6, the height of these pieces was the one of their upper edge, and
# there was no `z`. Their own height is `a + b * width + c * height`. Keep in step with
# HUNG in frontend/src/core/schema.ts.
_HUNG: Final[dict[str, tuple[float, float, float]]] = {
    "air_conditioner": (0.3, 0, 0),
    "bath_mirror": (0.7, 0, 0),
    "coat_rack": (0, 0, 0.58),
    "fuse_box": (0.65, 0, 0),
    "hood": (0.6, 0, 0),
    "inverter": (0.6, 0, 0),
    "microwave": (0.3, 0, 0),
    "picture": (0, 0.7, 0),
    "projector_screen": (0, 0.6, 0),
    "radiator": (-0.12, 0, 1),
    "towel_radiator": (-0.15, 0, 1),
    "wall_cabinet": (0.7, 0, 0),
    "wall_shelf": (0.25, 0, 0),
    "wall_tv": (0, 0.57, 0),
    "wallbox": (0, 0, 0.6),
    "whiteboard": (0, 0, 0.58),
}


def _hang(piece: Json) -> Json:
    """Keep a piece where it was. What is wrong stays wrong, for the check to find."""
    kind, width, top = piece.get("type"), piece.get("w"), piece.get("h")
    own = _HUNG.get(kind) if isinstance(kind, str) else None
    if own is None or not all(
        isinstance(v, int | float) and not isinstance(v, bool) for v in (width, top)
    ):
        return piece
    height = round(max(0.01, own[0] + own[1] * width + own[2] * top), 3)
    return {**piece, "h": height, "z": round(max(0, top - height), 3)}


def _line_around(device: Json) -> Json:
    """Keep the colours of a button with a value: they were only a line around it."""
    if device.get("display") != "label":
        return device
    rest = {k: v for k, v in device.items() if k not in ("color_on", "color_off")}
    return {
        **rest,
        "outline_on": device.get("color_on"),
        "outline_off": device.get("color_off"),
    }


def _change_all(plan: Json, name: str, change: Callable[[Json], Json]) -> Json:
    def each(value: Any, change_one: Callable[[Json], Json]) -> Any:
        if not isinstance(value, list):
            return value
        return [change_one(v) if isinstance(v, dict) else v for v in value]

    def floor(old: Json) -> Json:
        if name not in old:
            return old
        return {**old, name: each(old[name], change)}

    return {**plan, "floors": each(plan.get("floors"), floor)}


# Steps from one version of the format to the next: MIGRATIONS[1] makes version 2.
# Keep in step with MIGRATIONS in frontend/src/core/schema.ts.
MIGRATIONS: Final[dict[int, Callable[[Json], Json]]] = {
    # 2 has `thresholds` for devices. Nothing to change: a missing field means that a
    # sensor has the usual ones. It is a new version so that an old page can not save
    # the plan and lose them.
    1: lambda plan: plan,
    # 3 has more floors, finishes for walls, a second colour for furniture, areas around
    # the house, and themes. A plan without them looks as before.
    2: lambda plan: plan,
    # 4 knows where cameras look.
    3: lambda plan: plan,
    # 5 has an alarm.
    4: lambda plan: plan,
    # 6 knows where people have put the names of rooms, and how high furniture hangs.
    5: lambda plan: _change_all(plan, "furniture", _hang),
    # 7 has colours for devices that are on and off, and holes in floors.
    6: lambda plan: plan,
    # 8 knows three more themes.
    7: lambda plan: plan,
    # 9 knows which sensors belong to a room, and the scales of heat maps.
    8: lambda plan: plan,
    # 10 knows how people are shown, and which sensors notice them.
    9: lambda plan: plan,
    # 11 knows the electrical installation: breakers, and what hangs on them.
    10: lambda plan: plan,
    # 12 has turned textures, the number of doors and drawers, and colours for parts of
    # furniture.
    11: lambda plan: plan,
    # 13 knows outlines of buttons, periods of counters, and the main fuse box.
    12: lambda plan: _change_all(plan, "devices", _line_around),
    # 14 knows when to warn about open windows, where motion sensors look, and what is
    # planned.
    13: lambda plan: plan,
    # 15 has presets.
    14: lambda plan: plan,
    # 16 knows how strong the light of a lamp is on the plan.
    15: lambda plan: plan,
    # 17 knows more values in one button, and what furniture tells about its device.
    16: lambda plan: plan,
    # 18 knows the text, the icon, the size and the background of buttons.
    17: lambda plan: plan,
    # 19 knows who sees what, and who may edit the plan.
    18: lambda plan: plan,
    # 20 knows every line of a button.
    19: lambda plan: plan,
    # 21 has one more button that can be for some people only.
    20: lambda plan: plan,
    # 22 knows roofs, the weather, and sunlight in 2D.
    21: lambda plan: plan,
    # 23 knows how stairs are built, kitchens from parts, and feet and inches.
    22: lambda plan: plan,
    # 24 has own 3D models, and awnings that are not all the way out.
    23: lambda plan: plan,
    # 25 knows what screens show.
    24: lambda plan: plan,
    # 26 has solar modules on roofs.
    25: lambda plan: plan,
    # 27 knows what furniture tells about the work at home.
    26: lambda plan: plan,
    # 28 knows where robots and vehicles are.
    27: lambda plan: plan,
    # 29 has acoustic panels for walls.
    28: lambda plan: plan,
    # 30 knows windows and doors with several wings.
    29: lambda plan: plan,
    # 31 has windows in roofs.
    30: lambda plan: plan,
    # 32 marks furniture that is a button.
    31: lambda plan: plan,
    # 33 has groups of furniture and devices.
    32: lambda plan: plan,
    # 34 has locked furniture and devices.
    33: lambda plan: plan,
    # 35 has conditions for the look of things, and how wide the line around it is.
    34: lambda plan: plan,
}


def migrate(
    data: Json,
    migrations: dict[int, Callable[[Json], Json]] | None = None,
    target: int = SCHEMA_VERSION,
) -> Json:
    """Bring a plan from an older version of the format to the current one."""
    steps = MIGRATIONS if migrations is None else migrations
    while data["schema"] < target:
        version = data["schema"]
        data = {**steps[version](data), "schema": version + 1}
    return data


def parse_plan(data: Any) -> Json:
    """Check a plan and return it complete, in the current version of the format."""
    if not isinstance(data, dict):
        raise PlanInvalidError([Problem("plan", "must be an object")])
    version = data.get("schema")
    if isinstance(version, bool) or not isinstance(version, int) or version < 1:
        raise PlanInvalidError(
            [Problem("schema", "must be the version of the plan format, for example 1")]
        )
    if version > SCHEMA_VERSION:
        raise PlanInvalidError(
            [
                Problem(
                    "schema",
                    f"is {version}, but this Exo Floor Planner only knows up to"
                    f" {SCHEMA_VERSION}. Update Exo Floor Planner first",
                )
            ]
        )

    problems: list[Problem] = []
    plan: Json = _plan(migrate(data), "", problems)
    if not problems:
        _check_references(plan, problems)
    if problems:
        raise PlanInvalidError(problems)
    return plan


def _check_references(plan: Json, problems: list[Problem]) -> None:
    """Check what belongs together: ids, scales, and openings with their wall."""

    def unique(items: list[Json], path: str, taken: list[Json] | None = None) -> None:
        seen: set[str] = {item["id"] for item in taken or []}
        for i, item in enumerate(items):
            if item["id"] in seen:
                problems.append(
                    Problem(f"{path}[{i}].id", f'"{item["id"]}" is used twice')
                )
            seen.add(item["id"])

    unique(plan["floors"], "floors")
    for kind, scale in plan["heat"].items():
        if scale["to"] <= scale["from"]:
            problems.append(Problem(f"heat.{kind}.to", 'must be more than "from"'))
    shown: set[str] = set()
    for i, person in enumerate(plan["people"]):
        if person["entity"] in shown:
            problems.append(Problem(f"people[{i}].entity", "is there twice"))
        shown.add(person["entity"])
    unique(plan["presets"], "presets")
    unique(plan["circuits"], "circuits")
    _check_circuits(plan, problems)
    wired: list[Json] = []
    for i, floor in enumerate(plan["floors"]):
        at = f"floors[{i}]"
        unique(floor["rooms"], f"{at}.rooms")
        # Rooms and areas outside are looked up together.
        unique(floor["grounds"], f"{at}.grounds", floor["rooms"])
        unique(floor["holes"], f"{at}.holes")
        for name in ("walls", "openings", "furniture", "devices"):
            unique(floor[name], f"{at}.{name}")
        # A switch can control a lamp on another floor.
        unique(floor["wiring"], f"{at}.wiring", wired)
        wired.extend(floor["wiring"])
        lengths = {
            wall["id"]: math.dist(wall["a"], wall["b"]) for wall in floor["walls"]
        }
        for j, opening in enumerate(floor["openings"]):
            length = lengths.get(opening["wall_id"])
            if length is None:
                problems.append(
                    Problem(
                        f"{at}.openings[{j}].wall_id",
                        f'there is no wall "{opening["wall_id"]}" on this floor',
                    )
                )
            elif opening["offset"] > length + 0.01:
                problems.append(
                    Problem(
                        f"{at}.openings[{j}].offset", "lies past the end of the wall"
                    )
                )


def _check_circuits(plan: Json, problems: list[Problem]) -> None:
    """Check that a device has one breaker, and that the breaker of a point exists."""
    fed: set[str] = set()
    for i, circuit in enumerate(plan["circuits"]):
        for j, entity in enumerate(circuit["entities"]):
            if entity in fed:
                path = f"circuits[{i}].entities[{j}]"
                problems.append(Problem(path, "is there twice"))
            fed.add(entity)
    breakers = {circuit["id"] for circuit in plan["circuits"]}
    for i, floor in enumerate(plan["floors"]):
        for j, point in enumerate(floor["wiring"]):
            breaker = point["circuit_id"]
            if breaker is not None and breaker not in breakers:
                path = f"floors[{i}].wiring[{j}].circuit_id"
                problems.append(Problem(path, f'there is no breaker "{breaker}"'))


def image_ids(plan: Any) -> set[str]:
    """Return the files that a plan uses: pictures and own 3D models.

    Also works for broken plans.
    """

    def entries(value: Any, name: str) -> list[Any]:
        found = value.get(name) if isinstance(value, dict) else None
        return found if isinstance(found, list) else []

    def text(value: Any, name: str, key: str) -> Any:
        inner = value.get(name) if isinstance(value, dict) else None
        return inner.get(key) if isinstance(inner, dict) else None

    found: set[str] = set()
    for floor in entries(plan, "floors"):
        ids = [text(floor, "background", "image_id")]
        for piece in entries(floor, "furniture"):
            screen = piece.get("screen") if isinstance(piece, dict) else None
            rules = [
                text({"rule": r}, "rule", "shows") for r in entries(screen, "rules")
            ]
            shown = [text(piece, "screen", "shows"), *rules]
            ids += [text(piece, "model", "id")]
            ids += [i for i in shown if isinstance(i, str) and "." not in i]
        found.update(image_id for image_id in ids if isinstance(image_id, str))
    return found
