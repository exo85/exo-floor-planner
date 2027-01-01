# Changelog

## 1.13.0

**New: select what is underneath.** A light strip under a cabinet, or a lamp on a table: tap the same spot again in the editor, and
the next thing there is selected. The panel at the side also lists **Overlapping items** by name.

**Fixed: dragging moves what you selected.** When you have selected something small under something larger, only the small one moves.
The cabinet above it stays where it is.

## 1.12.1

**Clearer names.** **Look by condition** is now called **Conditional formatting**, and its settings have simpler names: **Add rule**,
**Condition**, **Value**, **Button outline**. Your rules stay as they are.

## 1.12.0

**New: looks that depend on conditions.** A button or a piece of furniture can change while something is true: a red outline around
the fridge when it is off, an orange button when it gets too warm, or no outline while a lamp is on. Select it in the editor and open
**Look by condition**. A condition can be about the device itself or about any other one: it is, is not, is above or is below
something. For furniture, you choose the outline. For buttons, and for furniture that shows a value, also the background. Smoke, water
and other alarms always keep their own look.

**New: how thick the outline is.** **Highlight tappable furniture** has a slider for the thickness of the outline, the glow and the
dot. One piece, or several that you select together, can have their own thickness under **Highlight**.

## 1.11.0

**New: lock furniture and devices.** Select something in the editor and tap the lock next to it, press K, or choose **Lock** at the
side. From then on, nobody moves, turns, resizes or deletes it by accident, also not together with other things. All other settings
can still be changed, and the button of a lamp works as before. Tap the lock again to unlock it. A group or a fence is locked as
one. Somebody who moves a whole room still takes everything in it along, and a copy of something locked is not locked.

## 1.10.1

**Fixed: numbers that you type in the editor are saved now.** While you typed, for example, the direction or the viewing angle of a
camera, the field jumped back to the old number as soon as any device in your home changed. This was the case for all number fields.
What you type now stays, and it is also saved when you press Ctrl S, close the editor or tap **Save** on an iPhone or iPad without
leaving the field first. **Save** is active from the first digit on.

## 1.10.0

**New: logos of apps on media players.** When a TV or speaker sends no picture, the plan shows the logo of the app that is running:
large on the screen of the TV in 3D, on its button on the plan, in its card and in its window. More than 30 apps have a logo, such as
Netflix, YouTube, Spotify, HBO Max, Plex, Apple TV, TV4 Play and Viaplay.

**Names instead of ids.** An app is never called `com.disney.disneyplus` any more, but Disney+. Apps without a free logo, such as
Disney+, Prime Video and SVT Play, show their name in their colour. An app that nobody knows gets a readable name made from its id.

The logos are part of the integration. Nothing is loaded from the internet.

## 1.9.1

**Clearer names everywhere.** More than 800 names and texts in the menus, windows and the furniture list say more naturally what they
do, in English, Polish and Swedish. A few that moved the furthest: "What happened" is now **Activity**, "Where is…?" is **Search**,
"Electrical installation" is **Electrics**, "Who may do what" is **Permissions**, "Earlier versions" is **Version history**, and
"Furniture as buttons" is **Highlight tappable furniture**. Only the words change: your plans, cards and settings stay as they are, and
the furniture search still knows the old names.

## 1.9.0

**New: groups.** Select several pieces of furniture or devices in the editor and choose **Group** (or press Ctrl G). From then on, a
tap on one of them selects all, and they move, turn and get duplicated together: a table with its chairs, a desk with its lamp. Tap
one of them twice to select and change only that one. **Ungroup** separates them again.

**New: turn several things on the plan.** With several pieces or devices selected, there is a round handle below them. Pull it, and
they turn around their common middle. The button **Turn by 90°** and the key T do the same in one step.

**New: change several things at once.** The side now shows the settings that all selected things have: size, height, colours, front,
light and look of the button. Where they are different, it says **Mixed** or **Different**, and nothing changes until you choose something.

**New: select several things with a finger.** On a phone or tablet, select one and tap **Select more**. Every further tap adds
something, or takes it out again. With a mouse, holding Shift still does the same.

## 1.8.2

**New: your own accent colour.** Outlines, chosen buttons and links in the menus have the main colour of your Home Assistant, which
is often blue. In the editor, open **Options** and choose another one under **Accent colour**. It is for the classic and the modern
menus, and every device remembers its own choice. A very bright colour gets a little darker on a bright background (and a dark one
brighter at night), so that you can still see it. When your plan has a theme with its own colours, the plan keeps them.

**Better:** in the classic menus, the sections at the side keep their coloured outline when you close them.

## 1.8.1

**New: a button to duplicate on the plan.** Select a piece of furniture in the editor, and next to the red button that deletes it is
one that duplicates it. The copy keeps its size, colours and settings, stands half a metre beside the first one and is selected, so
that you can move it right away. It is also there for devices, rooms, walls, areas outside and several things at once. The button at
the side and Ctrl D still do the same.

**Better:** the coloured outline around round lamps is really round, also when you look at them from close.

## 1.8.0

**New: furniture that is a button stands out.** A lamp or another piece that switches something when you tap it looked like all
other furniture, and was hard to find. In the editor, select nothing and open **Furniture as buttons**: a **coloured outline** along
its shape, a **soft glow** or a **small dot**. By itself, the mark is yellow while the device is on, and has the main colour of your
Home Assistant while it is off. You can choose your own colour as well. It works in 2D and 3D.

A single piece can be different: select it and open **Make it stand out**. So you can also mark only the lamps that are hard to
find. Furniture whose device has an icon on the plan gets no mark, unless you choose one there. Your plans look as before until you
choose something.

## 1.7.1

**Fixed:** in Home Assistant 2027.1 (beta), the fields for icons gave no suggestions while typing. Now they have the search of
Home Assistant again. It also works in 2026.12 as before.

**Fixed:** a section in the menu on the right could close by itself, when a device changed in the same moment as you opened it.

## 1.7.0

**New: import from Sweet Home 3D.** Did you draw your home there already? Choose the `.sh3d` file on the start page, or in the editor
under **Options**, **Import a file as a new plan**. It becomes a new plan, and your other plans stay as they are. It takes over all
floors with their walls (round ones as well), rooms, doors and windows with the side they open to, furniture with its size and
colour, lamps, stairs with the hole above them, and the areas around the house. Rooms get linked to the areas of Home Assistant that
have the same name.

