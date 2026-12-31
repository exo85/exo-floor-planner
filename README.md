# Exo Floor Planner

![The exo logo as a small house: its letters are the walls, with furniture and lamps in the rooms](docs/images/banner.webp)

Draw your home once, inside Home Assistant. See the same plan live in **2D** or in **3D**, and switch with one button. No Blender, no Sweet Home 3D, no YAML.

**Do you like it?** You can support the project with a [donation on PayPal](https://paypal.me/exo85). Thank you!

| 2D                                                                                      | 3D                                                                          |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![The plan of an invented house in 2D, with lamps and values](docs/images/plan-2d.webp) | ![The same house in 3D, with walls and furniture](docs/images/plan-3d.webp) |

- **Live**: lamps shine in their colour and stop at walls. Doors, windows and blinds move with their sensors, and so do the doors of a fridge, a wardrobe or a mailbox. Day and night follow the sun.
- **One plan**: change a wall once, and both views have it.
- **Inside and outside**: 855 pieces of furniture, 100 of them lamps, textures for floors and walls, awnings that open and roll up, and a garden with terrace, pool, paths, driveway, fences with gates, and balconies with railing, door and posts.
- **Walk through it**: stand in your rooms at eye level, go through the doors, up the stairs and out into the garden, and switch the lamps on the way.
- **More than one floor**: stairs have a real hole in the floor above, and furniture can move from one floor to another.
- **As it is built**: windows and doors with up to six wings that turn, tilt or are fixed, each with its own sensor, roof windows that lie in the slope, an attic ladder that comes down when its hatch opens, stairs with your number of steps and your railing, and a kitchen from single units, also around corners. In metres, or in feet and inches.
- **Your own 3D models**: drop a `.glb` file on the plan, and it stands there in 2D and 3D.
- **Your look**: own colours for walls and floors, for the background and the outline of every button, on or off, and for the top, the sides, the fronts and the handles of furniture. Textures can be turned, and cabinets have as many doors and drawers as yours. 14 themes, from a neon sign to a blueprint or an evening at home, and another one for the night.
- **Import a PDF or DXF plan**: walls, doors, windows, rooms, names and much of the furniture are found for you. You check them before anything is saved.
- **Cameras**: see where they look and what they see, on the plan and in the list of a room. Red while something moves.
- **Alarm system**: arm and disarm on the plan, and see what is open. When it goes off, you see where. With [Alarmo](https://github.com/nielsfaber/alarmo) or any other alarm of Home Assistant.
- **Energy**: see the electricity run through your home, along the walls like real cables. Every dot has the colour of its source: sun, battery or grid. With what each device and room uses, now and in the last days. In 3D, a card floats above each device, and solar modules glow with what the sun gives.
- **Heat maps**: every room in one colour for its temperature, humidity, CO₂, air quality or power. Also find the rooms that use too much energy for their size.
- **People in rooms**: who is in which room, which rooms are in use, when somebody was there last, and the last 24 hours.
- **Media players**: what plays, with cover, pause, next and volume, next to the television or speaker on your plan. Tap it for source, position and more.
- **Pictures on screens**: in 3D, the TV shows what it plays, and the camera at the door when somebody rings.
- **Household routines**: when bins go out, post in the letterbox, thirsty plants, and how long the washing machine still needs.
- **Robot vacuum and car**: the robot drives through the room that it cleans, and the car is gone while it is away.
- **Electrical installation**: which breaker feeds which sockets, lamps and devices, which switch turns on which lamp, and where the network sockets are.
- **Security**: what your cameras and motion sensors see, what two of them see, and the blind spots. Which doors and windows are open, what sets off the alarm in each mode, and which rooms have no smoke detector. Try out a camera on the plan before you buy it.
- **Several values in one button**, also on furniture: that the washing machine is on, what it needs right now, and what it used this month.
- **Day, night or automatic light**: the rooms can stay bright when it is dark outside.
- **Presets**: a look with a name, for example Night, Away or Security. It can start a scene, and appear by itself at the right moment.
- **Warnings**: smoke, gas and water at once, and open windows when nobody is at home, when the alarm is on, or when it rains.
- **Tap to control**: tap a lamp to switch it, or a room to see all of its devices. Locks, gates, garage doors and the alarm always ask first.
- **Quick**: find any device or room and see where it is, dim a lamp with a swipe, and turn off all lights of a room with two quick taps.
- **For phones, wall tablets and computers**, light and dark.

![The energy of the house in 3D: the sun feeds the dishwasher and the heat pump, fills the battery, and the rest goes back to the grid](docs/images/energy.webp)

![A heat map of the ground floor: the kitchen is warm, the garage is cold, and next to it is the list of all rooms](docs/images/heat.webp)

![People in their rooms, with their letters on the plan, and next to it the last 24 hours of every room](docs/images/people.webp)

![A television and a speaker in 3D, each with a card that shows what it plays, with buttons and volume](docs/images/media.webp)

![The electrical installation of the ground floor: cables in the colours of their breakers, and next to it the list of all breakers](docs/images/wiring.webp)

![What two cameras and a motion sensor see on the ground floor, with stripes where nobody looks, and next to it how much of every room is seen](docs/images/security.webp)

![The house with its garden, terrace, pool and driveway in 3D](docs/images/garden.webp)

![A kitchen in 3D with green fronts, golden handles, a dark top, and drawers left of a door](docs/images/kitchen.webp)

![Six of the themes: neon, synthwave, blueprint, evening, architect's model, wood and paper](docs/images/themes.webp)

![What two cameras see: the garage, and the front door, where something moves](docs/images/cameras.webp)

![The house at night in 3D](docs/images/night.webp)

| The alarm goes off                                                                            | What happened that night                                                                                          |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| ![The plan with a red frame, and a ring around the open terrace door](docs/images/alarm.webp) | ![The history of the alarm, with the way through the home as numbers on the plan](docs/images/alarm-history.webp) |

The house in all pictures is invented.

<!-- ha-marketplace:exclude-start -->

## Install

You need Home Assistant 2026.12 or newer.

### With the Marketplace

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=exo85&repository=exo-floor-planner&category=integration)

1. Press the button above. Or go to **Settings > Marketplace**, choose **Add from link**, and paste `https://github.com/exo85/exo-floor-planner`. The first time, Home Assistant asks you to connect GitHub.
2. Choose **Add**, and then **Install**.
3. If Home Assistant asks for a restart, restart it.

You find new versions under **Settings > Updates**. All of this also works if you installed it by hand before. Your plans stay.

### By hand

1. Download `exo_floor_planner.zip` from the [newest release](https://github.com/exo85/exo-floor-planner/releases/latest).
2. In the folder `custom_components` of your Home Assistant, make a folder `exo_floor_planner`. It is next to `configuration.yaml`; if there is no `custom_components` yet, make it as well.
3. Unpack the file **into the folder `exo_floor_planner`**. There is no folder inside of the file, so everything in it belongs there. This file must exist afterwards: `custom_components/exo_floor_planner/manifest.json`.
4. Restart Home Assistant.

For a new version, do the same, and replace what is there. Your plans are stored in another place. If the files are in the wrong folder, Home Assistant tells you so under **Settings > System > Repairs**.

<!-- ha-marketplace:exclude-end -->

## Quick start

1. Go to **Settings > Devices & services > Add integration** and choose **Exo Floor Planner**. There is nothing to fill in.
2. Open **Exo Floor Planner** in the sidebar. Choose **Start drawing**, or **Import a floor plan** if you have a PDF, a DXF file, a picture or a home from Sweet Home 3D.
3. Draw your rooms, then add doors, windows, furniture and the garden. For an imported plan: check the size, look at the marked places, and press **Use this plan**.
4. Choose **Devices** and place your lamps, sensors and other devices. Then press **Save**.
5. Edit a dashboard, add the card **Exo Floor Planner**, and press **3D**.

| The editor, with a live 3D view                                   | An imported DXF file, before it is saved                                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| ![The editor with the plan in 2D and 3D](docs/images/editor.webp) | ![The import shows the found walls, doors, windows and rooms on top of the drawing](docs/images/import.webp) |

Administrators, and the people they choose, can change a plan. Everybody who can see the dashboard can use the card, unless [an administrator hides something](#who-sees-and-edits-what).

### Which files can be imported?

| File                       | What you get                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| DXF (text)                 | Walls, doors, windows, rooms, names and furniture                                                |
| PDF from a drawing program | The same                                                                                         |
| Scan, photo, scanned PDF   | A picture with the right scale, to draw on top of it                                             |
| Sweet Home 3D (`.sh3d`)    | A new plan with all floors, walls, rooms, doors, windows and most of the furniture               |
| DWG, binary DXF            | Not possible. Save the drawing as a text DXF first, for example with the free ODA File Converter |

## Options of the card

The form in the dashboard editor has all of them. As text:

```yaml
type: custom:exo-floor-planner-card
plan: 0123456789abcdef # which plan, when there are several
floor: floor1 # the floor that is shown first
rooms: [r1, r2] # only these rooms of that floor
view: auto # 2d (standard), 3d, or auto: 3D, but 2D on weak devices
camera: { azimuth: -30, polar: 50 } # where to look from in 3D, in degrees
theme: neon # another look for this card: home, neon, blueprint, day, focus, synthwave, cozy, evening, winter, model, pastel, paper, night or ink
theme_night: night # and another one while the sun is down
daytime: auto # the light follows the sun. Or always day, or always night
menus: modern # the look of the menus: modern or classic. Without it, everybody chooses under Options
surroundings: house # start at the house (standard), with all of the garden (all), or without it (hidden)
show_view_toggle: true # the button that switches between 2D and 3D
show_room_names: true
show_devices: true
show_room_panel: true # tapping a room opens its devices
show_alarm: true # the shield of the alarm, if your plan has one
energy: button # the energy behind a button (standard), on the plan always, or hidden
heatmap: button # heat maps behind a button (standard), hidden, or the one to start with: temperature, difference, humidity, co2, air, power or efficiency
people: button # people in the rooms behind a button (standard), on the plan always, or hidden
show_wiring: true # the button of the electrical installation, if your plan has one
show_search: true # the button for "Where is…?"
show_news: true # the button for "What happened"
show_weather: true # the weather with the temperature outside, if your Home Assistant has it
show_security: true # the button for cameras, doors and windows, the alarm and smoke
preset: button # the presets of your plan behind a button (standard), hidden, or the id of the one to start with
show_player_cards: true # what plays, with its buttons, on the plan. Without: only the title
kiosk: false # only the plan, without buttons
full_screen: false # in kiosk mode: above the menu and the header of Home Assistant
night_dimming: 0 # in kiosk mode: how much darker at night, 0 to 95 percent
night_from: "22:00" # the night. Without night_from and night_to: while the sun is down
night_to: "06:30"
```

<img src="docs/images/room.webp" alt="The devices of a room on a phone" width="300">

## A tablet on the wall

Edit the card on your dashboard and tick **Kiosk mode**: only the plan is left, and after two minutes without a touch it goes back to the start. Two more choices appear:

- **Fill the whole screen** covers the menu and the header of Home Assistant. Touch the plan to see the button **Leave full screen** for a few seconds. While you edit the dashboard, the card has its usual size.
- **Darker at night** makes the plan darker while the sun is down, or between two times. The first touch only makes it bright. When the alarm goes off, or with smoke, gas or water, it is always bright. This is a dark layer over the plan: the light behind the screen of the tablet stays as it is.

## Two looks for the menus

![The devices of a room in the modern look, next to the plan](docs/images/menus.webp)

The menus have a **classic** look with the colours of your Home Assistant, and a **modern** one. To switch, open **Options** in the editor and tap **Modern menus**, or use the eye button in 3D. Every device remembers its own choice.

It speaks English, Polish and Swedish: the same language as your Home Assistant, or the one that you choose at **Language**, in the same places.

In the modern look, a room has its devices in parts, with more to change: how warm the white of a lamp is, colours, the position of a blind and the modes of the heating. **Everything off** turns off the lights, fans and players of a room. Plugs, locks, doors, gates, the alarm and the heating stay as they are.

## Presets

![The list of presets next to the plan, with the security view chosen](docs/images/presets.webp)

A preset is a look of your plan with a name. In the editor, tap an empty place next to the house, and open the box **Presets** under **Home**. **Add the ready-made ones** gives you Normal day, Night, Away, Holiday, Security and Energy. Change them as you like, or make your own.

| A preset can            | For example                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| Change the look         | Another theme, 2D or 3D, without the buttons of devices or the names of rooms                            |
| Show one thing more     | A heat map, the energy, people, security, or the electrical installation                                 |
| Start a scene or script | “Good night” of Home Assistant. Scripts, and scenes with a lock, a gate or an alarm, ask first           |
| Appear by itself        | By day, at night, at a time, when nobody is at home, when the alarm is on, or when an entity has a state |

**A preset that appears by itself only changes the picture.** It never starts a scene or a script. For that, make an automation in Home Assistant. If you have a helper for the mode of your home, the plan can follow it: choose **When an entity has a state**.

When you choose a preset yourself, this phone or tablet keeps it until you choose **Automatic** or **Usual look**.

## Your energy on the plan

If you have set up **Energy** in Home Assistant, every plan has a button with a lightning bolt. It tells what your home uses right now. Tap it to see where the energy comes from, where it goes, and what each device and each room uses: now, today, in 7 and in 30 days.

You enter nothing twice. Sun, grid, battery and devices come from the energy settings of Home Assistant. Four things make the picture better:

- **Devices** are shown where their switch or sensor is on the plan. You can also choose a sensor as **Linked device** of a piece of furniture, for example of the wallbox. Otherwise a device is in the room of its area.
- **You say where the power comes in.** Open the editor with nothing selected and look at **Where the power comes in**: place the main fuse box, where all cables start, and the connection from the street. Drag both to where they really are. With several fuse boxes, select one and make it the main one.
- **Sun and battery find their furniture.** The inverter and the battery are in the furniture under **Utility and hall**, solar panels under **Garden**.
- **For the power right now**, Home Assistant needs a sensor in watts. For the sun and for devices, it is often found by itself. For the grid and the battery, choose it in the energy settings of Home Assistant. Without a sensor, you see the average of the last minutes.

A counter that you put on the plan as a device, for example the kilowatt hours of a socket, says which time its number is about. Select it in the editor and choose **What the number counts**: the meter reading, today, this week, this month, this quarter or this year.

For a dashboard that always shows the energy, set **Energy of the home** in the form of the card to **Always on the plan**. Gas and water are not shown yet.

## Heat maps of your rooms

The button with three waves gives every room one colour, in 2D and in 3D. Below the plan, you choose what the colours show:

| Heat map                | What you see                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| Temperature             | Which rooms are cooler or warmer than comfortable                                           |
| Temperature differences | How much warmer or colder each room is than the typical room of your home                   |
| Humidity                | Too dry, or too damp                                                                        |
| CO₂                     | Where it is time to open a window                                                           |
| Air quality             | Fine dust and gases in the air, from good to bad                                            |
| Power right now         | What the measured devices of each room use at this moment                                   |
| Energy for the size     | Kilowatt hours for each square metre, compared with your average: today, in 7 or in 30 days |

**Energy for the size** finds the rooms that use too much. The button with the list shows all rooms of all floors, sorted. Tap a room there to go to it, and to see the sensors that its value comes from.

- **Sensors are found by themselves**: first the ones you placed in a room, then the ones of its area in Home Assistant. For power and energy, also the devices from your energy settings. If one is missing or wrong, tap the room in the editor and open **Sensors of this room**.
- **Hatched rooms** have no sensor, or it does not answer.
- **Only measured devices count.** A room without a single power sensor is hatched, even if it has lamps that are on.
- **Other colours**: without a selected room, open **Colours of the heat maps** in the editor to choose where the colours begin and end.

For a wall tablet that always shows one of them, choose it in the form of the card under **Heat map of the rooms**. Your devices then stay visible.

## People in your rooms

The button with a group of people shows who is where, in 2D and in 3D. The number tells how many are at home. Next to the plan, you see everybody, and all rooms with a sensor: when somebody was noticed last, and a bar for the last 24 hours.

- **Rooms in use** need a sensor for motion, occupancy or presence. It is found by itself: on the plan, or in the area of the room. If it is the wrong one, tap the room in the editor and open **Sensors of this room**.
- **Who is in which room** needs a sensor whose state is the name of a room or an area, such as `Kitchen`. [Bermuda](https://github.com/agittins/bermuda) and [ESPresense](https://espresense.com) make such sensors from the Bluetooth of phones and watches. It is found by itself when it belongs to the same device as the tracker of the person. If not, choose it in the editor: without a selected room, open **People**.
- **Without such a sensor**, a person is "At home, room not known". The plan never guesses.
- **Your own pictures**: also under **People**, choose an icon and a colour, hide somebody, or add a pet with a tracker.
- **The last 24 hours** come from the history of Home Assistant. If you turned it off for a sensor, its room has no bar.

For a wall tablet that always shows everybody, set **People in the rooms** in the form of the card to **Always on the plan**.

## Televisions and speakers

While a media player plays, a small card on the plan shows the cover, the title and the most important buttons. When there is no space for it, you see the title next to the button. Tap it to open its window: play and pause, next, position, volume, source, shuffle and repeat, as far as your player can do that. **More in Home Assistant** opens the usual dialog, for example to browse your music.

There are two ways to put a player on the plan, and one is enough: place it from the list of **Devices**, or tap a television or speaker in the editor and choose the player as its **Linked device**.

Covers are only loaded from your own Home Assistant, never from the internet. When there is none, you see an icon.

## Bins, post, plants and machines

Select a piece in the editor and open the box **Household routines**. A tag next to it then says what there is to do, and is gone when
there is nothing.

- **Bins**: a calendar, a date, or a sensor with the days until they are collected. When one calendar has all bins, choose it
  once and leave the name empty: the tag says what the calendar says.
- **Letterbox**: a sensor or a helper that is on when post is there, or a counter.
- **Plants**: a sensor for the moisture of the soil, and below which percentage the plant is thirsty.
- **Machines**: the time when they are ready, the minutes that are left, or a timer.

## The robot vacuum and the car

- **Robot vacuum**: put a vacuum dock on the plan, link your robot to it, and open the box **The robot and its way**. While it
  cleans, it drives through the room that its sensor names. The way is only an example, because Home Assistant does not say
  where exactly it is. Without a sensor for the room, it stays at its dock, and a tag says that it cleans.
- **Robot mower**: link it to a mower station. It drives on the lawn where the station stands.
- **Car, motorcycle, bicycle and others**: in the box **Is it at home?**, choose a tracker, a sensor or a helper. While it is
  away, it is gone in 3D and pale in 2D. A tag can say how full its battery is.

## Buttons that look the way you want

Select a device in the editor. In the box **Text and icon**, you can write your own text in its button (press Enter for a new line), choose the size of the text and an icon of Home Assistant, and put everything below each other. In **Colours of the button**, there is a background and an outline for on and for off, a second colour for a gradient, and a slider for a see-through background. The values on furniture have the same choices.

To say exactly what stands where, tap **Decide about every line** in the same box. Every line then has its own icon, its own text, its own size, and the values that you tick for it, up to eight lines. A new line starts only where you add one. The arrows move a line up or down, and you can hide the large icon of the device.

## Find and switch quickly

- **Where is…?** The button with the magnifier finds devices and rooms on all floors. Tap one, and the plan shows it with a ring around it. With the star, it becomes a favourite: those are there as soon as you open the search. Everybody has their own, and Home Assistant keeps them for all of your devices.
- **What happened?** The button with the clock lists what doors, locks, the alarm, people and motion sensors did while you were away, or in the last 24 hours or 7 days. Tap a line, and the plan shows the place. Above the list are bins to put out, post, thirsty plants, weak batteries and devices that cannot be reached.
- **Swipe over a lamp** to make it brighter (to the right) or darker (to the left). This also works on a lamp of your furniture, in 2D and in 3D. It needs a light that can be dimmed.
- **Two quick taps on a room** turn all of its lights off, or on when none was on. It is the same list of lights that you see when you tap the room once.

## Walk through your house

![The kitchen of the house at eye level, with a window to the garden](docs/images/walk.webp)

In 3D, press the button with the walking person. You then stand in the room that you tapped before, or else in the largest one.

- **Go:** tap the floor, and you walk there, also through a door. Or hold one of the round arrows at the bottom. On a keyboard, use the arrow keys or W, A, S, D. Two fingers or the mouse wheel also go forwards and backwards.
- **Look around:** drag with a finger or the mouse.
- **Stairs:** go to the stairs, and a button takes you to the next floor.
- **Devices:** tap a lamp to switch it, as always. A long press on a door or a window shows its sensor.
- **Leave:** press the button with the cross, or Esc.

Walls and high furniture stop you. Doors always let you through, even when the real one is closed or locked: walking never opens anything in your home.

## Who sees and edits what

Not everybody in your home has to see everything. Administrators of Home Assistant choose it in the editor:

- **Who can open and edit the plan:** tap an empty place, then open the box **Who may do what**. There you also choose who sees the buttons above the plan, such as the alarm or the energy.
- **Who sees a room, an area outside, a floor or a device:** select it and open the box **Who sees it**. For everybody else, a room is an empty space without a name, and its devices are gone from the plan, the lists and the search. Select several rooms to change them together.

Names that you typed somewhere else, such as a circuit breaker "Kitchen sockets", stay. Hide the button of the electrical installation if they should not be seen.

Administrators and people who can edit the plan always see all of it. Only administrators can change who sees what.

Your Home Assistant checks this itself, so what is hidden is not in the plan that such a person gets. But this is only about the plan: Home Assistant tells every person who is logged in about every device, and somebody who knows it well can still find and switch it there, for example with its own search or on another dashboard. Use this for a tidy plan, not to protect something dangerous.

## Weather, sun and roof

![The house from outside, with its roof, in 3D](docs/images/roof.webp)

- **Sunlight in 2D:** the sun shines through your windows onto the floor, and the house throws a shadow into the garden. It is the same sun as in 3D. Set **North** in the editor under **Home**, so that it comes from the right side.
- **Weather:** clouds make the sun weaker. In 3D you see rain, snow and fog, and snow stays on the ground and on the roof. A small button shows the weather and the temperature; a tap opens the forecast of Home Assistant. This needs a weather entity. The first one is taken, or choose one in the editor under **Home**, in the box **Theme**.
- **Windows glow at night** in the colour of the lamps behind them.
- **Roofs:** in the editor, tap an empty place next to the house and open the box **Roof**. Choose flat, gable, hip or lean-to, for each floor. The roof follows your rooms, and is only there where no other floor is above. To see it in 3D, press the eye button and choose **From outside**. A tap on the house goes back in.
- **An attic:** add a floor and choose a roof for it. Without walls, the roof stands on the floor, and a floor where nothing is drawn gets the shape of the one below. For low walls, tick **Low walls below the roof** and choose their height.
- **Solar modules:** in the box **Roof**, tick the sides that have them. As many as fit are put on the roof. They glow with what the sun gives right now, and the number floats above them. The panels, the carport and the terrace roof with solar modules from the furniture list do the same.

## Lamps and furniture as buttons

A lamp on your plan can be the button for its own light. In the editor, tap the lamp and choose **Its light**: a light, or the smart plug that it hangs on. From then on, a tap on the lamp switches it, in 2D and in 3D, and it glows while it is on. Hold it for brightness and colour.

Such furniture is easy to miss. Select nothing in the editor and open **Furniture as buttons** to give it a coloured outline, a soft glow or a small dot. One piece alone can be different under **Make it stand out**.

This works for all furniture. Choose the light or the switch as its **Linked device**, for example for a cabinet with a strip of light. If the light has an icon as well, **Hide the icon** takes it away from the plan.

Is a room too dark or too bright on the plan? Select the light or the lamp in the editor and move **Brightness on the plan**. You see the result at once. This only changes the picture, not your lamp.

## Your electrical installation

The button with a flash and a line shows what is behind your walls, in 2D and in 3D. It is there as soon as your plan has a breaker or a socket. It has three lists:

- **Breakers**: tap one, and only what hangs on it stays bright. A number at a floor tells how much of it is there. Tap a socket, a lamp or a device on the plan to see its breaker.
- **Switches**: which light switch turns on which lamps.
- **Network**: network and TV sockets, and the cabinet or router where their cables come from.

To set it up, open the editor and choose the tool **Electrics**:

1. Put a **fuse box** on the plan, from the furniture under **Utility and hall**.
2. Tap **Add a breaker** for every breaker in it, with its number, name and current.
3. Choose **Socket**, **Switch** or something else, and tap the plan. It goes to the nearest wall.
4. Choose a breaker and **Tap what hangs on it**. Devices that are already on the plan count too. For a light switch, choose it and **Tap what it turns on**.

If a breaker has a switch or a power sensor in Home Assistant, choose it as **Sensor or switch of this breaker**, and you see its state. The plan never switches a breaker.

> [!WARNING]
> The cables are only drawn along the walls to show what belongs together. Nobody knows where the real ones are, so never drill by this plan. Before you work on something, check that it has no power, also when a breaker is off on the plan.

## Planning your security

The button with a shield and a magnifying glass is there as soon as your plan has a camera, a motion sensor, a door sensor, a lock, an alarm or a smoke detector. It has four parts, in 2D and in 3D:

- **Seen**: what every camera and motion sensor sees. Where two of them look has its own colour, and stripes mark the blind spots. Next to it is how much of every room is seen. Tap a camera, and only what it sees stays bright.
- **Doors**: every door and window that leads outside, on all floors: open, not locked, closed, or without a sensor, and which camera sees it.
- **Alarm**: what sets off the alarm in each mode, for example at night, and what does not. Only Alarmo tells this. With another alarm, you see all sensors that it could use.
- **Smoke**: all smoke, gas and water sensors, and the rooms without a smoke detector.

**Try it before you buy it.** In the editor, choose **Devices** and open **Plan something you do not have yet**. Put a camera, a motion sensor, a smoke detector or a water sensor on the plan, and drag its handles to turn it. The normal plan does not show it. When you have bought it, select it, press **I have it now** and choose the device: the place and the direction stay.

Your own motion sensors get a direction too: select one in the editor and switch on **Show what it notices**. Until then, the plan guesses that it looks into the room.

> [!NOTE]
> This is a drawing, not a measurement. Furniture, sunlight and the height of a sensor are left out. Ask somebody who knows your home and the rules where you live before you rely on it.

### Warnings

**Smoke, gas and water** are told on every plan at once, with a button that leads to the place. A water sensor has to be in a room on the plan for that, because a flower pot can be wet as well. You can hide a warning; it comes back when something new happens.

**Open doors and windows** are told when it matters: when the alarm is set to away, when nobody is at home, or when it rains (that needs a weather entity). In the editor under **Home**, you can change this to always or never.

These warnings are only on the screen. For a message on your phone, make an automation in Home Assistant.

## Your alarm on the plan

In the editor, tap an empty place next to the house and choose your **Alarm system** under **Home**. A shield is then on every plan, in 2D and 3D, also in kiosk mode. Tap it:

- **Arm and disarm.** If your alarm wants a code, a keypad opens. The code goes to your Home Assistant and is not kept anywhere. Without a code, you are asked first.
- **What is open.** Before you arm it, you see which doors and windows are open, and where they are. With Alarmo you can also arm it anyway.
- **What happened.** Who armed and disarmed it, which window was in the way, and every alarm. **Show the way** puts numbers on the plan: what the sensors noticed, one after the other.

When the alarm goes off, the plan gets a red frame and shows which sensor it was. The zones of Alarmo are all there. An alarm that does not tell its sensors, like most others, uses the door, window and motion sensors on your plan.

The plan only shows what Home Assistant knows. Keep the siren and the messages of your alarm system.

## Keep a copy of your plans

In the editor, open **Options** at the top and choose **Backup of all plans**. You get one file with all plans and their pictures. The same window brings them back, also in another Home Assistant: there you can open the file on the start page. You see what is in it and choose what you want, before anything changes. A plan that is replaced stays under **Earlier versions**.

The backups of Home Assistant itself have your plans as well.

## What you need

**For Home Assistant:** version 2026.12 or newer, and about 10 MB of free space. If your Home Assistant runs well now, it is strong enough: the plan is drawn by the phone, tablet or computer that shows it, not by Home Assistant.

**For the device that shows the plan:**

|                     | 2D                                                | 3D                                                      |
| ------------------- | ------------------------------------------------- | ------------------------------------------------------- |
| Browser             | Chrome, Edge or Firefox 90, Safari 15 (all 2021)  | The same, with WebGL 2                                  |
| Memory              | 2 GB                                              | 3 GB, better 4 GB                                       |
| Processor, graphics | Nearly everything that shows Home Assistant today | A phone or tablet from about 2018, or any PC since 2015 |

**Measured** with the demo house (3 floors, 100 pieces of furniture, 45 devices):

- Home Assistant with and without Exo Floor Planner: no difference in memory or processor load that is larger than the usual one between two starts (about 3 MB).
- A saved plan has about 0.2 MB, and the installed files 8 MB.
- In the browser, the 2D plan takes about 3 MB of memory and 3D another 3 MB. 3D also puts about 35 MB of shapes and surfaces into the graphics memory, plus the picture itself.
- On a computer that was slowed down to a sixth of its speed, like a weak tablet, the dashboard with the plan was there after 4 seconds, and 3D 3 seconds later.
- While nothing changes, the plan does next to nothing, in 2D and in 3D.
- Chrome 90 from April 2021 shows Home Assistant 2026.12 with the plan in 2D and 3D, and the editor works.

**Estimated,** because we do not have these devices: the memory and the years in the table, Firefox 90 and Safari 15, and how smoothly 3D turns on a real graphics chip. If 3D is slow, it lowers its own quality first. When that is not enough, choose 2D for that card.

## Privacy

- Your plan is stored in your Home Assistant, and nowhere else.
- Exo Floor Planner sends nothing to anybody: no account, no cloud, no statistics, no files from other servers.
- PDF, DXF and Sweet Home 3D files are read in your browser. Only the plan that you save goes to your Home Assistant, or the picture if you choose to draw on top of one.
- Pictures of a plan can only be opened by people who are logged in, or with a link that Home Assistant signs and that ends after a while.

## Known limits

- Walls are straight. No round or sloping walls. A roof is only drawn from outside, and it does not cut the walls below it.
- An own 3D model needs a `.glb` file with up to 15 MB and 300,000 triangles, without Draco, Meshopt or KTX2 compression. It stands still: animations and things that shine are not shown.
- A screen shows pictures, not videos: a camera has a new one every 10 seconds. Cover pictures that a player only has on the internet are not loaded; then you see the title and the colour of the app.
- An import finds the usual furniture, stairs, kitchens and bathrooms of a drawing, but not every shape. What it is not sure about, it asks.
- Without WebGL 2, the card stays in 2D and says so.
- 3D has not been tried on many old wall tablets yet. If yours is slow, choose 2D for that card, and please tell us.

More in [docs/PLAN.md](docs/PLAN.md).

## Questions, problems and ideas

[Open an issue](https://github.com/exo85/exo-floor-planner/issues/new/choose). Please say which versions you use: the one of Exo Floor Planner is in the editor under **Options > About**. Issues are public, so leave out your real floor plan, your address and pictures of your home.

What comes next is in the [roadmap](docs/ROADMAP.md), and what changed is in the [changelog](CHANGELOG.md).

<!-- ha-marketplace:exclude-start -->

## Try it without touching your Home Assistant

You need Docker and the files of this repository:

```bash
docker compose up
```

Then open <http://localhost:8123> and log in with `demo` / `demo`.

## Work on it

```bash
npm ci
npm run dev
```

This opens a demo page with an invented house and a fake Home Assistant. [CLAUDE.md](CLAUDE.md) lists the other commands, and [docs/PLAN_FORMAT.md](docs/PLAN_FORMAT.md) describes how a plan is stored.

<!-- ha-marketplace:exclude-end -->

## Support the project

Exo Floor Planner is free for private use. If it is useful for you, a donation helps to keep it going:
[paypal.me/exo85](https://paypal.me/exo85). It is voluntary, and does not include a licence for commercial use.

## Credits

Exo Floor Planner is written from scratch. These projects showed what a floor plan in Home Assistant can be:
[ha-floorplan](https://github.com/ExperienceLovelace/ha-floorplan),
[floor3d-card](https://github.com/adizanni/floor3d-card),
[Easy Floorplan](https://github.com/irori-org/easy-floorplan),
[House Plan](https://github.com/Matysh/houseplan-card),
[NeonPlan 3D](https://github.com/Mastershort/neonplan3d) (the colours of most themes come from there, with thanks),
[Diorama](https://github.com/CarlesRojas/ha-diorama) and
[Homeslice](https://github.com/headtr1ck/homeslice).

It was built with AI help: Claude Code wrote the code, and a person decided what it should do. Automated tests check every change, also in a real Home Assistant.

## Licence

**Free for noncommercial use**, with the [PolyForm Noncommercial License 1.0.0](LICENSE). You can use it in your own home, change it and share it. Charities, schools and public institutions can use it too.

**Commercial use needs my approval first.** For example: selling it, or using it in a paid product or service, or in a business. To ask, [open an issue](https://github.com/exo85/exo-floor-planner/issues).

Versions up to 0.10.1 were published with the MIT licence, and stay under it. Software of others in the built files is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Exo Floor Planner is not part of Home Assistant and not made by its developers.
