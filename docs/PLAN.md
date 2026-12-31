# Exo Floor Planner: build plan

Draw your home once inside Home Assistant. See the same plan live in 2D or 3D and
switch with one button.

## Decisions from the start-up questions

| Question      | Answer                            | What it changes                                                                                                       |
| ------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Floors        | 3 or more                         | The demo house has three floors. Floor switching, copying and lining up floors are tested from the start.             |
| Own plan file | PDF and DXF (or DWG saved as DXF) | PDF page as tracing background in M3, automatic walls in M4.                                                          |
| Devices       | All groups                        | Order: lights and switches, then covers, doors and windows, then climate and sensors, then cameras, media and vacuum. |
| Screens       | Phone, wall tablet, PC            | Every milestone is checked at all three sizes. The old wall tablet sets the speed limits.                             |
| Test system   | Docker with the official image    | No access to a real home is needed.                                                                                   |

## Principles

1. **One plan, one geometry module, two renderers.** Everything that can be calculated
   from the plan is calculated in `frontend/src/core/`. The 2D view, the 3D view and the
   editor only draw it.
2. The plan lives in Home Assistant, not in a dashboard. Every phone and tablet sees the same plan.
3. Everybody can read, only admins can write.
4. Never lose user data: migrations, revisions, the last 10 versions, and no silent delete.
5. Idle means idle: no timers and no drawing when nothing changes.

## How the parts fit together

```
Home Assistant (Python)                       Browser (TypeScript)
custom_components/exo_floor_planner           frontend/src
  storage.py    plans + last 10 versions        core/     model, geometry, state mapping
  schema.py     checks every save               data/     talks to the websocket API
  images.py     background pictures             view2d/   SVG
  websocket.py  list, get, save, subscribe ...  view3d/   three.js, loaded on demand
  __init__.py   panel, script, resource         editor/   panel only
                                                import/   PDF and DXF, loaded on demand
                                                alarm/    alarm window, loaded on demand
                                                energy/   cables and energy window, loaded on demand
                                                heat/     heat maps of the rooms, loaded on demand
                                                people/   people in rooms, loaded on demand
                                                wiring/   electrical installation, loaded on demand
                                                media/    window of a player, loaded on demand
                                                card/     dashboard card
                                                panel/    sidebar page
```

Bundles: `card-<hash>.js` (card with 2D view, loaded on dashboards) and `panel-<hash>.js`
(sidebar page). The editor, pdf.js and later 3D are chunks that load when they are needed. File names carry a
content hash and Python finds them through the Vite manifest, so browsers never mix old
and new files.

## Plan format, precisely

The format is documented in [PLAN_FORMAT.md](PLAN_FORMAT.md). Rules that the renderers rely on:

- Metres, `x` right, `y` down, `z` up.
- Room corners lie on wall **centre lines**. A corner that two rooms share has exactly the
  same coordinates in both rooms and in the wall ends that meet there. "Moving a shared
  corner" moves every point at that position.
- `core/topology.ts` keeps this true after every edit: it snaps points that nearly touch,
  splits walls at T-junctions and crossings, and removes duplicates.
- `opening.offset` is the distance from the wall's end `a` to the **middle** of the opening.

## Test systems

- `npm run dev`: demo page with a fake `hass` object and an invented three-floor house.
- `docker compose up`: official Home Assistant image with demo entities, the integration
  and the demo plan already installed.
- CI runs the Python tests against the minimum version (2026.12), and the browser tests against that and the newest one.

## Milestones

|        | Build                                                                   | Done when                                                                                            | Status  |
| ------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------- |
| **M0** | Repo, tooling, CI, demo page with fake `hass`, Docker test setup        | CI is green and the integration loads in the test Home Assistant                                     | done    |
| **M1** | Plan format, geometry core, storage, websocket API                      | Demo plan saves and reloads; core and Python tests pass                                              | done    |
| **M2** | 2D view with live states and control                                    | A light toggled in the plan changes in Home Assistant, and the other way round                       | done    |
| **M3** | 2D editor                                                               | Trace a picture or a PDF page, draw 3 rooms with doors, place lights and save. **Stop for feedback** | done    |
| **M4** | PDF and DXF import with review screen                                   | All sample files import or fail with a clear message, and one real plan works. **Stop for feedback** | done    |
| **M5** | 3D view and the 2D/3D switch                                            | The same plan shows in both views, live, and idle rendering stops                                    | done    |
| **M6** | Room panel, all device types, card editor, polish                       | Everything for v0.1 is ticked, or listed honestly as missing. **Stop for feedback**                  | done    |
| **M7** | README, release workflow, privacy scan, go public after an explicit yes | Installable with Marketplace > Add from link                                                         | done    |
| **M8** | More features, one at a time, from v0.2.0                               | Each ships in its own release                                                                        | running |