Furniture becomes the piece of ours that is most like it, so it looks different. What we have nothing for is listed after the
import. Pictures, 3D models and the place of your house on the map are not taken over. The file does not leave your browser, only
the finished plan goes to your Home Assistant. Files from before version 5.3 have to be saved again with a newer Sweet Home 3D.

This was tested with invented homes that are written in the same format. If one of yours does not work, please report it.

## 1.6.0

**New: Polish and Swedish.** Exo Floor Planner speaks the language of your Home Assistant: the plan, all windows, the editor, the
names of all furniture and the settings of the card. If you want another one, open **Options** in the editor and choose it at
**Language**, or use the eye button in 3D. There is English, Polski and Svenska, and **Automatic** follows Home Assistant. Every
device remembers its own choice, and nothing that you did not save yet gets lost. In the list of furniture, you can search with
words of your language and with English ones.

The names of your rooms and devices stay as you wrote them. States such as "On" come from Home Assistant, in its language. Did you
find a word that nobody says like that? Please report it as a problem: **Options**, **About**, **Report a problem**.

**Better:** on a phone, the options in 3D always fit on the screen, and the player of your music does not cover them any more.

## 1.5.0

**New: the attic ladder works like stairs.** Link the sensor or the motor of the attic hatch to the **Attic ladder** from the list of
furniture. When the hatch is closed, you see only its lid in the ceiling. When it opens, the lid swings down and the ladder unfolds,
in 2D and in 3D. No sensor? Then say with a tick whether the hatch is open. The button **Hole for the stairs** opens the floor above
it, just as large as the hatch. When you walk through your house, you go up and down there like on stairs. A new attic ladder
reaches the ceiling by itself.

**Better:** when you walk through your house, lamps, wall cabinets and everything else above you have an underside. Before, you
looked through them from below.

## 1.4.0

**New: balconies.** On an upper floor, the tool **Garden** is now called **Balcony**. Draw the balcony along the outside of a wall.
Its railing comes by itself on all sides where the house does not stand, and it goes along when you change the size later. The box
**Railing, door and posts** has the kind of railing (bars, glass, metal or wood, or none), a button that sets a glass door in the
wall, and a button for posts on the floor below. A roof terrace works the same way. You can put furniture, plants and devices on
it, like everywhere else.

**Better:** when you walk through your house, low fences and railings stop you. Before, you could walk through them, and gates
were not needed. A plan with a balcony or a small terrace now shows it from the start, and not only the walls.

## 1.3.0

**New: windows in the roof.** You find **Roof window** and **Skylight dome** in the list of furniture. Place one on the floor
that has the roof. It lies in the slope by itself: the roof decides its height, its direction and how much it leans, also when
you move it to the other side or change the roof later. The roof gets a real hole, so you see the sky when you walk through the
attic.

Link its sensor or its motor, and it opens on the plan. It counts like any other window: in the list of open doors and windows,
and in the warning when it rains. Solar modules leave room for it.

**Better:** when you walk through an attic, the roof above you is light like a ceiling, and not dark brown.

## 1.2.0

**New: windows and doors with several wings.** Select a window or a door, and choose in the box **Wings** how many it has, up to
six. Each one has its hinge left or right, tilts, or is fixed, and has its own width and its own sensor. So you see which wing is
open, in 2D and in 3D. Double doors and terrace doors with a fixed part next to them work the same way. On the plan, the wings
count from the left or from the top. Your windows and doors stay as they are until you add a wing.

## 1.1.0

**New: walk through your house.** In 3D, press the button with the walking person. You then stand in a room at eye level, with a
ceiling above you and the garden behind the windows. Tap the floor to go there, also through doors and out to the terrace. Drag to
look around. The four round buttons, the arrow keys and W, A, S, D do the same. On the stairs, a button takes you to the next
floor. Lamps and all other devices work as always, and a long press on a door or a window shows its sensor. The button with the
cross, or Esc, takes you back out.

## 1.0.0

**The first full version.** Everything that was planned for it is there. Your plans, your cards and your settings stay as they are.

**New: acoustic panels.** Walls have one more texture: narrow slats of wood on dark felt. Select a room, a single wall, or the
outside of the house, and choose **Acoustic panels**. The colour is the one of the wood, from light oak to black, and the slats
can also lie down when you turn the texture.

**Fixed:** on a card of medium width, the round buttons above the plan covered the title of an open side panel. Now they stay on
the plan, and use a second row when they need it.

**Fixed:** on a phone, the list of a heat map covered a part of its colour scale.

What Exo Floor Planner can do now:

- **Draw or import**: rooms, walls, doors, windows, stairs and roofs on as many floors as you have, or start with a PDF or DXF file.
- **Furnish**: 853 pieces for the house and the garden, kitchens and stairs built like yours, your own 3D models, 14 themes, and your
  own colours and textures.
- **See it live** in 2D and 3D: lamps, doors, blinds, awnings, cameras, media players and screens, the robot vacuum and the car, the
  sun and the weather.
- **Control it**: tap a lamp, a room or a piece of furniture. Locks, gates, garage doors and the alarm always ask first.
- **Understand it**: energy, heat maps, people in rooms, the electrical installation, security, what happened, and what there is to
  do at home.
- **Share it**: you choose who sees what and who can edit, with a card for every dashboard, also for a tablet on the wall.

**What stays the same from now on:** a plan that you made with any version since 0.1.0 opens in every later one. Before a big
update, a backup is still a good idea: **Options > Backup of all plans** in the editor.

## 0.35.0

**For the tablet on the wall.** The kiosk mode of the card on your dashboard has two new choices. Edit the card, tick **Kiosk
mode**, and they appear below it:

- **Fill the whole screen**: the plan covers the menu and the header of Home Assistant. Touch the plan, and the button **Leave full
  screen** appears for a few seconds. After two minutes without a touch, the plan fills the screen again. Tablets also hide the
  bars of the browser after the first touch, if they can.
- **Darker at night**: choose how much darker, and when: while the sun is down, or between two times. The first touch only makes
  the plan bright and presses nothing. After one minute without a touch it is dark again.

