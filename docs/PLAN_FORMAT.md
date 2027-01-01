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

| Field              | Meaning                                                                                                                                           | If missing            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `schema`           | Version of this format. Now `35`.                                                                                                                 | **required**          |
| `name`             | Name of the home                                                                                                                                  | `"Home"`              |
| `north`            | Direction of north, clockwise from the top of the plan                                                                                            | `0`                   |
| `floors`           | List of floors, from the bottom to the top, at least one                                                                                          | **required**          |
| `theme`            | `home`, `neon`, `blueprint`, `day`, `focus`, `synthwave`, `cozy`, `evening`, `winter`, `model`, `pastel`, `paper`, `night`, `ink`                 | `"home"`              |
| `theme_night`      | Another theme while the sun is down                                                                                                               | `null`                |
| `accent`           | Colour of the lines of some themes                                                                                                                | `null`                |
| `alarm_entity`     | The alarm whose shield is on the plan: an `alarm_control_panel`                                                                                   | `null`                |
| `main_box`         | `id` of the fuse box where all cables start, when there are several                                                                               | `null`: the first one |
| `weather`          | The weather that one sees: `auto` is the first weather entity, `off` is none, or an entity                                                        | `auto`                |
| `sunlight`         | In 2D, the sun shines through windows, and the house throws a shadow into the garden                                                              | `true`                |
| `lengths`          | What one reads and types in the editor: `metric`, `imperial` (feet and inches) or `auto`, as in Home Assistant. The plan itself always has metres | `"auto"`              |
| `daytime`          | `auto`: the light follows the sun. `day` or `night`: always like that                                                                             | `auto`                |
| `warn_open`        | When the plan warns about open windows: `useful` (nobody is at home, the alarm is on, or it rains), `always` or `never`                           | `"useful"`            |
| `piece_mark`       | How furniture that is a button stands out: `none`, `outline`, `glow` or `dot`                                                                     | `"none"`              |
| `piece_mark_color` | The colour for that. `null`: the main colour when it is off, yellow when it is on                                                                 | `null`                |
| `piece_mark_size`  | How wide that line is, in pixels, 1 to 12                                                                                                         | `2.5`                 |
| `heat`             | Colours of the heat maps, see below                                                                                                               | `{}`                  |
| `people`           | How people are shown, see below                                                                                                                   | `[]`                  |
| `presets`          | Looks with a name, see below                                                                                                                      | `[]`                  |
| `rights`           | Who may open and edit the plan, see "Who sees what"                                                                                               | everybody opens it    |
| `circuits`         | Circuit breakers of the electrical installation, see "Electrical installation"                                                                    | `[]`                  |

`heat`: where the colours of the heat maps begin and end, for `temperature` (°C), `difference` (K), `humidity` (%), `co2`
(ppm) and `power` (W), each with `from` and `to`. What is missing has the usual colours. The units are always these, also
when Home Assistant shows °F.

`people`: a list with the settings of single people. Everybody that Home Assistant knows as a `person` is shown without
being in it. A `device_tracker` is only shown when it is in the list.

| Field         | Meaning                                                                                                                                                   | If missing   |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `entity`      | A `person` or a `device_tracker`, each only once                                                                                                          | **required** |
| `room_entity` | Its state is the name of the room or area where this person is. `null`: found by itself                                                                   | `null`       |
| `color`       | `null`: everybody has another one                                                                                                                         | `null`       |
| `icon`        | `person`, `man`, `woman`, `child`, `baby`, `elder`, `guest`, `cat`, `dog`, `star` or `heart`. `null`: the photo from Home Assistant, or the first letters | `null`       |
| `hidden`      | Not shown at all                                                                                                                                          | `false`      |

`presets`: at most 30 looks of the plan. `null` always means: as without a preset.

| Field                       | Meaning                                                                                                                                                          | If missing           |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `id`                        |                                                                                                                                                                  | **required**         |
| `name`                      |                                                                                                                                                                  | `""`                 |
| `icon`                      | `day`, `night`, `away`, `holiday`, `security`, `energy`, `home`, `movie`, `party`, `work` or `star`                                                              | `"star"`             |
| `theme`                     | One of the themes                                                                                                                                                | `null`               |
| `daytime`                   | `auto`, `day` or `night`, instead of the light of the plan                                                                                                       | `null`               |
| `view`                      | `2d` or `3d`                                                                                                                                                     | `null`               |
| `layer`                     | What is on the plan: `energy`, `people`, `security`, `wiring`, or a heat map: `temperature`, `difference`, `humidity`, `co2`, `air`, `power`, `efficiency`       | `null`               |
| `devices`, `names`          | Whether the buttons of devices, and the names of rooms, are shown                                                                                                | `true`               |
| `run`                       | A `scene` or `script` that starts when somebody chooses the preset. It never starts by itself                                                                    | `null`               |
| `when`                      | When it appears by itself: `day`, `night`, `time`, `away`, `armed` or `entity`. When several fit, `armed` wins, then `entity`, `away`, `time`, `night` and `day` | `null`               |
| `when_entity`, `when_state` | For `entity`: it has to have this state                                                                                                                          | `null`, `"on"`       |
| `from`, `to`                | For `time`, like `"22:30"`, at home. It can go over midnight                                                                                                     | `"22:00"`, `"06:00"` |

## Floor

| Field                                                                              | Meaning                                                                                     | If missing             |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------- |
| `id`                                                                               | Short id: letters, digits, `_`, `-`. Unique in its list. The same for all other `id` fields | **required**           |
| `name`                                                                             | Shown in the floor switcher                                                                 | `""`                   |
| `ha_floor_id`                                                                      | Floor in Home Assistant                                                                     | `null`                 |
| `elevation`                                                                        | Height of this floor above the ground                                                       | `0`                    |
| `height`                                                                           | Height of the rooms                                                                         | `2.5`                  |
| `background`                                                                       | Picture to trace, see below                                                                 | none                   |
| `roof`                                                                             | The roof, see below                                                                         | `null`                 |
| `outside_color`, `outside_material`, `outside_turn`                                | Finish of the walls outside, see "Finishes"                                                 | `null`, `"paint"`, `0` |
| `rooms`, `walls`, `openings`, `grounds`, `holes`, `furniture`, `devices`, `wiring` | Lists, see below                                                                            | `[]`                   |

