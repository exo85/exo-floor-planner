# The plan format

A plan is one JSON object. You get it with **Export** in the editor. Units are **metres** and **degrees**.
`x` goes right, `y` goes **down** the plan, `z` is the height above the floor.

Only the fields marked **required** must be there. Missing fields get the value in the last column.
Unknown fields are left out. A complete example: [`tests/fixtures/plans/valid/demo-house.json`](../tests/fixtures/plans/valid/demo-house.json).

The smallest plan is:

```json
{ "schema": 5, "floors": [{ "id": "ground" }] }
```

## Plan

| Field          | Meaning                                                                                                | If missing   |
| -------------- | ------------------------------------------------------------------------------------------------------ | ------------ |
| `schema`       | Version of this format. Now `7`.                                                                       | **required** |
| `name`         | Name of the home                                                                                       | `"Home"`     |
| `north`        | Direction of north, clockwise from the top of the plan                                                 | `0`          |
| `floors`       | List of floors, from the bottom to the top, at least one                                               | **required** |
| `theme`        | `home`, `neon`, `synthwave`, `blueprint`, `model`, `night`, `cozy`, `pastel`, `paper`, `winter`, `ink` | `"home"`     |
| `theme_night`  | Another theme while the sun is down                                                                    | `null`       |
| `accent`       | Colour of the lines of some themes                                                                     | `null`       |
| `alarm_entity` | The alarm whose shield is on the plan: an `alarm_control_panel`                                        | `null`       |

## Floor

| Field                                                           | Meaning                                                                                     | If missing        |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------- |
| `id`                                                            | Short id: letters, digits, `_`, `-`. Unique in its list. The same for all other `id` fields | **required**      |
| `name`                                                          | Shown in the floor switcher                                                                 | `""`              |
| `ha_floor_id`                                                   | Floor in Home Assistant                                                                     | `null`            |
| `elevation`                                                     | Height of this floor above the ground                                                       | `0`               |
| `height`                                                        | Height of the rooms                                                                         | `2.5`             |
| `background`                                                    | Picture to trace, see below                                                                 | none              |
| `outside_color`, `outside_material`                             | Finish of the walls outside, see "Finishes"                                                 | `null`, `"paint"` |
| `rooms`, `walls`, `openings`, `grounds`, `holes`, `furniture`, `devices` | Lists, see below                                                                            | `[]`              |

`background`: `image_id`, `scale` (metres per picture pixel), `x` and `y` (top left corner of the
picture), `rotation` (around that corner) and `opacity` (0 to 1).

## Rooms and walls

A room is a list of corners. The corners lie on the **centre lines of the walls**. Do not repeat the
first corner at the end.

| Room                            | Meaning                                                 | If missing        |
| ------------------------------- | ------------------------------------------------------- | ----------------- |
| `id`                            |                                                         | **required**      |
| `name`                          |                                                         | `""`              |
| `name_at`                       | Middle of the name `[x, y]`. `null`: where it fits best | `null`            |
| `area_id`                       | Area in Home Assistant                                  | `null`            |
| `points`                        | Corners `[x, y]`, at least 3                            | **required**      |
| `floor_material`, `floor_color` | Finish of the floor                                     | `"wood"`, `null`  |
| `wall_material`, `wall_color`   | Finish of its walls                                     | `"paint"`, `null` |

| Wall                | Meaning                                            | If missing   |
| ------------------- | -------------------------------------------------- | ------------ |
| `id`                |                                                    | **required** |
| `a`, `b`            | Both ends `[x, y]`                                 | **required** |
| `thickness`         |                                                    | `0.12`       |
| `height`            | `null` means as high as the floor                  | `null`       |
| `material`, `color` | Its own finish on both sides. `null`: as its rooms | `null`       |

**Rooms that touch share their corners and walls.** If two rooms meet at `[5, 0]`, both have exactly this
corner, and one wall runs between two shared corners. Where a wall touches another one in the middle, the
other wall is split there. The editor takes care of all this.

### Finishes

Floors, also outside: `wood`, `dark_wood`, `wide_planks`, `herringbone`, `chevron`, `parquet`, `tile`, `large_tile`,
`small_tile`, `hexagon`, `checker`, `marble`, `terrazzo`, `stone`, `slate`, `brick`, `concrete`, `carpet`, `grass`,
`decking`, `paving`, `gravel`, `sand`, `water`, `none`.

Walls: `paint`, `plaster`, `stripes`, `dots`, `panels`, `wainscot`, `wood`, `tile`, `metro`, `brick`, `stone`, `concrete`.