When the alarm goes off, or with smoke, gas or water, the plan is always bright.

## 0.34.0

**The robot vacuum and the car.** Your plan now shows where they are, in 2D and 3D.

- **Robot vacuum**: put a **vacuum dock** from the furniture list on the plan, link your robot to it, and open the new box **The
  robot and its way**. While it cleans, it drives through the room that its sensor names, around the furniture. A small tag says
  what it does and how full it is. When it is stuck, it stands still and the tag says "Needs help".
- **Robot mower**: the same for the mower station. It drives on the lawn where its station stands.
- **Car, motorcycle, bicycle and others**: open the new box **Is it at home?** and choose a tracker, a sensor or a helper. While it
  is away, it is gone in 3D and pale in 2D. The tag can also say how full the battery is and whether it is charging.

The way of a robot is only an example, because Home Assistant does not say where exactly it is. Without a sensor for the room,
the robot stays at its dock and the plan only says that it cleans.

**A roof near the floor.** An attic does not need walls any more:

- When a floor has no outer walls, its roof stands on the floor. Before, it floated in the air when you deleted the walls.
- A new floor where nothing is drawn can be only a roof. It covers the floor below it.
- With walls, you can choose any height for them below the roof, down to 0. A floor can also be lower than 1 m.
- From outside, furniture and lamps that are higher than the roof do not stick out of it any more.

**A better name.** The box "Work at home" is now called **Household routines**.

## 0.33.0

**The work at home, on your plan.** Bins, letterboxes, plants and machines now say what there is to do, with a small tag next to
them in 2D and 3D. Select the piece in the editor and open the new box **Work at home**:

- **Bins** say when they are collected: "Paper: tomorrow". Choose a calendar, a date, or a sensor with the days until then. One
  piece can have up to six bins, each with its own name and colour, and you choose how many days before the tag appears.
- **Letterbox and parcel box**: "Post" while there is some, also with the number of letters.
- **Plants**, in the house and in the garden: "Needs water" when their soil is too dry. You choose the limit.
- **Washing machine, dryer, dishwasher, oven and others**: how long they still need, and "Ready" when they are done. This works
  with a time, with minutes, and with a timer of Home Assistant.

When there is nothing to do, there is no tag. Tap one to see its details. What there is to do is also at the top of the window
**What happened**, under **Needs attention**.

## 0.32.0

**Solar modules that live.** The box **Roof** in the editor has something new: tick the sides that have **Solar modules**, and the
plan puts as many on the roof as fit. In 3D they glow with what the sun gives right now, light runs over them, and the number
floats above the roof. At night they are dark. The solar panels, the carport and the terrace roof from the furniture list glow
as well.

- This needs the sun in the energy settings of Home Assistant. Without it, the modules are there but do not glow.
- To see the roof, choose **From outside** with the eye button in 3D.
- When the sensor of the sun is not on your plan, its cable now starts at the modules on the roof.

**Cards above your devices.** Press the energy button in 3D: above each device that needs power floats a card with its name,
what it needs right now, its part of everything as a bar, and what it has used today. On a small screen, or from far away, there
is only the number as before. You can switch the cards off at the end of the energy window; your phone or tablet remembers that.

## 0.31.0

**Pictures on your screens.** In 3D, a TV now shows what it plays: the picture, the title, and the colour of the app when there
is no picture. When the player is off, the screen is dark. This works by itself for every TV, monitor, laptop, wall tablet,
projector screen and arcade machine that is linked to a media player.

Select the piece in the editor and open the new box **Screen** for more:

- **What it shows in 3D**: another player, a camera with a new picture every 10 seconds, or a picture file of your own.
- **Sometimes show something else**: for example the camera at the front door while somebody rings, or your holiday picture while
  nobody is at home. Up to 10 exceptions, and the first one that is true wins. A doorbell that only knows the moment when
  somebody pressed it keeps its picture for one minute.

People who may not see a camera do not see it on a screen either.

## 0.30.0

**Awnings open and roll up.** Select an awning in the editor and open the box **In and out**:

- **Without a motor**, a slider says how far it is out, and two buttons open it or roll it up.
- **With a motor**, the plan shows how far it is out, as before. New: a tap on the awning opens it or rolls it up. Hold it for
  its window with the slider and the stop button.
- **By hand, but from the plan**: make a toggle under Helpers in Home Assistant and choose it instead of the motor. Then a tap
  on the awning opens it or rolls it up on the plan.

This works for all awnings, also for the round one, the one that is pulled out sideways, the one with cloth on two sides, and
the cloth of a pergola.

**Your own 3D models.** Open **Furniture** in the editor and choose **Add a 3D model**, or drop a `.glb` file on the plan. Then
tap where it stands. In 3D you see the model with its colours and pictures, and in 2D its shape from above.

- The size comes from the file. Change one measure, and the others follow. You can switch that off.
- Models of your plan are in the furniture list, ready for the next place.
- Another colour, a device, values and "who sees it" work as for all other furniture. Themes with own colours change it too.
- Models are stored in your Home Assistant, and they are part of the backup.
- A file can have up to 15 MB and 300,000 triangles. Compressed models (Draco, Meshopt, KTX2) can not be used; the editor
  says so.

**Fixed**

- The arms of an awning stayed out when its cloth was rolled up.

## 0.28.0

**Stairs as yours are.** Select stairs in the editor and open the box **How the stairs are built**: the number of steps, a
railing on the left, on the right or on both sides, closed below or open, and stairs with a corner can turn to the left. The
hole in the floor above turns with them.

**Kitchens from parts.** The new piece **Kitchen from parts** has a box **Units**: cabinets, drawers, sink, hob, dishwasher,
washing machine, fridge, tall cabinets, open shelves, or only a worktop. Choose the width of each unit and what hangs above
it, move units, and add a corner to go on along the next wall. Sensors stay at their doors when you change something.

**Feet and inches.** Home Assistant set to miles? Then the editor shows and reads lengths like `5' 3"`. You can also choose
it yourself: tap an empty place, box **Name, direction and grid**, **Lengths**. In every field you can type another unit, such as `35 cm`.

**Fixed**

