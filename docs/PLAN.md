# Planhaus: build plan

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
custom_components/planhaus                    frontend/src
  storage.py    plans + last 10 versions        core/     model, geometry, state mapping
  schema.py     checks every save               data/     talks to the websocket API
  images.py     background pictures             view2d/   SVG
  websocket.py  list, get, save, subscribe ...  view3d/   three.js, loaded on demand (M5)
  __init__.py   panel, script, resource         editor/   panel only
                                                import/   PDF and DXF, loaded on demand
                                                card/     dashboard card
                                                panel/    sidebar page
```

Bundles: `planhaus-<hash>.js` (card with 2D view, loaded on dashboards) and `panel-<hash>.js`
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
- CI runs the Python tests against the minimum version (2026.3) and the current one.

## Milestones

|        | Build                                                                                   | Done when                                                                                            | Status               |
| ------ | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------- |
| **M0** | Repo, tooling, CI, demo page with fake `hass`, Docker test setup                        | CI is green and the integration loads in the test Home Assistant                                     | done                 |
| **M1** | Plan format, geometry core, storage, websocket API                                      | Demo plan saves and reloads; core and Python tests pass                                              | done                 |
| **M2** | 2D view with live states and control                                                    | A light toggled in the plan changes in Home Assistant, and the other way round                       | done                 |
| **M3** | 2D editor                                                                               | Trace a picture or a PDF page, draw 3 rooms with doors, place lights and save. **Stop for feedback** | waiting for feedback |
| **M4** | PDF and DXF import with review screen                                                   | All sample files import or fail with a clear message, and one real plan works. **Stop for feedback** |                      |
| **M5** | 3D view and the 2D/3D switch                                                            | The same plan shows in both views, live, and idle rendering stops                                    |                      |
| **M6** | Room panel, all device types, card editor, polish                                       | Everything for v0.1 is ticked, or listed honestly as missing. **Stop for feedback**                  |                      |
| **M7** | README, release workflow, privacy scan, go public after an explicit yes, release v0.1.0 | Installable with Marketplace > Add from link                                                         |                      |
| **M8** | v0.2 features, one at a time                                                            | Each ships in its own small release                                                                  |                      |

## Decisions taken along the way

- **Tests use `pytest-homeassistant`** (published by Home Assistant itself since 2026.11) for the
  current version and `pytest-homeassistant-custom-component` for 2026.3, because the
  community package stops at 2026.10. Both offer the same fixtures.
- **The built frontend is not committed.** CI and the release workflow build it. The
  Marketplace installs `planhaus.zip` from a release, which contains it.
- **oxlint instead of ESLint**, because `typescript-eslint` does not support TypeScript 7 yet.
- **Dashboard resource**: in Home Assistant 2026.3, adding a resource before the resource list
  is loaded overwrites the user's other resources. We always load the list first. There is a test for this.
- **Moving a wall moves its whole straight line.** A long wall is stored in pieces, because others
  end on it. Moving only one piece would bend the rooms next to it.
- **The scale comes from two taps on the picture.** In M4, a scale found in a PDF is suggested as well.
- **Unsaved work is kept in the browser** until it is saved or thrown away, because Home Assistant
  lets a user leave a page without asking.
- **Custom pages have no height in Home Assistant** (`height: 100%` is nothing). The page uses the
  window height. A test in the real Home Assistant checks it.

## Known limits of M3

- Walls are straight. Curved and sloping walls are not planned for v0.1.
- Moving a whole room also moves the corners that it shares with its neighbours. To take a room away
  from its neighbours, cut it (Ctrl+X) and paste it (Ctrl+V).
- The live 3D preview beside the editor comes with M5, automatic walls from PDF and DXF with M4.