A colour like `#a1b2c3` changes the main colour of a finish. `null` is its usual colour.

## Grounds: areas outside

Lawn, terrace, paths and so on. They have no walls and can lie under the house. Small ones are on top of large ones.

| Field                        | Meaning                                                | If missing           |
| ---------------------------- | ------------------------------------------------------ | -------------------- |
| `id`                         | Also different from the ids of the rooms on this floor | **required**         |
| `name`, `name_at`, `area_id` | As for rooms                                           | `""`, `null`, `null` |
| `points`                     | Corners `[x, y]`, at least 3                           | **required**         |
| `material`, `color`          | Finish, the same as for floors                         | `"grass"`, `null`    |
| `height`                     | Height above the ground                                | `0`                  |

## Holes in the floor

A hole has an `id` and `points`, like a room without walls. It is needed above stairs: one sees the floor below.

## Openings: doors, windows and passages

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

`id`, `type`, `x`, `y` (the middle), `w` (width), `d` (depth) and `h` (height of the piece itself) are **required**.
`z` is how high its lower edge is above the floor, for what hangs on a wall. If it is missing, the piece stands on the floor.
`rotation` is clockwise. With `rotation: 0` the back of a sofa is at the top of the plan and its front looks
down. `color` changes the main colour, and `wood_color` the parts of wood. `entity` links the piece to a device,
for example a TV.

`door_entities` is a list with the sensors of its doors, drawers and lids, from the top down and from left to right:
`["binary_sensor.left_door", null]`. `null` is a door without a sensor. Covers work too.

| Group            | Types                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Living           | `sofa`, `two_seater`, `corner_sofa`, `corner_sofa_left`, `chaise_sofa`, `chaise_sofa_left`, `u_sofa`, `armchair`, `lounge_chair`, `rocking_chair`, `pouf`, `bean_bag`, `coffee_table`, `round_coffee_table`, `glass_table`, `side_table`, `side_table_lamp`, `floor_lamp`, `arc_lamp`, `tv`, `wall_tv`, `projector_screen`, `bookshelf`, `low_bookshelf`, `wall_shelf`, `display_cabinet`, `sideboard`, `fireplace`, `wood_stove`, `rug`, `round_rug`, `runner`, `plant`, `small_plant`, `palm`, `cactus`, `aquarium`, `cat_tree`, `pet_bed` |
| Dining           | `dining_table`, `dining_set_4`, `dining_set_6`, `dining_set_8`, `round_table`, `round_set_4`, `chair`, `armchair_dining`, `high_chair`, `bar_stool`, `bar_table`, `bench`, `corner_bench`, `wine_rack`                                                                                                                                                                                                                                                                                                                                       |
| Work             | `desk`, `desk_two_screens`, `corner_desk`, `standing_desk`, `office_chair`, `filing_cabinet`, `drawer_unit`, `computer`, `printer`, `whiteboard`, `server_rack`, `shelf_binders`                                                                                                                                                                                                                                                                                                                                                             |
| Sleeping         | `double_bed`, `king_bed`, `single_bed`, `bunk_bed`, `day_bed`, `wardrobe`, `sliding_wardrobe`, `open_wardrobe`, `dresser`, `nightstand`, `vanity`, `mirror`, `clothes_rack`, `bed_bench`                                                                                                                                                                                                                                                                                                                                                     |
| Children         | `baby_cot`, `changing_table`, `kids_table`, `play_tent`, `toy_box`, `toy_shelf`, `slide`, `playpen`                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Kitchen          | `kitchen_counter`, `kitchen_corner`, `kitchen_sink`, `stove`, `hob_counter`, `oven_tower`, `kitchen_island`, `island_with_stools`, `wall_cabinet`, `hood`, `tall_cabinet`, `fridge`, `fridge_double`, `freezer`, `dishwasher`, `coffee_counter`, `microwave`, `bin`                                                                                                                                                                                                                                                                          |
| Bath             | `toilet`, `wall_toilet`, `bidet`, `washbasin`, `double_washbasin`, `small_washbasin`, `bathtub`, `freestanding_tub`, `corner_tub`, `shower`, `walk_in_shower`, `bathroom_cabinet`, `bath_mirror`, `towel_radiator`, `bath_mat`, `sauna`                                                                                                                                                                                                                                                                                                      |
| Utility and hall | `washing_machine`, `tumble_dryer`, `washer_dryer`, `laundry_basket`, `drying_rack`, `ironing_board`, `storage_rack`, `workbench`, `tool_cabinet`, `boiler`, `water_heater`, `heat_pump_indoor`, `battery`, `inverter`, `fuse_box`, `radiator`, `air_conditioner`, `fan`, `air_purifier`, `vacuum_dock`, `coat_rack`, `coat_stand`, `shoe_cabinet`, `hall_bench`, `ladder`                                                                                                                                                                    |
| Hobby            | `piano`, `grand_piano`, `guitar`, `drum_kit`, `speaker`, `treadmill`, `exercise_bike`, `rowing_machine`, `weight_bench`, `yoga_mat`, `pool_table`, `table_tennis`, `foosball`, `arcade`, `easel`, `sewing_table`, `christmas_tree`                                                                                                                                                                                                                                                                                                           |
| Garden           | `garden_set`, `garden_lounge`, `sun_lounger`, `parasol`, `garden_bench`, `swing_seat`, `bbq`, `fire_pit`, `pool`, `round_pool`, `hot_tub`, `tree`, `conifer`, `bush`, `hedge`, `flower_bed`, `raised_bed`, `planter`, `shed`, `greenhouse`, `swing_set`, `trampoline`, `sandpit`, `dog_house`, `waste_bins`, `mailbox`, `garden_lamp`, `heat_pump`, `fence`, `garden_gate`, `driveway_gate`, `sliding_gate`, `solar_panels`                                                                                                                  |
| Vehicles         | `car`, `suv`, `van`, `motorcycle`, `bicycle`, `cargo_bike`, `e_scooter`, `lawn_mower`, `wallbox`                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Building         | `stairs`, `stairs_corner`, `stairs_u`, `spiral_stairs`, `railing`, `glass_railing`, `column`, `pillar`, `chimney`, `elevator`, `curtain`, `room_divider`, `picture`                                                                                                                                                                                                                                                                                                                                                                          |