- The card and the editor did not load in Safari before 16.4. This was found in the code, not tried on such a device.
- The drawers of some kitchen islands opened into the island.

## 0.27.0

**The house from outside.**

- **Roofs:** flat, gable, hip or lean-to, for each floor. In the editor, tap an empty place and open the box **Roof**. It
  follows your rooms by itself, where no other floor is above. Choose how steep it is, its direction, how far it hangs over,
  low walls for an attic, and its colour.
- **From outside** is a new choice under the eye button in 3D. A tap on the house goes back in.
- **Windows glow** in 3D when it is dark outside, in the colour of the lamps that are on behind them.

**Sun and weather.**

- In 2D, the sun shines through your windows onto the floor, and the house throws a shadow into the garden. To switch it
  off: editor, **Home**, box **Theme**.
- Clouds make the sun weaker. In 3D it rains, snows and gets foggy in front of the house. You can hide that with the eye
  button.
- A small button shows the weather and the temperature outside. A tap opens the forecast of Home Assistant. Cards can go
  without it (`show_weather: false`), and administrators can show it to some people only.

## 0.26.0

**What happened while you were away.**

- The new button with the clock opens a list: doors and windows, locks, the alarm, people, movement, water and smoke, with
  the time and how long it lasted. Tap a line, and the plan shows the place.
- It starts with the time since you left, until you came home. This needs a person with your user in Home Assistant. You can
  also see the last 24 hours or the last 7 days.
- **Needs attention** is above it: batteries with 20 % or less, and devices on the plan that cannot be reached.
- Administrators can show the button to some people only. Cards can go without it (`show_news: false`).

**Better on a phone.**

- The buttons above the plan are one row that you push to the side. Warnings stay below them, always visible.
- One small card for what is playing, with the cover, the title and one button. A tap on it opens everything else.
- The Edit button is only a pencil, so that the name of the plan has space.

## 0.25.0

**Every line of a button is yours.**

- Select a device, open the box **Text and icon**, and tap **Decide about every line**. It starts with what the button says now.
- Each line has its own icon, its own text, its own size, and the values that you tick for it: the state of the device, its
  power, its temperature, or any other value. Several of them can stand in one line.
- A new line starts only where you want it. Move lines up and down, add empty ones, or delete them. Up to eight lines.
- The large icon of the device can go, so that only your lines are left.
- It works for devices and for what furniture shows, in 2D and in 3D.

Buttons that you do not change look as before. **Back to one text** brings your old text back.

## 0.24.0

**You choose who sees what, and who can edit.**

- **Who can open and edit the plan.** In the editor, in the new box **Who may do what**. People who are not administrators
  can now edit a plan as well, when an administrator allows it.
- **Rooms, areas outside, floors and devices for some people only.** Select them and open the box **Who sees it**. For all
  others, a hidden room is an empty space without a name, and its devices are gone: from the plan in 2D and in 3D, the lists,
  the search and the list of the energy.
- **Buttons for some people only:** alarm, energy, heat map, people, electrical installation, security, presets and search.
- Home Assistant checks it, not only the page: what is hidden is not in the plan that somebody gets. Changes count at once.
- An older version of the plan does not bring back what is hidden now.

This is about the plan only. In Home Assistant itself, everybody who is logged in can still find every device, for example with
its own search.

Until you change something, everybody sees everything, as before.

## 0.23.0

**Find and switch things faster.**

- **Where is…?** The new button with the magnifier finds every device and every room, on all floors. Tap one: the plan goes
  to its floor and puts a ring around it. Lamps, plugs and fans have their switch right in the list.
- **Favourites.** Tap the star next to a device or a room, and it is at the top as soon as you open the search. Home
  Assistant keeps your stars for you: everybody has their own, on every phone and tablet.
- **Dim a lamp with a swipe.** Put the finger on a lamp and move it to the right or to the left. You see how bright it will be,
  and the lamp follows when you let go. All the way to the left turns it off.
- **All lights of a room with two quick taps.** They go off, or on when none was on. In a room without lamps, and
  outside of the rooms, two quick taps still show the whole house.

A card can hide the button of the search with `show_search: false`. The README now also says **what your devices need** to
show the plan, in 2D and in 3D.

## 0.22.0

**Buttons on the plan look the way you want.**

Select a device in the editor. The box **Text and icon** is new, and **Colours of the button** can do more:

- **Your own text in a button, with line breaks.** Press Enter for a new line, up to four of them.
- **Size of the text**, from half to three times the usual size. This also works for values such as the temperature.
- **Your own icon**, with the icon search of Home Assistant.
- **Everything below each other** puts the icon, your text and all values in one column. This makes wide buttons narrow.
- **A gradient**: choose a background, then a second colour and a direction.
- **A see-through background**, up to nothing but the text and the icon. The text stays easy to read. When a device has a
  problem or an alert, its button is never see-through.

Sizes, colours and transparency can be copied to all devices of the same kind with one tap. What furniture tells about its
device, for example the washing machine, has the same choices.

## 0.21.0

**A second, modern look for all menus, and a button to switch between the two.**

- **Modern menus.** In the editor, open **Options** and switch on **Modern menus**. The windows beside the plan, the editor
  and the furniture list get a calm dark panel (or a bright one, when your Home Assistant is bright), larger names and
  clearer buttons. The look you know stays, and one tap brings it back. Every phone, tablet and computer remembers its
  own choice. In 3D, the eye button has it as well, and a card can fix it with `menus: modern` or `menus: classic`.
- **More to do in a room**, in the modern look: the devices stand in parts such as Lights, Blinds and Heating. Lamps have their
  brightness, how warm their white is, and six colours. Blinds have a position, the heating its modes, and players
  their buttons. The head says how warm and how humid the room is.
- **Everything off** turns off the lights, fans and players of a room with one tap. It never touches plugs, locks, doors, gates,
  the alarm or the heating, because nobody sees what hangs on a plug: it can be a freezer.
- **The furniture list folds**, in the modern look: groups to open and close, larger pictures with the size, filters for lamps and
  for things outside, and a star for your favourites.

## 0.20.0

**One button for a whole device, furniture that tells what it does, and daylight at night.**

- **Two buttons of the same device become one.** Select a button in the editor and open **More values in this button**. If
  the device has another button on the plan, **Combine with …** puts both together, for example a switch and the energy it
  used. A button can have up to four more values, also from other devices, each with a word of your own in front.
