# The plan format

A plan is one JSON object. You get it with **Export** in the editor. Units are **metres** and **degrees**.
`x` goes right, `y` goes **down** the plan, `z` is the height above the floor.

Only the fields marked **required** must be there. Missing fields get the value in the last column.
Unknown fields are left out. A complete example: [`tests/fixtures/plans/valid/demo-house.json`](../tests/fixtures/plans/valid/demo-house.json).

The smallest plan is:

```json
{ "schema": 2, "floors": [{ "id": "ground" }] }
```

## Plan

| Field    | Meaning                                                  | If missing   |
| -------- | -------------------------------------------------------- | ------------ |
| `schema` | Version of this format. Now `2`.                         | **required** |
| `name`   | Name of the home                                         | `"Home"`     |
| `north`  | Direction of north, clockwise from the top of the plan   | `0`          |
| `floors` | List of floors, from the bottom to the top, at least one | **required** |

## Floor

| Field                                                | Meaning                                                                                     | If missing   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------ |
| `id`                                                 | Short id: letters, digits, `_`, `-`. Unique in its list. The same for all other `id` fields | **required** |
| `name`                                               | Shown in the floor switcher                                                                 | `""`         |
| `ha_floor_id`                                        | Floor in Home Assistant                                                                     | `null`       |
| `elevation`                                          | Height of this floor above the ground                                                       | `0`          |
| `height`                                             | Height of the rooms                                                                         | `2.5`        |
| `background`                                         | Picture to trace, see below                                                                 | none         |
| `rooms`, `walls`, `openings`, `furniture`, `devices` | Lists, see below                                                                            | `[]`         |

`background`: `image_id`, `scale` (metres per picture pixel), `x` and `y` (top left corner of the
picture), `rotation` (around that corner) and `opacity` (0 to 1).

## Rooms and walls

A room is a list of corners. The corners lie on the **centre lines of the walls**. Do not repeat the
first corner at the end.

| Room             | Meaning                                                                     | If missing   |
| ---------------- | --------------------------------------------------------------------------- | ------------ |
| `id`             |                                                                             | **required** |
| `name`           |                                                                             | `""`         |
| `area_id`        | Area in Home Assistant                                                      | `null`       |
| `points`         | Corners `[x, y]`, at least 3                                                | **required** |
| `floor_material` | `wood`, `dark_wood`, `tile`, `stone`, `carpet`, `concrete`, `grass`, `none` | `"wood"`     |
| `wall_color`     | Colour like `#a1b2c3`                                                       | `null`       |

| Wall        | Meaning                           | If missing   |
| ----------- | --------------------------------- | ------------ |
| `id`        |                                   | **required** |
| `a`, `b`    | Both ends `[x, y]`                | **required** |
| `thickness` |                                   | `0.12`       |
| `height`    | `null` means as high as the floor | `null`       |

**Rooms that touch share their corners and walls.** If two rooms meet at `[5, 0]`, both have exactly this
corner, and one wall runs between two shared corners. Where a wall touches another one in the middle, the
other wall is split there. The editor takes care of all this.

## Openings: doors, windows and holes

| Field             | Meaning                                                                 | If missing    |
| ----------------- | ----------------------------------------------------------------------- | ------------- |
| `id`, `wall_id`   |                                                                         | **required**  |
| `offset`          | Distance from the wall's end `a` to the **middle** of the opening       | **required**  |
| `type`            | `door`, `window`, `sliding_door`, `garage_door`, `opening`              | **required**  |
| `width`, `height` |                                                                         | `0.9`, `2.05` |
| `sill`            | Height of the lower edge above the floor                                | `0`           |
| `hinge`           | `left` is the side of the wall's end `a`                                | `"left"`      |
| `swing`           | Look from `a` to `b`: `in` opens to the right, `out` to the left        | `"in"`        |
| `contact_entity`  | Sensor that knows whether it is open                                    | `null`        |
| `cover_entity`    | For a garage door or sliding door: the door itself. For others: a blind | `null`        |
| `lock_entity`     |                                                                         | `null`        |

## Furniture

`id`, `type`, `x`, `y` (the middle), `w` (width), `d` (depth) and `h` (height) are **required**.
`rotation` is clockwise. With `rotation: 0` the back of a sofa is at the top of the plan and its front looks
down. `color` changes the main colour. `entity` links the piece to a device, for example a TV.

Types: `sofa`, `corner_sofa`, `armchair`, `coffee_table`, `tv`, `bookshelf`, `sideboard`, `rug`, `dining_table`,
`round_table`, `chair`, `desk`, `office_chair`, `double_bed`, `single_bed`, `wardrobe`, `nightstand`,
`kitchen_counter`, `kitchen_sink`, `stove`, `fridge`, `washing_machine`, `toilet`, `washbasin`, `bathtub`,
`shower`, `stairs`, `plant`, `car`. An unknown type is shown as a box.

## Devices

| Field                       | Meaning                                                                                                                                                                                            | If missing   |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `id`, `entity_id`, `x`, `y` |                                                                                                                                                                                                    | **required** |
| `z`                         | Height above the floor                                                                                                                                                                             | `1`          |
| `display`                   | `auto`, `icon`, `label` (show the value) or `hidden` (only the light, no marker)                                                                                                                   | `"auto"`     |
| `label`                     | Own text instead of the name                                                                                                                                                                       | `null`       |
| `tap_action`, `hold_action` | `null` for the default, or for example `{ "action": "more-info" }`                                                                                                                                 | `null`       |
| `thresholds`                | Colours for the value of a sensor: `[{ "from": 0, "color": "#1e88e5" }, { "from": 20, "color": "#43a047" }]`, from the lowest to the highest, at most 10. `null` for the usual ones, `[]` for none | `null`       |

Actions: `toggle`, `more-info`, `none`, `navigate` (with `navigation_path`) and `perform-action` (with
`perform_action`, `target` and `data`).

## Versions

| Version | What is new                                                                          |
| ------- | ------------------------------------------------------------------------------------ |
| `1`     | The first one                                                                        |
| `2`     | `thresholds` for devices. Plans of version 1 are read as before and become version 2 |
