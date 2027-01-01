# Exo Floor Planner: notes for Claude

A Home Assistant custom integration (`exo_floor_planner`) with its own dashboard card and editor.
The user draws the home once; the same plan is shown live in 2D and 3D.
Read `docs/PLAN.md` for milestones and decisions, `docs/PLAN_FORMAT.md` for the data format.

## Rules that must not be broken

- **One plan, one geometry module.** Walls, openings, room areas, light shapes and device
  positions are calculated in `frontend/src/core/`. Never store or calculate something
  separately for 2D and 3D.
- `core/` is pure TypeScript: no DOM, no Lit, no three.js. `tsconfig.core.json` checks this.
- **Privacy:** never commit a real floor plan, address, IP, token, entity name or screenshot of
  a real home. Real files go in `local/` (ignored). Demo data is invented.
- **Licences:** this project is PolyForm Noncommercial 1.0.0 since 0.11.0 (MIT before). Do not copy code, icons,
  models, pictures or text from GPL/AGPL projects or repos without a licence. Reused MIT/ISC/Apache code is listed
  in `THIRD_PARTY_NOTICES.md`.
- Only admins and the people they chose for a plan (`rights.edit`) can write. Only admins change rights, and make, import and
  delete plans. Check it on the server (`rights.py`), not only in the UI.
- What somebody may not see never leaves the server. A new field with an entity has to go into `rights.py` as well.
- Validate every save on the server with a message a person understands.
- Never put names or states into HTML as raw strings (no `unsafeHTML`, no `innerHTML`).
- `unavailable`, `unknown` and deleted entities are shown as such, never as "off".
- Locks, garage doors, gates and alarms always ask for confirmation. For an alarm, typing its code is the answer.
  A code is never stored or logged.
- No CDN, no external fonts, no telemetry.
- Every schema change needs a migration on both sides (`schema.py`, `core/schema.ts`) and a test.
- All visible text is in `frontend/src/i18n/en.json` (card and views), `editor.en.json`, `alarm.en.json`,
  `energy.en.json`, `heat.en.json`, `people.en.json`, `wiring.en.json`, `security.en.json`, `media.en.json`, `presets.en.json`, `find.en.json` and `news.en.json` (only loaded when needed) or `translations/en.json` (Python).
  Every text is also in Polish and Swedish: `editor.pl.json` and `view.pl.json` (all others, by file), the same for `sv`, and
  `translations/pl.json`, `sv.json`. A test fails when one is missing. No plural forms: "Rooms: {count}" works everywhere.
  Never call `t()` while a file loads, because the language is not known then.
- Names and texts are what people would say, in all languages. Use the usual word that other programs have ("Conditional
  formatting", "Add rule"), not a description of how it works ("Look by condition"). Read each new text aloud before it ships.
- **The repo is public.** Everybody can read what is pushed, at once and also when it is deleted later. Look for
  personal data before every push, not after it.

## Commands

```bash
npm ci                 # install
npm run dev            # demo page on http://localhost:5173
npm run check          # lint, format check, type check, unit tests
npm run build          # build into custom_components/exo_floor_planner/frontend
npm run size           # check bundle size limits
npm run pack           # pack the built integration into exo_floor_planner.zip and check it
npm run pictures       # README pictures from the demo house (needs npm run dev)
npm run brand          # icon, logos and banner from the exo logo (add "-- quick" to try something)
npm run e2e            # Playwright tests against the demo page
npm run ha             # test Home Assistant in Docker on http://localhost:8123 (demo / demo)
npm run e2e:ha         # Playwright tests against that Home Assistant
ruff check . && ruff format --check .
pytest                 # needs requirements_test.txt in a Python 3.14 environment
```

## Working style

- Every progress message and every closing message has a small table: each open task, and how many percent of it are finished.
- Small commits with Conventional Commit messages.
- At the end of a milestone: run all checks, look at screenshots at phone, tablet and desktop
  size in light and dark, fix, commit, push, and report in plain sentences.
- Stop for the user's feedback after M3, M4 and M6.
- Do not say that something works unless it was run.

## Useful facts

- The editor builds on the 2D view (`ExoEditorCanvas extends ExoView2d`), so both look the same.
- Both views extend `view/plan-view.ts` (`ExoPlanView`): device buttons, taps, names and accessibility
  belong there, not in one of the views. How 3D works: `docs/PLAN.md`.
- The menus have two looks (`ui/menus.ts`). New things for the modern one go into `:host([modern])`; the classic one stays as it
  is. "Everything off" only touches what `canTurnOff` allows.
- 3D must stay idle when nothing changes. Every change goes through `PlanScene.invalidate()`. Tests count frames.
- After `npm run build`, restart the test Home Assistant: it remembers the names of the old files.
- What changes every second (power, countdown) has its own small element or canvas. It must not draw the plan again.
- A device with `planned.…` as its entity is not bought yet (`core/planned.ts`). Only the editor and the security view
  may show it: use `shownDevices` for everything else.
- Register elements only with `ui/define.ts`, because two of our files can need the same one.
- `HA_VERSION=2026.12 npm run ha` starts the oldest supported version.
- **A new version in `manifest.json` on `main` publishes a release to everybody**, without another click. Push it only
  when everything is tested. How: `docs/PLAN.md`.
- `tsconfig` allows ES2021 only. This keeps functions out that old wall tablets do not have.
- `npm run demo-plan` writes the demo house to `tests/fixtures`. Run it after changing it.
- `npm run samples` writes the invented DXF and PDF files for the import tests. The flat in them is
  `scripts/samples/home.ts`; tests compare the import with it. How the import works: `docs/PLAN.md`.
- A real plan for trying the import belongs in `local/`. Never copy its names, sizes or abbreviations
  into code, comments, tests or commit messages.

- Home Assistant docs source: `github.com/home-assistant/contributors.home-assistant.io`
  (`src/content/docs/marketplace/`, `src/content/docs/frontend/custom-ui/`).
- `__init__.py` has to stay harmless when somebody copies it into `custom_components` itself: an error there stops all
  custom integrations, also alarm systems. The real start is in `integration.py`.
- Home Assistant 2026.12 is the oldest supported version (`hacs.json`). Schemas use `probatio`, no longer `voluptuous`.
- Playwright is pinned to the version whose browser is preinstalled in the cloud container.