- **“This month” can be hidden.** Switch off **Show the time it is about**, and only the number stays. Whoever points at the
  button, or opens the list of the room, can still read it.
- **Furniture with a linked device can show its state and values**: that the washing machine is on, and how much power it
  needs right now. Select the piece and look at **Linked device**.
- **Day, night or automatic light.** With **Always day**, the rooms stay bright when it is dark outside. Set it for the whole
  plan (next to the theme), for one card (`daytime`), or in a preset. For your own screen, use the eye button in 3D.
  Themes with light from everywhere, such as Neon, have no day and no night.

Changed: a tap on furniture whose linked device is a **plug** now opens the window of the plug instead of switching it, so
nobody cuts the power of a fridge by accident. Lamps still switch. Who wants the old way chooses **Switch on or off** under **Tap on
this piece**.

## 0.19.0

**Light that looks right, and 80 more lamps.**

- **You set how bright each lamp is on the plan.** In the editor, select a light or a lamp and move **Brightness on the
  plan**, from nearly nothing to four times the usual. While it is selected, you see it lit, in 2D and in the small 3D
  picture. This only changes the plan, never the lamp itself.
- **One lamp now lights up its whole room**, also a large one. Before, its light ended after 5 metres, and the corners
  stayed dark.
- **Small bright rooms are no longer burnt out.** White cupboards next to a lamp keep their shape and their colour.
- **80 new lamps**, 100 in all, in two groups of their own: **Lamps** and **Lamps outside**. Ceiling spots, LED panels,
  strips and light around the ceiling, pendants with rings and globes, wall and picture lights, mirrors, shelves and a
  cabinet with light, light behind the TV and under the bed, salt and lava lamps, a neon sign, and things for the dark
  season. For outside: wall lanterns, house lights, path and ground spots, deck and step lights, lamp posts, a floodlight,
  and string lights over a terrace or a tree.
- Every one of them shines when its light is on, and is a button for it, in 2D and in 3D. Small ones, such as a night light
  or candles, only light up what is close to them.

Good to know: the lamps that were in **Living**, **Work** and **Garden** are now in the new groups. On your plan, they stay
where they are.

## 0.18.0

**Presets: a look with a name**, for example Night, Away, Holiday, Security or Energy. Everybody finds them behind the new
button with the colour cards, in 2D and in 3D.

- **Make them in the editor** under **Home**, in the box **Presets**. **Add the ready-made ones** gives you six to start with.
- **What a preset can change**: the theme, 2D or 3D, one more thing on the plan (a heat map, the energy, people, security or
  the electrical installation), and whether you see the buttons of devices and the names of rooms.
- **It can start a scene or a script** of Home Assistant, for example “Good night”. Scripts always ask first, and so do
  scenes with a lock, a gate or an alarm.
- **It can appear by itself**: by day, at night, at a time, when nobody is at home, when the alarm is on, or when an entity
  has a state, for example a helper for the mode of your home. Then it only changes the picture. It never starts anything.
- Every phone and tablet remembers its own choice. **Usual look** brings the plan back as it was.
- For one card: start with a preset, or hide the button, in the form of the card or with `preset`.

Fixed: a scene that changes a lock could be started from the list of a room without a question. Now it asks first. And two cards of players no longer
cover a corner of each other.

## 0.17.0

**The settings in the editor are easier to read.** The long list on the right is now a few boxes that open and close:

- **One frame for each subject**, with an icon and a clear title: size and place, colours, doors and drawers, sensors,
  tap and hold, theme, alarm and so on. An open box has a coloured frame, like the chosen tool on the left.
- **Closed boxes say the most important thing**, for example “1.3 × 0.62 × 0.9 m” or “11 of 16 on the plan”.
- **It remembers what you open.** Open the colours once, and they are open for the next piece too, also after a new start.
  Your computer and your tablet each remember their own choice.
- The button next to the title opens or closes everything.
- Names of fields are larger and darker.

The colours of single parts are now together with the other colours of a piece.

## 0.16.0

**Your furniture is the button.** Tap a lamp on the plan and its light goes on or off, in 2D and in 3D. It needs no icon.

- In the editor, select a lamp and choose **Its light**. This can be a light, or the smart plug that the lamp hangs on.
- **It works for all furniture**: link a cabinet to its strip of light, or a coffee machine to its plug, with
  **Linked device**.
- **You see what is on**: the lamp glows in the colour of its light and shines on the floor. Furniture without a lamp gets
  a line of light around it.
- Hold it for the window with brightness and colour. Several lamps can switch the same light.
- **Hide the icon**: when the light has an icon as well, one click in the editor hides it, and another one shows it again.
- A lamp that can not be reached has a small **!** and is not shown as off.

The editor now shows hidden icons faintly, so that you can select them again.

## 0.15.1

**A player on the plan, with its buttons.** While music or television plays, a small card next to the player shows what it
is, in 2D and in 3D, with a line to the television or speaker:

- **Cover, title and artist**, the name of the player and whether it plays.
- **Previous, pause and next**, and the **volume** with its value in percent. Only what your player understands.
- Tap the cover or the title for the large window with everything else.
- After a pause, the card stays for 15 minutes, so that you can go on.
- **Too large?** The small button in its corner leaves only the title. In the window of the player, you get it back. Your
  phone and your tablet each remember their own choice.
- It moves out of the way of other devices. On a small plan there are fewer cards, and the other players show their title.

Do you not want it? Choose **Only the title** or **Icon** under **Show as** for a player in the editor, or switch it off
for a whole card with `show_player_cards: false`.

## 0.15.0

**Plan your security.** A new button with a shield and a magnifying glass opens four parts, in 2D and in 3D:

- **Seen**: what your cameras and motion sensors see, where two of them look, and stripes for the blind spots. With how
  much of every room is seen, in percent.
- **Doors**: every door and window that leads outside, on all floors: open, not locked, closed or without a sensor, and
  which camera sees it.
- **Alarm**: what sets off the alarm in each mode, and what does not. This needs Alarmo.
- **Smoke**: smoke, gas and water sensors, and the rooms without a smoke detector.