`background`: `image_id`, `scale` (metres per picture pixel), `x` and `y` (top left corner of the
picture), `rotation` (around that corner) and `opacity` (0 to 1).

## Rooms and walls

A room is a list of corners. The corners lie on the **centre lines of the walls**. Do not repeat the
first corner at the end.

| Room                                          | Meaning                                                 | If missing             |
| --------------------------------------------- | ------------------------------------------------------- | ---------------------- |
| `id`                                          |                                                         | **required**           |
| `name`                                        |                                                         | `""`                   |
| `name_at`                                     | Middle of the name `[x, y]`. `null`: where it fits best | `null`                 |
| `area_id`                                     | Area in Home Assistant                                  | `null`                 |
| `points`                                      | Corners `[x, y]`, at least 3                            | **required**           |
| `floor_material`, `floor_color`, `floor_turn` | Finish of the floor                                     | `"wood"`, `null`, `0`  |
| `wall_material`, `wall_color`, `wall_turn`    | Finish of its walls                                     | `"paint"`, `null`, `0` |
| `sensors`                                     | What measures this room, see below                      | `{}`                   |

`sensors`: which sensors measure the room. A list of entities for each of `temperature`, `humidity`, `co2`, `air`
(particles, gases or an air quality index), `power`, `energy` and
`presence` (binary sensors that notice people). What is missing is found by itself. An empty list
means: nothing measures this here.

| Wall                        | Meaning                                            | If missing          |
| --------------------------- | -------------------------------------------------- | ------------------- |
| `id`                        |                                                    | **required**        |
| `a`, `b`                    | Both ends `[x, y]`                                 | **required**        |
| `thickness`                 |                                                    | `0.12`              |
| `height`                    | `null` means as high as the floor                  | `null`              |
| `material`, `color`, `turn` | Its own finish on both sides. `null`: as its rooms | `null`, `null`, `0` |

**Rooms that touch share their corners and walls.** If two rooms meet at `[5, 0]`, both have exactly this
corner, and one wall runs between two shared corners. Where a wall touches another one in the middle, the
other wall is split there. The editor takes care of all this.

### Finishes

Floors, also outside: `wood`, `dark_wood`, `wide_planks`, `herringbone`, `chevron`, `parquet`, `tile`, `large_tile`,
`small_tile`, `hexagon`, `checker`, `marble`, `terrazzo`, `stone`, `slate`, `brick`, `concrete`, `carpet`, `grass`,
`decking`, `paving`, `gravel`, `sand`, `water`, `none`.

Walls: `paint`, `plaster`, `stripes`, `dots`, `panels`, `wainscot`, `wood`, `tile`, `metro`, `brick`, `stone`, `concrete`.

A colour like `#a1b2c3` changes the main colour of a finish. `null` is its usual colour.

`floor_turn`, `wall_turn`, `outside_turn` and `turn` turn the texture, in degrees and clockwise. For walls: as one sees it
when one stands in front of the wall. Finishes without a direction, and panels that go from the floor up, do not turn.

## Grounds: areas outside

Lawn, terrace, paths and so on. They have no walls and can lie under the house. Small ones are on top of large ones. A balcony is such an area on an upper floor. Its railing is furniture along its edge.

| Field                        | Meaning                                                | If missing             |
| ---------------------------- | ------------------------------------------------------ | ---------------------- |
| `id`                         | Also different from the ids of the rooms on this floor | **required**           |
| `name`, `name_at`, `area_id` | As for rooms                                           | `""`, `null`, `null`   |
| `points`                     | Corners `[x, y]`, at least 3                           | **required**           |
| `material`, `color`, `turn`  | Finish, the same as for floors                         | `"grass"`, `null`, `0` |
| `height`                     | Height above the ground                                | `0`                    |

## Roofs

A roof follows the rooms of its floor, where no other floor is above. So only its kind is stored, not its shape.

| Field      | Meaning                                                                    | If missing |
| ---------- | -------------------------------------------------------------------------- | ---------- |
| `style`    | `flat`, `gable`, `hip` (four sides) or `shed` (one side)                   | `gable`    |
| `pitch`    | How steep it is, 1 to 70 degrees                                           | `35`       |
| `overhang` | How far it hangs over the walls, 0 to 3 metres                             | `0.4`      |
| `turn`     | Degrees, used in quarters. `0`: the ridge goes along the longer side       | `0`        |
| `eaves`    | Height of the walls below it, from 0, for an attic. `null`: like the walls | `null`     |
| `color`    | `null`: clay tiles                                                         | `null`     |
| `solar`    | Sides with solar modules: `top`, `right`, `bottom`, `left` of the plan     | `[]`       |

## Holes in the floor

A hole has an `id` and `points`, like a room without walls. It is needed above stairs: one sees the floor below.

## Who sees what

Floors, rooms, grounds, openings, furniture and devices have `seen_by`: a list of user ids of Home Assistant. `null`, also
when it is missing: everybody. `[]`: only administrators.

`rights` is for the whole plan:

| Field     | Meaning                                                                                                                                                          | If missing |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `open`    | Who can open the plan. `null`: everybody                                                                                                                         | `null`     |
| `edit`    | Who can change it, next to the administrators                                                                                                                    | `[]`       |
| `buttons` | Who sees `alarm`, `energy`, `heat`, `people`, `wiring`, `security`, `presets`, `search`, `news` and `weather`, a list for each. What is missing is for everybody | `{}`       |