## Decisions taken along the way

- **Home Assistant 2026.12 is the oldest supported version**, since 0.8.0. It has the Marketplace, it loads cards only
  when its own list of elements is ready, and it uses `probatio` for schemas. Before, each of these needed a second way.
- **Tests use `pytest-homeassistant`**, which Home Assistant publishes itself.
- **No `categories` in the manifest.** They are optional, and none of them is about floor plans or dashboards.
- **Icon and banner** are the exo logo as a small house: the letters are the walls. `npm run brand` builds it with
  three.js and draws it with soft light (`scripts/brand/`), so nothing in it comes from somebody else.
- **The name.** Until shortly before the first release the project was called Planhaus. Old commits have that
  name, and the demo page still finds plans that were saved under it.
- **The built frontend is not committed.** CI and the release workflow build it. The
  Marketplace installs `exo_floor_planner.zip` from a release, which contains it.
- **oxlint instead of ESLint**, because `typescript-eslint` does not support TypeScript 7 yet.
- **Dashboard resource**: Home Assistant loads its list of resources only when somebody asks for it. We always ask
  first, because ours would be added twice otherwise. There is a test for this.
- **Moving a wall moves its whole straight line.** A long wall is stored in pieces, because others
  end on it. Moving only one piece would bend the rooms next to it.
- **The scale of a picture comes from two taps on it.** A drawing knows its size: from the unit in a DXF
  file, or from a text like "1:50" in a PDF. Without both, the import tries the usual scales and takes
  the one where doors are as wide as doors are. In every case the user has to say that the size is right.
- **The check after an import is the normal editor.** The found floors are open in it like a draft,
  together with the rest of the plan, so every tool, undo and the inspector work there. The plan itself
  only changes when the user says yes, in one step.
- **The panel of the editor is made of boxes** (`editor/section.ts`). A new setting goes into one of them, never loose
  below the title. Which ones are open belongs to the browser (`sections` in `data/device-settings.ts`), not to the plan.
- **Two looks for the menus** (`ui/menus.ts`). A window has a `Menus` controller, which gives it the attribute `modern`. The
  classic styles stay as they are, and everything new is written with `:host([modern])`, so nobody changes one look
  by changing the other. The colours need `!important`, because a theme writes its own ones on the element. The choice belongs to the
  device. `data-menus` on the card wins.
- **"Everything off" is a short list of what it may touch** (`canTurnOff` in `core/room-groups.ts`), not a list of
  exceptions. Something new is left alone until somebody adds it.
- **Our own small DXF reader**, because `dxf-parser` does not read hatches. Ours reads what a floor plan
  needs and stops at 300,000 lines.
- **DXF files are read and walls are found in a web worker**, so the page never freezes, and stopping works
  at any time. It ends by itself after 60 seconds.
- **PDF files have no layers.** Lines that look the same count as one layer, and the import tries which
  of them make closed rooms with names.
- **Own 3D models are pieces of the type `own_model`.** The editor reads the file once and keeps its shape as a few flat layers
  in the plan (`core/model-shape.ts`), so 2D and all lists never need the file. The 3D view shows these layers as a block until the
  file is there (`view3d/own-models.ts`, `view3d/gltf.ts`; the reader is a chunk of its own). The server checks every file
  itself (`glb.py`): nothing may point to another file or address.
- **Solar modules rest, their light moves.** `core/solar.ts` fills the slopes of a roof with modules. `view3d/live-solar.ts` lets
  them glow in 12 steps, and draws the light that runs over them on a canvas of its own, so the house is not drawn again.