**Try a camera before you buy it.** In the editor under **Devices**, open **Plan something you do not have yet**: place a
camera, a motion sensor, a smoke detector or a water sensor and turn it. Only the editor and the security window show it.
When you have it, press **I have it now** and choose the device. The place and the direction stay.

**Motion sensors have a direction.** Select one in the editor and switch on **Show what it notices**.

**Warnings on every plan:**

- **Smoke, gas and water** at once, with a button that leads to the place.
- **Open doors and windows** when it matters: the alarm is set to away, nobody is at home, or it rains. Change it to always or
  never in the editor under **Home**.

**What plays can always be read, in 2D and in 3D.** Before, the title of a player was hidden when the plan was small, for
example on a phone, and only a button was left:

- **The cover and the title** now stay readable at every size, next to other devices instead of below them.
- **A player that does not tell what it plays** says at least that it is on.
- **The editor** now also shows players that belong to a television or a speaker in 2D. Tap one to select its furniture.
- When it pauses, it gets small again. To always see only the icon, choose **Icon** for the device in the editor.

A new option `show_security: false` hides the button on a card.

Your plans are updated by themselves. An older version of the integration cannot open them any more, so make a backup
first if you may want to go back.

## 0.14.0

**Colours for the buttons of all devices.** Select a device in the editor and look under **Colours of the button**:

- **Background and outline** each have their own colour, and both can be different for on and off. The background is new
  for buttons that show words or a number, which only had a thin line before.
- **For every kind of device**: also sensors, thermostats, cameras, scenes and media players. What is never on or off has
  one background and one outline.
- The text and the icon turn dark or light by themselves, so that you can read them on every colour.
- **Use for all** gives the colours to all other devices of the same kind.
- Problems and alarms keep their own look, so that you never miss them.

**Counters say what they count.** Behind a value in kWh, the plan now says which time it is about:

- **Choose the time** in the editor under **What the number counts**: today, this week, this month, this quarter or this
  year. It always begins with the first day, for example on the 1st of the month.
- Without a choice, you see the **meter** reading: what the sensor itself shows, as before. Many sensors count from the day
  they were set up.
- Works for energy, gas, water and all other counters that Home Assistant keeps statistics of, in 2D, in 3D and in the list
  of a room. A dash means that there are no statistics.

**You decide where the power comes in.** In the editor, with nothing selected, there is a new part **Where the power comes
in**:

- **The main fuse box**, where all cables start: place it, or jump to it and drag it. With several fuse boxes, select one
  and press **Make this the main fuse box**.
- **The power from the street**: a new piece of furniture shows where the grid comes in. Before, that was always a guess.

Buttons with words or a number keep the outline that you have chosen. A player that plays something now has your colour
as its background, where it had a line before.

Your plans are updated by themselves. An older version of the integration cannot open them any more, so make a backup
first if you may want to go back.

## 0.13.0

**Cabinets the way you have them.** Select a piece of furniture in the editor:

- **Doors and drawers**: choose how many of each, from 0 to 12. When a piece has both, you also choose whether the drawers
  are above, below, left or right of the doors. Works for kitchen counters, islands and complete kitchens, wardrobes,
  chests of drawers, sideboards, TV furniture, bathroom cabinets and more. Sensors stay at the doors that are still there.
- **Colours of single parts**: the top, the sides, the doors and drawers, the handles, the legs and the cushions can each
  have their own colour. A piece only offers the parts that it has.

**Textures can be turned.** Run the floorboards the other way, or lay tiles diagonally: type the angle, or press **Turn by
45°**. This works for the floors and walls of one or of several rooms, for single walls, the outside walls, and for areas
outside like a terrace. Copying floor and walls to other rooms takes the angle along.

Your plans are updated by themselves. An older version of the integration cannot open them any more, so make a backup
first if you may want to go back.

## 0.12.0

**Media players on the plan.** Televisions, speakers and other players now show what they play, in 2D and in 3D:

- **On the plan**: the cover and the title. When the plan is small, only the cover.
- **Tap a player** to open its window: play, pause, next, position, volume, source, shuffle, repeat, on and off. Only
  the buttons that your player understands are there.
- **In the list of a room**: the title, and a slider for the volume.
- **Fixed: a player that is linked to furniture was not shown, and nothing happened when you tapped it.** A television or
  a speaker with a player as **Linked device** now has its button on the plan. You do not have to place it a second time.

**The electrical installation of your home.** A new button on the plan (a flash with a line) shows it in 2D and in 3D,
and hides it again:

- **Breakers**: every breaker has a number, a name and a colour. Tap one to see what hangs on it, on all floors. Tap a
  socket or a lamp to see its breaker, and which switch turns it on.
- **Switches**: lines from every light switch to its lamps, also when the lamp is on another floor.
- **Network**: network and TV sockets, with their cables to the network cabinet or the router.
- **Live**: a breaker can have a switch or a power sensor of Home Assistant. Then you see whether it is on, or how much
  goes through.
- **Without a breaker**: a list of everything where nobody knows yet what it hangs on.
- In the editor, the new tool **Electrics** (key L) puts sockets, switches, lamps, fixed appliances, junction boxes,
  network and TV sockets on the walls. Then tap what hangs on a breaker, or what a switch turns on.
- New option `show_wiring` for the card, to hide the button.

The cables are only drawn along the walls to show what belongs together. Nobody knows where the real ones are: never
drill by this plan, and always check that something has no power before you work on it.

Your plans are updated by themselves. An older version of the integration cannot open them any more, so make a backup
first if you may want to go back.

## 0.11.0

**People in rooms.** A new button on the plan (a group of people, with how many are at home) shows who is where, in 2D
and 3D:

- **Everybody has their own picture** in the room where they are: the photo from Home Assistant, one of 11 icons, or the
  letters of their name, each in their own colour. Pets with a tracker work too.
- **Rooms in use** have a coloured frame. When a motion or presence sensor notices somebody and nobody knows who it is,
  the room has a small mark.
- **A window with all rooms**: the ones in use first, then when somebody was noticed last, and a bar with the last 24
  hours. Tap a room to go there, and to see its visits and sensors.
