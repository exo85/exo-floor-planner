# Changelog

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
