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

```yaml
type: custom:planhaus-card
plan: my_plan # optional, the first plan otherwise
floor: floor1 # optional, the floor that is shown first
view: auto # 2d, 3d or auto. auto shows 3D, but not on weak devices. Standard: 2d
show_view_toggle: true # the button that switches between 2D and 3D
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