- **Nothing is guessed.** To know the room of a person, Home Assistant needs a sensor with its name, for example from
  Bermuda or ESPresense. It is found by itself when it belongs to the phone of this person, or you choose it in the
  editor under **People**. Without one, the person is "At home, room not known".
- New option `people` for the card: behind a button, always on the plan, or hidden.

**New licence.** From this version on, Exo Floor Planner is free for noncommercial use only (PolyForm Noncommercial
License 1.0.0). Nothing changes for your own home. Commercial use needs the approval of exo85 first. Versions up to
0.10.1 stay under the MIT licence.

**The card is a little smaller than before**, because it no longer loads the icons of the editor.

Your plans are updated by themselves. An older version of the integration cannot open them any more, so make a backup
first if you may want to go back.

## 0.10.1

**Fences and garden walls no longer block the view in 3D.** Fences, hedges, gates and walls that stand outside now do the
same as the walls of the house: when they are in front of the house or of what they enclose, they go down, or turn into
glass. The ones behind and beside stay. **What is shown → Walls** decides for both.

## 0.10.0

**Heat maps of your rooms.** A new button on the plan (three waves) gives every room one colour, in 2D and 3D:

- **Temperature** and **temperature differences** between your rooms, **humidity**, **CO₂**, **air quality**, the
  **power right now**, and **energy for the size** of a room.
- **Find rooms that use too much energy**: energy for the size compares the kilowatt hours for each square metre with the
  average of your home, for today, 7 days or 30 days.
- **A list of all rooms** on all floors, sorted. Tap a room to go there, and to see where its value comes from.
- **Nothing to set up**: sensors are found on the plan, in the areas of Home Assistant and in its energy settings. In the
  editor, you can choose other sensors for a room, and where the colours begin and end.
- **A card can start with a heat map**, for example on a wall tablet: new option `heatmap`.
- Rooms without a sensor are hatched. A sensor that does not answer says so.

Your plans are updated by themselves. An older version of the integration cannot open them any more, so make a backup
first if you may want to go back.

## 0.9.0

**274 new pieces of furniture**, now 771. All of them are in the list of furniture in the editor, and the search finds
them.

- **Garden**: 95 plants, from oak, palm and apple tree to roses, tulips, vegetables and pots, and 42 things with water:
  pools in many shapes, ponds, a stream, a waterfall, fountains, a pool slide and boats. Also 34 pieces for the garden
  itself, for example lanterns, a garden slide, a nest swing, garden chess and hens.
- **Awnings and roofs outside**, a new group with 37 pieces: awnings, terrace roofs of glass, wood, tiles, solar panels or
  slats, pergolas, sun sails, tents, pavilions, door canopies, carports and shelters. You see through them, so what stands
  below stays visible.
- **An awning with a motor** is on the plan as far out as it really is, in 2D and 3D. Choose the motor after you select the
  awning.
- **Kitchen**: 70 new pieces. Whole kitchens in a row, L-shaped or U-shaped, islands with sink, hob, stools or table, more
  fridges, cookers, hoods, sinks and cabinets, and small things such as an air fryer, a knife block or spices.

## 0.8.1