Administrators and those who can edit the plan always see everything. For all others the server takes out what they may not
see, before the plan leaves it: a hidden room is an empty shape without a name, and its devices are gone, also from every
other place of the plan. Only administrators can change `rights` and `seen_by`; when somebody else saves, or an older
version comes back, the server keeps the ones of now.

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
| `wings`           | For doors and windows with several parts, see below                     | `[]`          |
| `contact_entity`  | Sensor that knows whether it is open                                    | `null`        |
| `cover_entity`    | For a garage door or sliding door: the door itself. For others: a blind | `null`        |
| `lock_entity`     |                                                                         | `null`        |

`wings` lists up to six parts that stand side by side, from the wall's end `a` to `b`. Each has a `kind`: `left` or `right`
(where it is hinged, like `hinge`), `tilt`, or `fixed`. `share` is how wide it is compared to the others (`1` if missing), and
`contact_entity` its own sensor. A wing without one follows the `contact_entity` of the opening. With an empty list, the opening is
one wing with `hinge`. Only `door` and `window` use this list.

## Furniture

`id`, `type`, `x`, `y` (the middle), `w` (width), `d` (depth) and `h` (height of the piece itself) are **required**.
`z` is how high its lower edge is above the floor, for what hangs on a wall. If it is missing, the piece stands on the floor.
`rotation` is clockwise. With `rotation: 0` the back of a sofa is at the top of the plan and its front looks
down. `tilt` is only for `roof_window` and `roof_dome`: how much the front is lower than the back, in degrees, 0 to 85. When the
floor has a roof, the editor sets `z`, `rotation` and `tilt` of these, so that they lie in it. `color` changes the main colour, and `wood_color` the parts of wood. `entity` links the piece to a device,
for example a TV. If a tap can switch this device, such as a light, the piece is a button for it.

`mark`, `mark_color` and `mark_size` are for a piece that is a button: how it stands out, like `piece_mark`, `piece_mark_color` and
`piece_mark_size` of the plan.
`null` is what the plan says. A piece whose device has its own icon gets no mark unless `mark` says so.

`group` is a short id, or `null`. Furniture and devices of a floor with the same `group` belong together: in the editor, they are
selected, moved, turned and copied as one. One that is alone in its group counts as in none.

`locked` of furniture and devices: in the editor, it cannot be moved, resized, turned or deleted until somebody unlocks it. The rest
of its group, or of its fence, is then locked as well. It changes nothing outside of the editor.

`looks` of furniture and devices are up to 8 conditions that change how it looks. The first one that is true counts:

| Field           | Meaning                                                                                         | If missing  |
| --------------- | ----------------------------------------------------------------------------------------------- | ----------- |
| `entity`        | What the condition is about. `null`: the device of the thing itself                             | `null`      |
| `test`          | `is`, `is_not`, `above` or `below`. The last two are only for numbers                           | `"is"`      |
| `value`         | A state, such as `off` or `unavailable`, or a number                                            | `""`        |
| `color`         | Background of the button. `null`: as usual                                                      | `null`      |
| `outline`       | `on`: a line around the button, or around the piece of furniture. `off`: none. `same`: as usual | `"same"`    |
| `outline_color` | The colour of this line                                                                         | `"#e53935"` |

`part_colors` gives single parts their own colour: `{"top": "#4a4f55", "front": "#7f9a8b"}`. The parts are `top`,
`body`, `front` (doors and drawers), `handle`, `legs` and `cushion`. What is missing has the colours above.

`doors` and `drawers` are how many a cabinet has, 0 to 12. `null` is the usual number. `drawers_at` is where the drawers
are when there are doors too: `above`, `below`, `left` or `right`, and `null` is where they fit best. Pieces without a front
ignore these.

`stairs` is how stairs are built. `null` is the usual way, and other pieces ignore it:

| Field     | Meaning                                                                                       | Default   |
| --------- | --------------------------------------------------------------------------------------------- | --------- |
| `steps`   | How many steps, 6 to 40. `null`: as many as are easy to walk                                  | `null`    |
| `railing` | `none`, `left`, `right` or `both`, as one walks up. The left side of spiral stairs is outside | `"none"`  |
| `closed`  | Closed below the steps                                                                        | `false`   |
| `turn`    | Where stairs with a corner go, as one walks up: `right` or `left`                             | `"right"` |

`units` is what an `own_kitchen` is made of, 1 to 24, from left to right as one stands in front of it. The kitchen fills its
`w` and `d`, so wider units than that become smaller.

| Field   | Meaning                                                                                                                                  | Default      |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `kind`  | `doors`, `drawers`, `open`, `sink`, `hob`, `dishwasher`, `washer`, `space` (only the worktop), `corner`, `tall`, `tall_oven` or `fridge` | **required** |
| `w`     | Width in metres, 0.1 to 5. A corner is as wide as the kitchen is deep                                                                    | `0.6`        |
| `above` | On the wall above it: `none`, `cabinet`, `shelf` or `hood`                                                                               | `"none"`     |

After the first `corner`, the units go on along the wall on the right. With two corners, the first units are along the wall
on the left.

For an attic ladder without a sensor, 50 or more means that its hatch is open. `out` is how far an awning without a motor is out, 0 (rolled up) to 100, the default. With a motor, a switch or a helper in
`door_entities`, that one knows better.

`model` is for own 3D models, pieces of the type `own_model`. `null` is the default. It has the `id` of the file on the server,
a `name`, its `color` on average, and `layers`: the shape as 1 to 8 flat layers with `z0`, `z1` and 3 to 40 `points`. All
numbers of a layer are parts of the size of the piece, 0 to 1, from the left, the back and the bottom.