- **What there is to do is a tag, not a device.** `core/chores.ts` reads calendars, dates, numbers and timers, and
  `view/plan-view.ts` looks again at every full minute while a floor has such furniture. Only a new text is drawn.
- **Screens are painted on a canvas.** `core/screens.ts` says what a screen shows and until when, and `view3d/screen-pictures.ts`
  paints it and draws the plan once more. Between two pictures, 3D stands still. There is one timer for all cameras and
  doorbells, and none while nobody sees the plan.
- **An open room with several names is not divided automatically.** Nobody can know where the kitchen ends.
  The review lists it, and two taps divide it. The taps do not have to be exact, because people tap on what they see:
  the line goes on to the next wall, and starts at the end of a wall that is near (`core/divide.ts`).
- **Unsaved work is kept in the browser** until it is saved or thrown away, because Home Assistant
  lets a user leave a page without asking.
- **Custom pages have no height in Home Assistant** (`height: 100%` is nothing). The page uses the
  window height. A test in the real Home Assistant checks it.

- **Lamps in 3D shine from a small picture, not from light sources.** The plan suggested 8 real lights
  for the most important lamps. Real lights go through walls, and each one costs time on every pixel. Now every
  floor has one picture of its lamp light, painted with the same light areas as in 2D. Walls, floors and
  furniture read it. Light stops at walls and closed doors, and 50 lamps cost as much as one.
- **Walls are lowered in the shader.** Each wall has a number, and a list says how high it is drawn. So
  nothing has to be built again while the camera turns. The same list says how clear a wall is: in most themes, walls
  in front turn into glass and keep their height. They are drawn by a second mesh with the same shape.
- **Fences, hedges and gates outside go down like walls.** They are furniture, but `core/cutaway.ts` treats them as walls
  of the garden: they are in the way when the middle of the house, or of what they enclose, is behind them. Walls without
  a room on either side follow the same rule.
- **3D looks the same when Home Assistant is light or dark.** Day and night come from the sun, or from the theme.
- **Most themes draw their light** instead of calculating it (`Shade` in `core/themes.ts`): sides are darker than tops,
  and everything is darker near the floor. Recoloured themes start from the colours of the neon theme; a formula turns
  their brightness into two other colours. Both come from NeonPlan 3D (see `THIRD_PARTY_NOTICES.md`).
- **2D stays the standard.** A card shows 3D with `view: 3d` or `view: auto`, or when somebody presses the
  button. That choice is remembered on the device.
- **A door without a sensor** stands open inside the home, as on a paper plan, and is closed when it leads outside.

- **Version 2 of the plan format** only adds `thresholds`. It is a new version so that a browser page that
  is still open from before an update can not save the plan and lose them.
- **The list of a room** shows what is on the plan in this room, and from its area only what one can control.
  An area often has a hundred sensors. Everything that has no small control opens the dialog of Home Assistant.
- **Two taps show everything**, so a single tap on a room waits a third of a second. Lamps react at once.
- **One alarm for each plan**, chosen in the editor, so its shield is on every card and also on a wall tablet
  without buttons. Alarmo has a panel for each area: the window switches between them.
- **A typed code is the answer to "Are you sure?"** Without a code, the alarm asks first. The code is only in the
  memory of the page, and is gone as soon as it was sent or the window closes.
- **The form of the card is our own**, not `ha-form`, because floors and rooms are only known after asking the
  server, and `ha-form` is not a public part of Home Assistant.

## What v0.1 can do

Everything under "Must have for v0.1" is there. Where it differs from the first idea:

| Wish                                             | What it is now                                                                                                                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 8 real lights in 3D for the most important lamps | A picture of the lamp light for each floor: any number of lamps, and light stops at walls                                                                                       |
| Kiosk mode                                       | Hides all buttons and goes back to the start after two minutes. Full screen and dimming at night come with v0.2 as planned                                                      |
| Small controls for all devices                   | Lamps, switches, fans, blinds, valves, thermostats, locks, players, vacuums, mowers, scenes and scripts. Cameras, alarms, persons and sensors open the dialog of Home Assistant |
| Camera position on the card                      | Direction and tilt. How close the camera is always fits the screen                                                                                                              |