An unknown type is shown as a box.

## Devices

| Field                       | Meaning                                                                                                                                                                                            | If missing   |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `id`, `entity_id`, `x`, `y` |                                                                                                                                                                                                    | **required** |
| `z`                         | Height above the floor                                                                                                                                                                             | `1`          |
| `display`                   | `auto`, `icon`, `label` (show the value), `picture` (of a camera) or `hidden` (only the light, no marker)                                                                                          | `"auto"`     |
| `label`                     | Own text instead of the name                                                                                                                                                                       | `null`       |
| `tap_action`, `hold_action` | `null` for the default, or for example `{ "action": "more-info" }`                                                                                                                                 | `null`       |
| `thresholds`                | Colours for the value of a sensor: `[{ "from": 0, "color": "#1e88e5" }, { "from": 20, "color": "#43a047" }]`, from the lowest to the highest, at most 10. `null` for the usual ones, `[]` for none | `null`       |
| `color_on`, `color_off`     | Colour of its button while it is on (open, unlocked, at home) and while it is off. `null` for the usual one. Problems and alerts keep their own look                                               | `null`       |

`camera` is where a camera looks, or `null`: `{ "direction": 45, "angle": 90, "range": 6, "motion_entity": null }`.
`direction` 0 looks down the plan, clockwise. `angle` is how wide it sees, `range` how many metres the plan shows,
and `motion_entity` a sensor that knows when something moves.

Actions: `toggle`, `more-info`, `none`, `navigate` (with `navigation_path`) and `perform-action` (with
`perform_action`, `target` and `data`).

## Versions

| Version | What is new                                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `1`     | The first one                                                                                                                                                                        |
| `2`     | `thresholds` for devices                                                                                                                                                             |
| `3`     | `theme`, `theme_night`, `accent`, `grounds`, more finishes, `outside_*`, `floor_color`, `wall_material`, finishes of single walls, `wood_color`, `door_entities`, and more furniture |
| `4`     | `camera` for devices, and `picture` for `display`                                                                                                                                    |
| `5`     | `alarm_entity`                                                                                                                                                                       |
| `6`     | `name_at` for rooms and grounds, `z` for furniture                                                                                                                                   |
| `7`     | `color_on` and `color_off` for devices, `holes` for floors                                                                                                                                               |

Plans of older versions are read as before, look the same, and are stored in the newest version when somebody saves.

## Backup files

A backup is a zip file with `backup.json` (what it is, when it was made, and the id, name and time of each plan),
`plans/<id>.json` (a plan, as described here) and `pictures/<id>.<png, jpg or webp>`.