`screen` is what a TV, a monitor or another screen shows in 3D. `null` is what its player plays, when `entity` is one.
`shows` is a `media_player`, a `camera`, an `image`, or the `id` of a picture on the server; `null` is the device of the piece.
`rules` are up to 10 exceptions, and the first one that is true wins: while `entity` has the `state` (usually `"on"`), the
screen shows its `shows`. An `event`, a `button` or an `input_button` has no state to wait for: it counts for one minute.

`chores` is what a piece tells about the work at home, up to six of them: `entity`, a `name`, a `color`, and a `limit` from 0 to 100. All but `entity` can be `null`. It depends on the `type`: bins say when they are collected (`entity` is a calendar, a date or
a number of days; `limit` is how many days before, usually 1), a `mailbox` and a `parcel_box` when post is there, plants
when their soil is dryer than `limit` percent (usually 20), and machines such as a `washing_machine` how long they still need.
Other pieces ignore it.

`travel` is what Home Assistant knows about a robot (`robot_vacuum`, `vacuum_dock`, `mower_station`) or a vehicle (also `own_model`):
`place`, `battery` and `charging`, each an entity or `null`. For a robot, `place` has the name of the room where it is, and `entity` is the
robot itself. For a vehicle, `place` says whether it is here: a tracker, a person, or something that is on. `null`: it is always where it was drawn.

With an `entity`, a piece can also tell something on the plan: `show_state` (usually `false`) shows its state, such as
“On”, and `values` up to four other values, for example what a plug measures. `show_period` is the same as for a device.
`style` is how this looks, like the `style` of a device, and `plate_colors` has its colours: `color_on`, `color_off`,
`outline_on` and `outline_off`, also like for a device. What is missing in `plate_colors` has the usual colour.

`tap_action` is what a tap on the piece does, like the one of a device. `null` is the usual: it switches a light, a fan or
a lamp. When something else is on a plug, it only opens the window of that plug, so that nobody cuts the power of a fridge
by accident.

`light` is how strong the light of a lamp is on the plan, in percent, like the one of a device. It counts for the light
in `entity`, when that has no icon of its own.

`door_entities` is a list with the sensors of its doors, drawers and lids, from the top down and from left to right:
`["binary_sensor.left_door", null]`. `null` is a door without a sensor. Covers work too.