Not tested, because there was no way to: a real old wall tablet, the app of Home Assistant on a phone, and
3D on a real graphics chip.

## How the 3D view works

`frontend/src/view3d/`, loaded only when somebody opens it:

- `core/camera.ts`, `core/cutaway.ts`, `core/sun.ts`: where the camera is, which walls are in the way, day and
  night. Without three.js, so they are tested directly.
- `mesh-builder.ts`: collects everything that does not move into one mesh. A floor is about 13 draw calls.
- `floor-model.ts`: one floor, from the same `floorGeometry` as in 2D. Doors, sashes and blinds are built
  again only while they move.
- `lamp-map.ts`, `ground.ts`, `materials.ts`: light, floor patterns, soft shadows.
- `scene.ts`: draws only when something changed. Uses less when frames are slow: first fewer pixels and
  smaller shadows, then no shadows. Gives everything back to the browser when the card goes away.
- `exo-floor-planner-view-3d.ts`: the element. Buttons of devices, taps and names come from `view/plan-view.ts`,
  which the 2D view uses as well.

## How the alarm works

- `core/alarm.ts` reads the state of any `alarm_control_panel`, and turns its old states into events. Alarmo tells
  more in its attributes: `open_sensors`, `bypassed_sensors`, `delay`, `arm_mode`, `changed_by`.
- `data/alarm.ts` asks Home Assistant: the history for the past, the logbook for who pressed the button when nobody
  typed a code, and Alarmo for its panels and sensors (`alarmo/entities`, `alarmo/sensors`). No admin is needed.
- Home Assistant writes its history every few seconds. Until then, the window adds what it saw itself.
- "Show route" looks at the sensors of the alarm from one minute before it until it was over, but not
  before it was armed. The same sensor keeps its number.
- Alarmo does not say so when a code is wrong. When nothing changed after a moment, the window asks if the code
  was right.
- `core/locate.ts` finds the place of a sensor: device, door, window, furniture, motion sensor of a camera, or
  else the room of its area.
- Tested with Alarmo 1.10.20 and with the manual alarm of Home Assistant.

## How the energy works

- `data/energy.ts` reads the energy settings of Home Assistant (`energy/get_prefs`, no admin needed) and completes
  them: the sensor for the power often belongs to the same device as the counter. For the grid and a battery it is
  never guessed, because nobody can know if a value above 0 means charging or the opposite.
- `core/energy.ts` calculates: what the home uses, what is left over, and which part comes from which source. If one
  source does not answer, the sum is unknown, and it says so.
- `energy/questions.ts` finds the place of everything: its own entity on the plan, anything else of the same device,
  typical furniture (inverter, battery), or the room of its area.
- `core/cables.ts` finds the shortest way along the walls from the fuse box. Sources without a place stand outside.
- `energy/stream.ts` moves small bits of energy, `flow-painter.ts` draws them on one canvas over the plan. Neither the
  2D plan nor the 3D scene is drawn again for that. Tests check it.
- A meter can tell something new many times per second. `ViewSwitch.follow` gives this only to the energy, at most once
  per second, and the card is not drawn again.
- The three colours are not the ones of Home Assistant. Those look the same to many people who do not see all colours.
- The numbers for some days come from the statistics of Home Assistant.

## How the security view works

- `core/sights.ts` knows what one camera or motion sensor sees. A camera looks through glass, a motion sensor does not,
  because glass stops the warmth of a person. `core/coverage.ts` puts them together: how much of a room is seen, with
  points all over it, and which doors a camera sees. The card only loads `core/security.ts`, for the warnings.
- Equipment that is not bought yet is an ordinary device with a made-up entity (`core/planned.ts`).
- `view/layer-view.ts` is the base of the installation and the security view: a button, a layer on the plan and a window,
  loaded when somebody opens it.
- Which sensors the alarm uses in which mode comes from Alarmo (`alarmo/sensors`, `alarmo/areas`). No admin is needed.
- `view/warning-view.ts` looks at all states, at most four times per second, and draws the plan again only when a warning
  changes. Water only counts for sensors on the plan: a flower pot can be "wet" as well.