Version 0.8.0 was published without its install file, so nobody could install it. This one brings everything that is new
since 0.7.0: public repository, new themes, devices outside the house and more. **Read
[what is new in 0.8.0](https://github.com/exo85/exo-floor-planner/releases/tag/v0.8.0) before you update**: you need Home
Assistant 2026.12, and a backup of your plans.

- Fixed: **Show the way** of an alarm could close by itself after some seconds.
- Fixed: **Show the way** did not list a door that was closed only seconds before the alarm was armed.
- Fixed: two sensors that noticed something at almost the same moment could be listed in the wrong order.

## 0.8.0

**Before you update:** make a backup in the editor (menu with the three dots, **Backup of all plans**). Your plans are
changed to a new format, and older versions can not open them any more.

**You need Home Assistant 2026.12 or newer.** With an older one, stay on 0.7.0 until you have updated Home Assistant.

- **Exo Floor Planner is public**, so you can install it with the button in the README, and new versions appear under
  **Settings > Updates**. If you installed it by hand, press the button once. Your plans stay.
- **New themes**: 14 looks, from neon and synthwave to blueprint, evening, winter and paper. Walls in front turn into
  glass, so you see into the rooms. Most colours come from [NeonPlan 3D](https://github.com/Mastershort/neonplan3d), with
  thanks.
- **Devices outside the house**: put lamps, sensors and cameras in the garden, on the terrace or anywhere else, and drag
  them where you want them. In 3D, what stands free gets a post.
- **The Options button** replaces the three dots at the top of the editor, and every entry has an icon.
- **About**, in the same menu: the installed version, the version of Home Assistant, and links to help and news.
- Cards that hide the garden (`surroundings: hidden`) also hide devices that stand outside next to the lawn.
- Fixed: a window next to a door could cover the sign of its lock. Locks are now on top of everything on the wall, move next
  to the handle when a window is in their place, and open when you tap them.

## 0.7.0

**Before you update:** make a backup in the editor (menu with the three dots, **Backup of all plans**). Your plans are
changed to a new format, and older versions can not open them any more.

- **An import takes over the furniture** of a DXF or PDF plan: beds, sofas, tables, kitchens, bathrooms, stairs and
  more. What it is not sure about, it asks. Every piece can be exchanged for another one.
- **Fences with gates**: under **Garden** you draw a fence, a wall or a hedge from corner to corner, or put one around the
  whole garden with one tap. Then set a gate or a door into it, with a sensor if you like.
- **Much more furniture**: 497 pieces instead of 218. Among them are 72 new things for the garden, from the pergola to
  the pizza oven, and lamps, plants, vehicles, things for children, sport and the workshop.
- **Holes in floors**: stairs get a hole in the floor above, with one tap or in any shape you draw. You look through it
  to the floor below, in 2D and in 3D.
- **To another floor**: move or copy furniture from one floor to another.
- **Own colours for on and off**: for switches, lamps and everything else that has two states. One button uses them for
  all devices of the same kind.
- Fixed: a floor with furniture but without walls was called empty.

## 0.6.0

**Before you update:** make a backup in the editor (menu with the three dots, **Backup of all plans**). Your plans are
changed to a new format, and older versions can not open them any more.

- **The search word stays** in the list of devices and in the list of furniture, until you delete it or close the
  editor. A cross empties the field, and the list stays where it was.
- **Filters for devices**: area, kind of device, and "not on the plan yet".
- When a window to choose a sensor opens, the cursor is already in the search field.
- **Names of rooms and areas can be moved**: drag a name to where you want it. A button brings it back.
- **Windows show their hinges** and how they open, like doors. Sliding doors show where they slide.
- **Height above the floor** for furniture: cabinets, televisions, shelves and everything else can hang as high as you
  like, also in 3D.
- **Copy floor and walls** of one room to other rooms, or select several rooms and change them together.
- Fixed: a room could not always be divided. The two taps no longer have to be exact: the line goes on to the next
  wall. Windows and doors stay where they are.
- Fixed: new walls and rooms connect with the walls that they visibly touch.

## 0.5.1

- **Files in the wrong folder**: who installs by hand can easily unpack the files next to the folder
  `exo_floor_planner` instead of into it. Home Assistant now says so under Repairs, with a list of what to move where.
- **Important for alarm systems:** when some of these files were in the wrong folder and one of them was missing, Home
  Assistant could not load any custom integration after a restart, for example Alarmo. The files of this version do
  not do that any more, wherever they are.
- How to install by hand is in the README.

## 0.5.0

- **Your energy on the plan**: a button shows what your home uses right now. Tap it, and cables run along the walls in
  2D and 3D, from the sun, the battery and the grid to every device. More power makes a cable thicker, and each dot has
  the colour of its source. So you see if the washing machine runs on sun or on the grid.
- **What everything uses**: each device and each room, right now, today, in 7 and in 30 days. With the part that came
  from your own roof.
- It uses the energy settings of Home Assistant, so there is nothing to enter twice. Many sensors and places are
  found by themselves.
- New option of the card: `energy`. With `always`, the energy is always on the plan.
- Fixed: a plan that was still moving when its space changed could end up in the wrong place.
- A page that is still open from before an update now says that it has to be loaded again, when a window or 3D can not
  open. Before, nothing happened, or it said that the device can not show 3D.

## 0.4.0

- **Your alarm on the plan**: choose it in the settings of your home, and a shield is on every plan. Arm and disarm it,
  with a keypad if your alarm wants a code. It works with every alarm of Home Assistant, and knows more about Alarmo:
  its zones, what stopped the arming, "Arm anyway", and the time that is left to leave or to disarm it.
- **When it goes off**, the plan gets a red frame, and one tap goes to the sensor that it was, on any floor.
- **What happened**: a history of the alarm, with who armed and disarmed it. For each alarm, "Show the way" puts
  numbers on the plan: what the sensors noticed, one after the other. It also follows an alarm that still goes on.
- New option of the card: `show_alarm`.

## 0.3.0

- **Cameras on the plan**: see where each one looks, in 2D and 3D. The view stops at walls and closed doors, and
  goes through windows. It turns red while its motion sensor sees something.
- **Pictures of cameras**: small on the plan if you like, and large when you tap the room. A new one every ten
  seconds, and a tap opens the live picture of Home Assistant.
- In the editor, turn a camera with a handle on the plan. When you place one, its own motion sensor is found
  by itself.

## 0.2.0

If you tried the test version 0.1.0: your plans stay as they are.

**Fixed, important for phones:** a tap could also press a button that had just opened under the finger.
A lock whose tap was set to "toggle" could open without waiting for the answer to "Are you sure?". Locks that only
show their details, which is the standard, were never affected.

- **Garden**: lawn, terrace, paths, driveway, pond and more around the house, in 2D and 3D. One button draws a lawn
  around the whole house. An area outside can be an area of Home Assistant, and light falls out through open doors.
  The card starts at the house, with the whole garden, or without it.
- **217 pieces of furniture** instead of 29, in twelve groups with a search: sofas in every shape, kitchens, hobbies,
  garden, vehicles, stairs and more.
- **Doors of furniture have sensors**: wardrobes, drawers, fridge, freezer, oven, dishwasher, mailbox, waste bins,
  garden gates and more. The plan shows them open in 2D and 3D, and a tap shows the sensor.
- **Colours and textures** for floors, walls, single walls, the outside and furniture: 25 floors and 12 walls,
  with any colour you like. Wood of furniture has its own colour.
- **11 themes**: neon, blueprint, paper sketch, winter and more, and another one for the night. For the whole home, or
  for one card.
- **Backup**: one file with all plans and their pictures, to keep or to take to another Home Assistant. You see
  what is in it before anything is restored, and what was there stays as an earlier version.
- **Delete right on the plan**: a button next to what you selected, with an undo.
- Handles stay in place when the panel of a phone makes the plan smaller.

## 0.1.0

The first version. It needs Home Assistant 2026.3 or newer.

- **Live 2D plan** as a dashboard card and as a page in the sidebar. Lamps glow in their colour and
  stop at walls, doors, windows and blinds follow their entities, sensors show their value.
- **3D view** of the same plan, one button away: walls that are in the way go down by themselves, lamps shine
  in their colour and stop at walls, doors, windows and blinds move with their entities, and day and night
  follow the sun. One floor, all stacked, or apart. Only loaded when somebody opens it.
- **Room list**: tap a room to see and control its devices, and to turn off all its lights. Locks, gates and
  garage doors always ask first.
- **Colours for sensor values**: too cold, too warm, too much CO2. The usual ones, or your own for each sensor.
- **Settings of the card with a form**: which floor and rooms, 2D or 3D, where to look from, what is shown,
  and a kiosk mode for tablets on the wall.
- **Editor** for administrators: rooms, walls, doors and windows with snapping, 29 pieces of furniture,
  devices, several floors, undo, copy and paste, earlier versions, and a live 3D view beside the plan.
- **Import a floor plan** from a PDF or DXF file: walls, doors with their direction, windows, rooms and
  their names are found automatically. You check the size and what was found, fix doubtful places with one
  tap, and only then it goes into your plan. Several floors on one sheet work too.
- **Trace a picture, a scan or a page of a PDF** with the right scale. All files are read in the browser.
- **Divide and merge rooms**, find rooms from walls, and line up a floor with the one below.
- Plans are stored in Home Assistant and shared by all screens. Only administrators can change them.