| Group             | Types                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Living            | `sofa`, `two_seater`, `corner_sofa`, `corner_sofa_left`, `chaise_sofa`, `chaise_sofa_left`, `u_sofa`, `armchair`, `lounge_chair`, `rocking_chair`, `pouf`, `bean_bag`, `coffee_table`, `round_coffee_table`, `glass_table`, `side_table`, `tv`, `wall_tv`, `projector_screen`, `bookshelf`, `low_bookshelf`, `wall_shelf`, `display_cabinet`, `sideboard`, `fireplace`, `wood_stove`, `rug`, `round_rug`, `runner`, `plant`, `small_plant`, `palm`, `cactus`, `aquarium`, `cat_tree`, `pet_bed`, `recliner`, `wing_chair`, `chesterfield`, `sofa_bed`, `round_sofa`, `ottoman`, `daybed_sofa`, `nesting_tables`, `console_table`, `tv_board`, `media_wall`, `cube_shelf`, `ladder_shelf`, `corner_shelf`, `bar_cabinet`, `record_player`, `floor_vase`, `monstera`, `snake_plant`, `bamboo_plant`, `bonsai`, `plant_stand`, `hanging_plant`, `ceiling_fan`, `grandfather_clock`, `wall_clock`, `soundbar`, `subwoofer`, `projector`, `log_basket`, `floor_cushion`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Lamps             | `ceiling_lamp`, `square_ceiling_lamp`, `ring_ceiling_lamp`, `three_globes`, `led_panel`, `long_led_panel`, `tube_light`, `recessed_spot`, `recessed_spots`, `spot_grid`, `spot_bar`, `track_lights`, `cove_light`, `pendant_lamp`, `pendant_row`, `chandelier`, `globe_pendant`, `dome_pendant`, `drum_pendant`, `paper_lantern`, `woven_pendant`, `bare_bulb`, `bedside_pendant`, `linear_pendant`, `ring_pendant`, `double_ring_pendant`, `cluster_pendant`, `globe_chandelier`, `wall_lamp`, `up_down_light`, `globe_wall_lamp`, `swing_arm_lamp`, `picture_light`, `mirror_light`, `mirror_with_light`, `mirror_with_bulbs`, `light_panels`, `neon_sign`, `led_wall_bar`, `night_light`, `led_strip`, `led_bars`, `tv_backlight`, `under_cabinet_light`, `under_bed_light`, `shelf_lights`, `lit_cabinet`, `grow_light`, `floor_lamp`, `arc_lamp`, `tripod_lamp`, `uplighter`, `reading_lamp`, `globes_floor_lamp`, `shelf_floor_lamp`, `column_lamp`, `corner_light`, `table_lamp`, `side_table_lamp`, `desk_lamp`, `globe_table_lamp`, `mushroom_lamp`, `bankers_lamp`, `salt_lamp`, `lava_lamp`, `candles`, `window_star`, `window_candles`, `light_curtain`, `star_garland`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Dining            | `dining_table`, `dining_set_4`, `dining_set_6`, `dining_set_8`, `round_table`, `round_set_4`, `chair`, `armchair_dining`, `high_chair`, `bar_stool`, `bar_table`, `bench`, `corner_bench`, `wine_rack`, `oval_table`, `oval_set_6`, `square_table`, `extendable_table`, `dining_bench`, `high_table_set`, `bar_counter`, `serving_cart`, `china_cabinet`, `cafe_chair`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Work              | `desk`, `desk_two_screens`, `corner_desk`, `standing_desk`, `office_chair`, `filing_cabinet`, `drawer_unit`, `computer`, `printer`, `whiteboard`, `server_rack`, `shelf_binders`, `conference_table`, `conference_set`, `reception_desk`, `gaming_chair`, `saddle_stool`, `visitor_chair`, `whiteboard_stand`, `printer_3d`, `laptop`, `shredder`, `pegboard`, `phone_booth`, `standing_mat`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Sleeping          | `double_bed`, `king_bed`, `single_bed`, `bunk_bed`, `day_bed`, `wardrobe`, `sliding_wardrobe`, `open_wardrobe`, `dresser`, `nightstand`, `vanity`, `mirror`, `clothes_rack`, `bed_bench`, `box_spring_bed`, `canopy_bed`, `round_bed`, `storage_bed`, `air_bed`, `mirror_wardrobe`, `corner_wardrobe`, `tall_dresser`, `blanket_chest`, `valet_stand`, `shoe_rack`, `walk_in_rack`, `dressing_mirror`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Children          | `baby_cot`, `changing_table`, `kids_table`, `play_tent`, `toy_box`, `toy_shelf`, `slide`, `playpen`, `house_bed`, `loft_bed`, `car_bed`, `kids_desk`, `kids_chair`, `play_kitchen`, `rocking_horse`, `blackboard`, `doll_house`, `ball_pit`, `train_table`, `climbing_triangle`, `teddy`, `toy_car`, `baby_bouncer`, `changing_bath`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Kitchen           | `kitchen_counter`, `kitchen_corner`, `kitchen_sink`, `stove`, `hob_counter`, `oven_tower`, `kitchen_island`, `island_with_stools`, `wall_cabinet`, `hood`, `tall_cabinet`, `fridge`, `fridge_double`, `freezer`, `dishwasher`, `coffee_counter`, `microwave`, `bin`, `own_kitchen`, `kitchen_row`, `kitchen_l`, `kitchen_u`, `kitchenette`, `tall_unit_wall`, `handleless_counter`, `country_counter`, `stone_counter`, `peninsula`, `open_corner_shelf`, `stone_island`, `island_with_sink`, `island_with_hob`, `island_with_table`, `round_island`, `butcher_block`, `kitchen_trolley`, `farmhouse_sink`, `round_sink`, `corner_sink`, `oven_counter`, `gas_hob_counter`, `downdraft_hob`, `cast_iron_cooker`, `built_in_oven`, `chimney_hood`, `country_hood`, `slanted_hood`, `ceiling_hood`, `retro_fridge`, `french_door_fridge`, `glass_door_fridge`, `small_fridge`, `built_in_fridge`, `ice_maker`, `coffee_tower`, `pull_out_pantry`, `corner_pantry`, `kitchen_dresser`, `glass_wall_cabinet`, `lift_wall_cabinet`, `corner_wall_cabinet`, `plate_rack`, `utensil_rail`, `spice_rack`, `drawer_counter`, `double_sink`, `range_cooker`, `breakfast_bar`, `pantry`, `wine_fridge`, `coffee_machine`, `kettle`, `toaster`, `mixer`, `fruit_bowl`, `open_shelf`, `island_hood`, `water_dispenser`, `waste_sorter`, `pot_rack`, `air_fryer`, `blender`, `rice_cooker`, `food_processor`, `juicer`, `sandwich_maker`, `soda_maker`, `filter_coffee_machine`, `espresso_maker`, `coffee_grinder`, `knife_block`, `bread_box`, `cutting_board`, `dish_rack`, `cooking_pots`, `stock_pot`, `cake_stand`, `storage_jars`, `utensil_pot`, `kitchen_roll`, `kitchen_scales`, `cookbooks`, `herb_pots`, `wine_bottles`, `drinks_crates` |
| Bath              | `toilet`, `wall_toilet`, `bidet`, `washbasin`, `double_washbasin`, `small_washbasin`, `bathtub`, `freestanding_tub`, `corner_tub`, `shower`, `walk_in_shower`, `bathroom_cabinet`, `bath_mirror`, `towel_radiator`, `bath_mat`, `sauna`, `vanity_unit`, `corner_shower`, `shower_bath`, `whirlpool`, `mirror_cabinet`, `urinal`, `towel_ladder`, `linen_cabinet`, `bath_stool`, `bathroom_scale`, `infrared_cabin`, `shower_toilet`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Utility and hall  | `washing_machine`, `tumble_dryer`, `washer_dryer`, `laundry_basket`, `drying_rack`, `ironing_board`, `storage_rack`, `workbench`, `tool_cabinet`, `boiler`, `water_heater`, `heat_pump_indoor`, `battery`, `inverter`, `fuse_box`, `grid_connection`, `radiator`, `air_conditioner`, `fan`, `air_purifier`, `vacuum_dock`, `coat_rack`, `coat_stand`, `shoe_cabinet`, `hall_bench`, `ladder`, `router`, `access_point`, `wall_tablet`, `smart_speaker`, `electricity_meter`, `gas_meter`, `water_meter`, `ventilation_unit`, `dehumidifier`, `humidifier`, `robot_vacuum`, `vacuum_cleaner`, `broom_closet`, `step_stool`, `umbrella_stand`, `key_rack`, `safe`, `network_rack`, `water_softener`, `pellet_boiler`, `oil_tank`, `tool_wall`, `upright_freezer`, `floor_heating_manifold`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Hobby             | `piano`, `grand_piano`, `guitar`, `drum_kit`, `speaker`, `treadmill`, `exercise_bike`, `rowing_machine`, `weight_bench`, `yoga_mat`, `pool_table`, `table_tennis`, `foosball`, `arcade`, `easel`, `sewing_table`, `christmas_tree`, `cross_trainer`, `multi_gym`, `power_rack`, `punching_bag`, `dart_board`, `pinball`, `poker_table`, `air_hockey`, `chess_table`, `telescope`, `terrarium`, `keyboard_piano`, `amplifier`, `microphone`, `dj_desk`, `surfboard`, `ski_rack`, `gym_ball`, `climbing_wall`, `wall_bars`, `massage_table`, `model_ship`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Garden            | `garden_set`, `garden_lounge`, `sun_lounger`, `parasol`, `garden_bench`, `swing_seat`, `bbq`, `fire_pit`, `shed`, `greenhouse`, `swing_set`, `trampoline`, `sandpit`, `dog_house`, `waste_bins`, `mailbox`, `heat_pump`, `solar_panels`, `garden_table`, `round_garden_table`, `garden_chair`, `folding_chair`, `adirondack_chair`, `rattan_armchair`, `rattan_sofa`, `garden_stool`, `picnic_table`, `bistro_set`, `beer_table_set`, `garden_bar`, `round_day_bed`, `deck_chair`, `hammock`, `hanging_chair`, `tree_bench`, `cantilever_parasol`, `patio_heater`, `kettle_bbq`, `pizza_oven`, `outdoor_kitchen`, `firewood_rack`, `rain_barrel`, `compost_bin`, `wheelbarrow`, `hose_reel`, `cold_frame`, `washing_line`, `storage_box`, `bike_shed`, `mower_station`, `bird_bath`, `bird_house`, `insect_hotel`, `bee_hive`, `chicken_coop`, `rabbit_hutch`, `garden_statue`, `stepping_stones`, `rocks`, `garden_bridge`, `well`, `garden_arch`, `flagpole`, `seesaw`, `climbing_tower`, `playhouse`, `basketball_hoop`, `football_goal`, `weather_station`, `parcel_box`, `garden_sauna`, `garden_gnome`, `gazing_ball`, `garden_windmill`, `sundial`, `wind_chime`, `garden_buddha`, `scarecrow`, `planter_bench`, `curved_bench`, `log_pile`, `chopping_block`, `potting_table`, `watering_can`, `garden_tools`, `leaf_pile`, `garden_cart`, `bird_feeder`, `dovecote`, `hens`, `hedgehog_house`, `butterfly_house`, `picnic_blanket`, `outdoor_table_tennis`, `garden_slide`, `spring_rider`, `nest_swing`, `boules`, `garden_chess`, `sun_shell`                                                                                                                                                                               |
| Lamps outside     | `wall_lantern`, `facade_light`, `round_wall_light`, `floodlight`, `house_number_light`, `porch_light`, `step_lights`, `icicle_lights`, `garden_lamp`, `bollard_lamp`, `light_column`, `path_spikes`, `solar_light`, `ground_spot`, `ground_spots`, `deck_lights`, `lamp_post`, `double_lamp_post`, `street_light`, `string_lights`, `light_canopy`, `garden_torches`, `lantern_group`, `stone_lantern`, `ball_lamps`, `spot_light`, `light_cube`, `lit_planter`, `tree_lights`, `light_reindeer`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Roofs and awnings | `awning`, `cassette_awning`, `free_awning`, `window_awning`, `dutch_awning`, `side_awning`, `glass_roof`, `wooden_glass_roof`, `wooden_terrace_roof`, `tiled_terrace_roof`, `wavy_terrace_roof`, `solar_terrace_roof`, `louvre_roof`, `cloth_pergola`, `pergola`, `wall_pergola`, `sun_sail`, `square_sun_sail`, `gazebo`, `folding_tent`, `party_tent`, `marquee`, `pavilion`, `hardtop_pavilion`, `wooden_pavilion`, `beach_tent`, `glass_canopy`, `wooden_canopy`, `metal_canopy`, `porch`, `carport`, `double_carport`, `solar_carport`, `bike_shelter`, `bin_shelter`, `bus_shelter`, `covered_deck`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Trees and plants  | `tree`, `conifer`, `bush`, `flower_bed`, `raised_bed`, `planter`, `vegetable_patch`, `flower_pot`, `olive_tree`, `fruit_tree`, `blossom_tree`, `birch`, `cypress`, `flower_bush`, `lavender`, `ornamental_grass`, `sunflowers`, `oak`, `maple`, `japanese_maple`, `plane_tree`, `ball_tree`, `weeping_willow`, `poplar`, `multi_stem_tree`, `pine`, `umbrella_pine`, `spruce`, `outdoor_christmas_tree`, `magnolia`, `apple_tree`, `lemon_tree`, `espalier`, `tree_stump`, `palm_tree`, `fan_palm`, `banana_plant`, `yucca`, `agave`, `tall_cactus`, `tree_fern`, `box_ball`, `box_cone`, `topiary_spiral`, `topiary_animal`, `box_cube`, `rhododendron`, `hydrangea`, `rose_bush`, `rose_tree`, `lilac`, `forsythia`, `berry_bush`, `raspberries`, `grape_vine`, `juniper`, `heather`, `ivy`, `climbing_rose`, `wisteria`, `rose_obelisk`, `pampas_grass`, `bamboo_grove`, `reeds`, `fern`, `hosta`, `ground_cover`, `mushrooms`, `tulips`, `daffodils`, `crocuses`, `poppies`, `daisies`, `coneflowers`, `dahlias`, `lilies`, `irises`, `alliums`, `delphiniums`, `hollyhocks`, `marigolds`, `pansies`, `wildflowers`, `perennial_border`, `round_flower_bed`, `rock_garden`, `tomato_plants`, `bean_poles`, `sweetcorn`, `pumpkins`, `strawberries`, `herb_spiral`, `herb_table`, `clay_pot`, `amphora`, `pot_group`, `flower_bowl`, `square_planter`, `tall_planter`, `long_planter`, `wooden_barrel`, `zinc_tub`, `window_box`, `hanging_basket`, `flower_stairs`, `planter_tower`, `flower_cart`, `vertical_garden`, `potted_palm`, `potted_conifer`, `potted_hydrangea`, `potted_grass`                                                                                                                                         |
| Pools and water   | `pool`, `round_pool`, `hot_tub`, `fountain`, `outdoor_shower`, `oval_pool`, `kidney_pool`, `l_shaped_pool`, `pool_with_steps`, `infinity_pool`, `lap_pool`, `plunge_pool`, `natural_pool`, `frame_pool`, `paddling_pool`, `swim_spa`, `round_hot_tub`, `pool_house`, `pool_enclosure`, `pool_cover`, `pool_ladder`, `pool_slide`, `diving_board`, `pool_filter`, `pool_robot`, `solar_shower`, `swim_ring`, `air_mattress`, `flamingo_float`, `beach_ball`, `pond`, `koi_pond`, `water_lilies`, `waterfall`, `stream`, `water_wall`, `wall_fountain`, `bubbling_stone`, `water_bowls`, `garden_tap`, `hand_pump`, `sprinkler`, `jetty`, `rowing_boat`, `kayak`, `paddle_board`, `ducks`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Fences and gates  | `fence`, `plank_fence`, `slat_fence`, `metal_fence`, `mesh_fence`, `rail_fence`, `rope_fence`, `bamboo_fence`, `garden_wall`, `gabion_wall`, `glass_fence`, `trellis`, `hedge`, `box_hedge`, `railing`, `glass_railing`, `garden_gate`, `plank_gate`, `metal_gate`, `double_gate`, `garden_door`, `driveway_gate`, `metal_driveway_gate`, `sliding_gate`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Vehicles          | `car`, `suv`, `van`, `motorcycle`, `bicycle`, `cargo_bike`, `e_scooter`, `lawn_mower`, `wallbox`, `pickup`, `sports_car`, `convertible`, `camper_van`, `caravan`, `car_trailer`, `boat`, `tractor`, `ride_on_mower`, `quad`, `moped`, `kids_bike`, `stroller`, `wheelchair`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Building          | `stairs`, `stairs_corner`, `stairs_u`, `spiral_stairs`, `column`, `pillar`, `chimney`, `elevator`, `curtain`, `room_divider`, `picture`, `ramp`, `entrance_steps`, `attic_ladder`, `skylight`, `ceiling_beam`, `partition_wall`, `glass_wall`, `acoustic_panel`, `niche_shelf`, `arch`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