## How the heat maps work

- `core/heat.ts` knows the maps, the scales and the colours. Both views, the legend and the list ask it, so a room has
  the same colour everywhere. Temperature, differences, humidity and energy for the size have two colours with grey in
  the middle. CO₂ and power have one colour that gets stronger. Air quality has four steps, always with a word.
- `data/room-sensors.ts` finds the sensors of each room: chosen in the plan (`room.sensors`), then the ones that the area
  names itself in Home Assistant, then what stands in the room, then the other sensors of the area. Devices that get warm
  themselves do not count, and thermostats only without another sensor.
- Power and energy: the devices from the energy settings, and other devices that measure something. Each of them once,
  and never the sun, the grid, a battery or the meter of the home. What is inside of another counter is taken out.
- Energy for the size compares kWh/m² with the average of all rooms that have a counter. The colours end at a quarter
  of it and at four times as much.
- `view/heat-view.ts` is told every new state. It draws at most about once per second, and only when a colour or a
  text changes. Power is rounded for that.
- No value is no colour: hatched in 2D, grey in 3D, and with the reason next to the name.

## How people in rooms work

- `core/people.ts` decides where somebody is, and what the sensors of a room noticed together. A room sensor only counts
  while the person is at home, or while nobody knows. Two rooms with the same name and no area: nobody is shown there.
- `data/room-presence.ts` finds the sensors of each room (chosen in `room.sensors.presence`, on the plan, in the area)
  and everybody with their settings from `plan.people`. A person without settings is not in that list. The room sensor
  is only found by itself when it is part of the same device as a tracker of this person.
- `people/people-layer.ts` lies on top of both views, like the energy. It moves with the plan without drawing it again,
  and looks for space next to the devices.
- The history is loaded once, and what happens later comes from the live states. A sensor that did not answer is
  striped, so it does not look like an empty room.
- **Not tested with real Bermuda or ESPresense devices**, only with sensors that look like theirs.
- Every icon is an own module (`singleIcons` in `vite.config.ts`), or the card would load the icons of all windows.

## How cabinets get other doors and other colours

- `core/furniture/fronts.ts` puts the chosen number of doors and drawers into the front that a piece has. Its size,
  its tones and its kind of door stay. `FRONTS` lists the pieces where this makes sense.
- `core/furniture/roles.ts` finds out what is the top, the body or a leg, from where a part is. A piece can also say it
  itself with `as("top", …)`, for example when it has several tops.
- `core/piece-doors.ts` keeps the sensors at their doors when the number changes.
- Both views and the lists take the colour of a part from `pieceColor` in `core/themes.ts`.

## How textures turn

A finish has two keys: `key` with the angle, for the patterns in 2D, and `picture` without it, so 3D draws every texture
only once. In 3D, floors turn in their UVs and walls in the shader (`WallPicture.turn`). On a wall, `y` goes up, so the
angle is the other way round there.

## How furniture becomes a button

- `core/piece-buttons.ts` finds every piece whose `entity` is something that a tap switches (`defaultTap`). It makes a
  `Device` for it that is not in the plan, so that tap, hold and names work as for an icon. If the entity has an icon,
  its own actions count.
- `litParts` is what of a piece shines. Every piece in the groups `lamps` and `outdoor_lamps` (`furniture/lamps.ts`) is a
  lamp. What shines has the tone `shade`; others need a line in `BRIGHT`. Without such a part, a line around the piece
  glows.
- `lampsOf` puts the light on the floor where the lamp is, but only when no icon for it is shown. A lamp on a `switch`
  gives light as well, a coffee machine does not.
- **How far and how strong**: a light reaches to the corners of its room, at least 5 metres. Lamps in `SMALL_LIGHTS` have
  their own reach. `light` of a device or a piece is what somebody has chosen, in percent; `fades` turns it into the
  strength from the middle to the edge, for 2D and 3D. More than 100 brings light to dark corners, and is never more than
  full light close to the lamp.
- **Nothing burns out in 3D**: the light of lamps is added up to a little more than the own colour of a thing
  (`FRAGMENT_LIGHT` in `materials.ts`). Lamps that overlap are mixed with `screen`, so together they stay below full light.
