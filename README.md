# Planhaus

![Planhaus icon](docs/brand/icon.svg)

Draw your home once, inside Home Assistant. See the same plan live in **2D** or in **3D**, and switch with one button.

> Planhaus is being built. There is no release yet. The live plan in 2D and 3D, the editor and the import of PDF and DXF plans work.
> See [docs/PLAN.md](docs/PLAN.md) for the state of things.

## Try it without touching your Home Assistant

You only need Docker:

```bash
docker compose up
```

Then open <http://localhost:8123> and log in with `demo` / `demo`.

## Options of the card

The form in the dashboard editor has all of them. As text:

```yaml
type: custom:planhaus-card
plan: 0123456789abcdef # which plan, when there are several
floor: floor1 # the floor that is shown first
rooms: [r1, r2] # only these rooms of that floor
view: auto # 2d (standard), 3d, or auto: 3D, but 2D on weak devices
camera: { azimuth: -30, polar: 50 } # where to look from in 3D, in degrees
show_view_toggle: true # the button that switches between 2D and 3D
show_room_names: true
show_devices: true
show_room_panel: true # tapping a room opens its devices
kiosk: false # only the plan, without buttons
```

## Work on it

```bash
npm ci
npm run dev
```

This opens a demo page with an invented house and a fake Home Assistant.

## Credits

Planhaus is written from scratch. These projects showed what a floor plan in Home Assistant can be:
[ha-floorplan](https://github.com/ExperienceLovelace/ha-floorplan),
[floor3d-card](https://github.com/adizanni/floor3d-card),
[Easy Floorplan](https://github.com/irori-org/easy-floorplan),
[House Plan](https://github.com/Matysh/houseplan-card),
[NeonPlan 3D](https://github.com/Mastershort/neonplan3d),
[Diorama](https://github.com/CarlesRojas/ha-diorama) and
[Homeslice](https://github.com/headtr1ck/homeslice).

Planhaus is built with AI help (Claude Code) and checked by automated tests.

## Licence

[MIT](LICENSE)