An unknown type is shown as a box.

## Devices

| Field                       | Meaning                                                                                                                                                                                                               | If missing   |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `id`, `entity_id`, `x`, `y` |                                                                                                                                                                                                                       | **required** |
| `z`                         | Height above the floor                                                                                                                                                                                                | `1`          |
| `display`                   | `auto`, `icon`, `label` (show the value), `picture` (of a camera) or `hidden` (only the light, no marker)                                                                                                             | `"auto"`     |
| `label`                     | Own text instead of the name                                                                                                                                                                                          | `null`       |
| `tap_action`, `hold_action` | `null` for the default, or for example `{ "action": "more-info" }`                                                                                                                                                    | `null`       |
| `thresholds`                | Colours for the value of a sensor: `[{ "from": 0, "color": "#1e88e5" }, { "from": 20, "color": "#43a047" }]`, from the lowest to the highest, at most 10. `null` for the usual ones, `[]` for none                    | `null`       |
| `color_on`, `color_off`     | Background of its button while it is on (open, unlocked, at home) and while it is off. What is never on or off, such as a sensor, uses `color_off`. `null` for the usual one. Problems and alerts keep their own look | `null`       |
| `outline_on`, `outline_off` | The line around its button, in the same way                                                                                                                                                                           | `null`       |
| `period`                    | For a counter, such as kilowatt hours: `day`, `week`, `month`, `quarter` or `year`, from its start until now. `null` for what the sensor itself shows                                                                 | `null`       |
| `show_period`               | Whether the button also says which time its values are about, such as “this month”                                                                                                                                    | `true`       |
| `values`                    | Up to 4 more values in the same button: see below                                                                                                                                                                     | `[]`         |
| `light`                     | For a lamp: how strong its light is on the plan, in percent, 5 to 400. `null` is the usual light, like 100                                                                                                            | `null`       |