- In the editor lamps are off, except the one that is selected (`trialOf`).
- A tap goes to what is exactly there: first icons, then the outline of a piece on the screen, then what is close
  (`targetAt` in `view/plan-view.ts`). The buttons `[data-piece]` are for the keyboard, screen readers and the mouse.

## How presets work

- `plan.presets` are looks with a name. `core/presets.ts` decides which one counts: the choice of this device, or the first
  that fits by itself (alarm, entity, nobody at home, time, night, day).
- `view/preset-view.ts` puts it over the settings of the card or the page (`dress` in `view/view-switch.ts`). Nothing else
  knows presets. What is not set in a preset stays as it is.
- A layer of a preset is **pinned** (`view/layer-view.ts`): it is on the plan without its window. Then a tap goes through
  it to rooms and devices, unless it hits something of the layer, which opens the window.
- **A preset that appears by itself never starts anything.** Several tablets show the same plan, and each of them would do
  it. `scene.turn_on` and `script.turn_on` are only called after a tap. Scripts always ask, because nobody can see
  what is in them. Scenes ask when `isRisky` finds a lock, a gate or an alarm in them.
- Times count in the time zone of the home, not of the browser (`data/home-time.ts`).

## How media players work

- `core/media.ts` decides what a player plays, and which buttons it understands (`supported_features`). Titles that are
  left over while it is off or idle are ignored.
- `shownDevices(floor)` are the devices of a floor, and the players that are only linked to furniture. The views use it.
  The editor shows both as well, and planned devices. A tap on a linked one selects its furniture.
- `core/apps.ts` knows apps by their id and their name: a readable name, a colour and a logo. The drawings are in
  `view/app-logos.ts` (Simple Icons, CC0) and load once, when the first one is needed. A new app needs one line there.
- What plays is shown at every size, at least 28 pixels high (`.playing`). `besides()` in `core/labels.ts` moves it to the
  side or by one row when it would hide other devices. In the editor it stays at its place and gets small from far away.
- `media/player-cards.ts` are the cards on the plan. They lie next to the stage and not in it, because the stage takes
  every touch to move the plan. `core/player-cards.ts` decides who gets one and where, on every frame. The view tells the
  layer where the devices are (`choose`, then `place`). It follows new states itself, without drawing the plan again.
- `media/media-panel.ts` counts the seconds itself. Home Assistant only tells the position when something changes.
- **Tested with invented players**, not with real televisions or speakers.

## How the electrical installation works

- `plan.circuits` are the breakers. A socket, switch or lamp (`floor.wiring`) names its breaker, and a breaker names its
  devices of Home Assistant (`entities`), because a device can be on the plan or not. One device has one breaker.
- `core/wiring.ts` makes one list of both (`wiringItems`), and the cables: along the walls to the fuse box, with the same
  way finding as the energy (`core/cables.ts`). They are a drawing, not the truth, and the window says so.
- What is deleted leaves no hole: without its breaker, a point has none, and a switch ignores lamps that are gone.
- `wiring/wiring-layer.ts` lies on top of both views. Cables on the same wall get a lane each, so all colours are seen.
- Eight colours repeat with more breakers. So the number is always there too.
- The layer never switches anything. While it is open, the buttons of the devices are not there.

## How the import finds walls

`frontend/src/core/import/`, all without a browser, so tests can run it directly:

1. `drawing.ts`: DXF and PDF become the same list of shapes with layers. `y` is turned around here, once.
2. `roles.ts`, `choose-layers.ts`: what a layer is, by its name in several languages or by trying.
3. `parts.ts`: separate drawings on one sheet, for example two floors.
4. `strips.ts`: two lines next to each other, or the inside of a closed outline, are a piece of wall.
5. `chains.ts`, `openings.ts`: pieces in one line become one wall. What is drawn in the gap between them
   tells if it is a door (with its hinge and direction), a window or a passage. Otherwise it is a question.
6. `../rooms.ts`: areas with walls all around are rooms. `names.ts` finds their names.
7. `furniture/`: pieces of the catalogue, see below.
8. `place.ts`, `review.ts`: into the plan, on top of the floor below, and what a person should look at.

`scripts/make-samples.ts` draws an invented flat into files of many different kinds. The tests compare every
wall, door and window with that flat: 1 cm for DXF, 2 cm for PDF.

### Furniture in a drawing

- **Blocks** of a DXF often have a name. `names.ts` knows words for furniture in several languages, and the size
  decides which piece it is: a sofa of 1.5 m is a two-seater. A block with a wrong size counts as loose lines.
- **Loose lines** are recognised by their shape: four rings in a box are a hob, an oval next to a small box is a toilet,
  many lines with the same distance are stairs. A counter becomes a row of cupboards with its sink and its hob. Where
  a counter or a shower is drawn only by its front, the walls are the other sides.
- **Letters** like "DW" only count in a box that is as large as a machine.
- A **PDF** has no names for its lines. When there is a toilet, a basin or a hob among the lines with the same look, all
  of these lines count as furniture. Otherwise only stairs and hobs are found.
- Boxes of the right size become a **guess**, and the check asks about each of them. Outside of the walls, only trees,
  plants and cars are taken over.
- Every shape is used once, so the order in `furniture/index.ts` matters: first what is certain, at last the guesses.

## Holes in floors

`holes` of a floor are outlines without walls. `core/stairwell.ts` knows which shape stairs need, and an import uses it
for stairs that a drawing repeats on the next floor. `core/geometry/cut.ts` cuts the holes out of the rooms.

In 2D, the floor below is drawn into the hole. In 3D it is a real hole. When only one floor is shown, the one below is
drawn as well, but only on the pixels of the hole: `PlanScene` marks them in the stencil buffer first.

## Fences and gates

A fence is furniture: one piece from corner to corner, as long as its width. So a plan needs no new kind of thing for it,
and every fence can be copied, coloured and searched for. `core/fences.ts` knows which pieces belong together, because
their ends touch: it moves a corner of two pieces at once, sets a gate into a fence and closes the gap when a gate is
deleted. A gate has doors with sensors, like a wardrobe.

## Furniture

Each type is a function that gives parts (boxes, round shapes, balls) for a size, in `core/furniture/`. The 2D view draws
them from above, the 3D view builds them, and the list draws its small pictures from them. A new type needs a name and
search words in `editor.en.json` and an entry in `PLAN_FORMAT.md`. A test checks that it stays within its size.

Roofs outside (`furniture/roofs.ts`) must not hide what stands below them, so their parts are `clear`: half see-through in
both views. The cloth of an awning is a door of the kind `roll` or `fold` (`furniture/rolled.ts`): its motor (`cover`) tells how far it is out, and without
a motor it stays out.

## Sun, weather and roofs

`core/sun.ts` has the light, `core/weather.ts` what the weather does to it, `core/sunshine.ts` the light through windows and
the shadow in 2D. Rain, snow and fog are pictures that CSS moves in front of the canvas, so 3D draws nothing new for them.

`core/roof.ts` covers the rooms without another floor above with rectangles that go through the whole house. Each has a roof
of its own, and where two of them cross there is a valley. Without outer walls, a roof stands on the floor, and an attic
where nothing is drawn has the shape of the floor below. `floorUnder` leaves out what would stick out of the roof. "House exterior" is one of the `FLOOR_MODES` of the 3D view:
everything inside is hidden (`showsInside`), and it goes back to the rooms when somebody wants to see something in them, for
example a pin or a heat map.

## The tablet on the wall

`card/dimmer.ts` puts a dark layer over the card at night (`core/night.ts` says when). That layer also catches the touch that
wakes it, so that nobody presses a lamp by accident. Full screen is a fixed box below the windows of Home Assistant, not
the full screen of the browser, because that would need a touch first.

## What moves on the plan

`core/travel.ts` knows where a robot or a car is. The place of a robot depends only on the time, so every screen shows the
same, and nothing has to be stored. `view/plan-view.ts` moves them about 16 times in a second, only while one drives, and not
at all for people who do not like motion. The 3D view moves only the corners of that piece.

## How to publish a version

**A new version number on `main` is a release.** Nobody has to press a button any more, so everything has to be tested
before that commit is pushed. Everybody who has installed Exo Floor Planner is offered the update.