`values` are more values in the same button, usually of the same device:
`[{ "entity": "sensor.plug_energy", "name": "Used", "period": "month" }]`. `name` is a word in front of the value, or `null`.
`period` is the same as for the device itself.

`style` is what else somebody has chosen about the button, or `null`:

| Field                 | Meaning                                                                                                                              | If missing |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| `text`                | Own words in the button, up to 4 lines                                                                                               | `null`     |
| `rows`                | Every line one by one, up to 8, instead of `text` and what the button says by itself, see below                                      | `null`     |
| `show_icon`           | With `rows`: whether the large icon of the device is there                                                                           | `true`     |
| `stacked`             | Everything in it is one below the other                                                                                              | `false`    |
| `size`                | Of its text, in percent, 50 to 300                                                                                                   | `100`      |
| `icon`                | An icon of Home Assistant, such as `mdi:water-boiler`. `null` for the one of the device                                              | `null`     |
| `fill_on`, `fill_off` | A second colour: the background goes from `color_on` to `fill_on`, and from `color_off` to `fill_off`. Nothing without the first one | `null`     |
| `turn`                | Where it goes, in degrees: 0 is up, 90 to the right                                                                                  | `180`      |
| `opacity`             | Of the background, in percent. Problems and alerts are never see-through                                                             | `100`      |

Each of the `rows` is one line: `{ "icon": "mdi:flash", "text": "Now", "shows": ["state", "sensor.power"], "size": 100 }`.
`icon` stands in front, then `text`, then what `shows` names: `state` is the state of the device, everything else has to be
one of its `values`. `size` is in percent of the text of the button. A line without anything is an empty line.