1. Finish and push the changes without touching the version. Wait until CI is green.
2. Put the same new version into `manifest.json`, `package.json` and `package-lock.json`, and write what is new
   under that version in `CHANGELOG.md`. People read these notes before they update.
3. Commit and push that. The workflow "Release" sees that there is no tag for this version, runs all checks again,
   builds, and publishes it with `exo_floor_planner.zip` and the notes from `CHANGELOG.md`. That takes about ten minutes.

When a check fails, nothing is published. The next push to `main` tries again. A version like `1.3.0-beta.1` becomes a
pre-release. A push without a new version publishes nothing.

A tag (`git tag v1.2.3 && git push origin v1.2.3`) and **Releases > Draft a new release** on GitHub still work.

Everybody can install the newest release with "Add from link".
Being listed in the Marketplace for everyone is a separate step, which only the owner can take: a pull request
to [hacs/default](https://github.com/hacs/default). The
[guide](https://contributors.home-assistant.io/marketplace/guides/catalog/) lists what is needed.

**Since 0.11.0 this is not possible:** the catalog only takes licences that the Open Source Initiative approves, and the
PolyForm Noncommercial License is not one of them. Installing from the link works with any licence.

## Finding and swiping

- `core/find.ts` lists every room and device with its place. An entity is there once, also when a door and a button have it.
- `view/find-view.ts` is the button and the ring, `find/` the window, which only loads when somebody opens it.
- `news/` ("Activity") uses the same button and ring. `core/news.ts` turns the history of Home Assistant into news,
  `data/news.ts` asks for it. Nothing is stored: every opening asks again.
- `data/favourites.ts` keeps the stars with `frontend/set_user_data`, so Home Assistant has them for each user. When that
  does not answer, the device remembers them.
- `Swipe` in `view/taps.ts` gives one finger to the lamp under it, for both views. It only starts on a light that can be
  dimmed, when the finger moves more to the side than up. Home Assistant hears about the end only.
- `room-double-tapped` is cancelled by `ViewSwitch` when the room has lights. Otherwise the view shows everything.

## Who sees what

- `rights.py` decides. `plan/get` answers with the plan as this person may see it, and with `access`: what is missing. An
  entity that is hidden in one place is taken out everywhere. News about a plan only go to people who can open it.
- `keep_rights` puts the present rights back when an editor without administrator rights saves, and when an older version comes
  back. `core/rights.ts` does the same in the editor.
- `data/rights.ts` takes the hidden entities out of `hass`, so that no list, search or panel has to think of it. Everything
  that asks Home Assistant for another list (energy, Alarmo) uses `isHidden`.
- The demo page has a short copy in `preview/fake-ha/fake-rights.ts`. `?user=visitor` is somebody without rights.
- The limit: Home Assistant has no rights for single entities in its own pages. The README says so.

## The repository is public

It is public since 30 December 2026. On that day, all files and the whole history were searched for personal data: names,
addresses, tokens, places, and the words and sizes of the real plan that was used for testing. Nothing was found.

The check "Marketplace rules" on `main` needs a description and topics on GitHub. Only the owner can set them.

Adding and installing it with the Marketplace button was tried with Home Assistant 2026.12 and an imitation of the
GitHub API, also over a version that was copied by hand.

## Known limits

- Walls are straight. Curved and sloping walls are not planned for v0.1. Curved walls in a drawing
  are left out.
- Moving a whole room also moves the corners that it shares with its neighbours. To take a room away
  from its neighbours, cut it (Ctrl+X) and paste it (Ctrl+V).
- Furniture of a drawing is recognised by rules. Rounded sofas, wardrobes behind a single line and other unusual
  shapes are missing. Keep the drawing as a picture to place them on top.
- Walls can not be found in scans and photos. They can be used as a picture to trace.
- Binary DXF files and DWG files can not be read. Both get a message that says what to do.
- Two walls in one line with a different thickness share their middle line, so one face can be off
  by half of the difference.
- 3D was only run with a processor as graphics chip, because the test computer has no other. Speed on
  a real old wall tablet still has to be tried.
- In 3D, things in front of a full wall are shown through it: their buttons are always visible.