`camera` is where a camera looks, or `null`: `{ "direction": 45, "angle": 90, "range": 6, "motion_entity": null }`.
`direction` 0 looks down the plan, clockwise. `angle` is how wide it sees, `range` how many metres the plan shows,
and `motion_entity` a sensor that knows when something moves. A motion sensor can have it as well, for what it
notices. Its `motion_entity` is `null`.

**Planned equipment** is a device with one of these made-up entities: `planned.camera`, `planned.motion`,
`planned.smoke` or `planned.water`. It is only in the editor and in the security view. When it was bought, it gets its
real `entity_id` and keeps everything else.

Actions: `toggle`, `more-info`, `none`, `navigate` (with `navigation_path`) and `perform-action` (with
`perform_action`, `target` and `data`).

## Electrical installation

`circuits` of the plan: the circuit breakers in the fuse box.

| Field      | Meaning                                                                         | If missing   |
| ---------- | ------------------------------------------------------------------------------- | ------------ |
| `id`       | Short id                                                                        | **required** |
| `number`   | As it is written in the fuse box: `"F3"`, `"12"`                                | `""`         |
| `name`     | What it is for                                                                  | `""`         |
| `color`    | `null`: every breaker has another one                                           | `null`       |
| `amps`     | Current in ampere                                                               | `null`       |
| `rcd`      | The residual current device in front of it, as text                             | `""`         |
| `entity`   | Tells whether it is on, or how much goes through                                | `null`       |
| `entities` | Devices of Home Assistant that hang on it. An entity can only be in one of them | `[]`         |

`wiring` of a floor: sockets, switches and so on.

| Field        | Meaning                                                                                                   | If missing   |
| ------------ | --------------------------------------------------------------------------------------------------------- | ------------ |
| `id`         | Short id, unique in the whole plan and not only on its floor                                              | **required** |
| `kind`       | `socket`, `switch`, `light`, `appliance`, `junction`, `network` or `antenna`                              | **required** |
| `x`, `y`     | Place                                                                                                     | **required** |
| `z`          | Height above the floor                                                                                    | `0.3`        |
| `count`      | How many are side by side in one frame, 1 to 12                                                           | `1`          |
| `label`      | Own name                                                                                                  | `null`       |
| `circuit_id` | The breaker that it hangs on. It has to be there. `null`: not known                                       | `null`       |
| `controls`   | What a switch turns on: ids of points on any floor, and entity ids. What is not there any more is ignored | `[]`         |

## Versions

| Version | What is new                                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `1`     | The first one                                                                                                                                                                        |
| `2`     | `thresholds` for devices                                                                                                                                                             |
| `3`     | `theme`, `theme_night`, `accent`, `grounds`, more finishes, `outside_*`, `floor_color`, `wall_material`, finishes of single walls, `wood_color`, `door_entities`, and more furniture |
| `4`     | `camera` for devices, and `picture` for `display`                                                                                                                                    |
| `5`     | `alarm_entity`                                                                                                                                                                       |
| `6`     | `name_at` for rooms and grounds, `z` for furniture                                                                                                                                   |
| `7`     | `color_on` and `color_off` for devices, `holes` for floors                                                                                                                           |
| `8`     | Three more themes: `day`, `focus` and `evening`                                                                                                                                      |
| `9`     | `sensors` for rooms, and `heat`                                                                                                                                                      |
| `10`    | `people`, and `presence` in the `sensors` of rooms                                                                                                                                   |
| `11`    | `circuits`, and `wiring` for floors                                                                                                                                                  |
| `12`    | `part_colors`, `doors`, `drawers` and `drawers_at` for furniture; `floor_turn`, `wall_turn`, `outside_turn` and `turn`                                                               |
| `13`    | `main_box`; `outline_on`, `outline_off` and `period` for devices. Before, the colours of a device that is shown as a `label` were its outline; they still are                        |
| `14`    | `warn_open`; `camera` also for motion sensors; planned equipment                                                                                                                     |
| `15`    | `presets`                                                                                                                                                                            |
| `16`    | `light` for devices and furniture                                                                                                                                                    |
| `17`    | `values` and `show_period` for devices and furniture; `tap_action` and `show_state` for furniture; `daytime`                                                                         |
| `18`    | `style` for devices and furniture, and `plate_colors` for furniture                                                                                                                  |
| `19`    | `rights`, and `seen_by` for floors, rooms, grounds, openings, furniture and devices                                                                                                  |
| `20`    | `rows` and `show_icon` in the `style` of a button                                                                                                                                    |
| `21`    | `news` among the buttons that can be for some people only                                                                                                                            |
| `22`    | `roof` for floors, `weather` and `sunlight`, and `weather` among the buttons                                                                                                         |
| `23`    | `stairs` and `units` for furniture, and `lengths`                                                                                                                                    |
| `24`    | `out` and `model` for furniture                                                                                                                                                      |
| `25`    | `screen` for furniture                                                                                                                                                               |
| `26`    | `solar` for roofs                                                                                                                                                                    |
| `27`    | `chores` for furniture                                                                                                                                                               |
| `28`    | `travel` for furniture                                                                                                                                                               |
| `29`    | The finish `acoustic` for walls                                                                                                                                                      |
| `30`    | `wings` for openings                                                                                                                                                                 |
| `31`    | `tilt` for furniture                                                                                                                                                                 |
| `32`    | `piece_mark`, `piece_mark_color`; `mark` and `mark_color` for furniture                                                                                                              |
| `33`    | `group` for furniture and devices                                                                                                                                                    |
| `34`    | `locked` for furniture and devices                                                                                                                                                   |
| `35`    | `piece_mark_size`; `mark_size` for furniture; `looks` for furniture and devices                                                                                                      |

Plans of older versions are read as before, look the same, and are stored in the newest version when somebody saves.

## Backup files

A backup is a zip file with `backup.json` (what it is, when it was made, and the id, name and time of each plan),
`plans/<id>.json` (a plan, as described here) and `pictures/<id>.<png, jpg or webp>`.
