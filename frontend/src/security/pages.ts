/** What the security window and its layer show: the same things, in the same colours. */
import {
  mdiCctv,
  mdiDoorClosed,
  mdiDoorOpen,
  mdiFire,
  mdiGasCylinder,
  mdiHelp,
  mdiLock,
  mdiLockOpenVariant,
  mdiMotionSensor,
  mdiShieldCheck,
  mdiShieldOffOutline,
  mdiSmokeDetectorVariant,
  mdiWater,
  mdiWaterAlert,
  mdiWindowClosedVariant,
  mdiWindowOpenVariant,
} from "@mdi/js";
import type { AlarmMode } from "../core/alarm.ts";
import { coverIsDoor, openContact, problemOf } from "../core/device-state.ts";
import { floorGeometry } from "../core/floor-geometry.ts";
import { locate, placedEntities } from "../core/locate.ts";
import {
  alarmPlaces,
  coverageOf,
  looksOutside,
  roomsWithoutSmoke,
  watchersOf,
  waysIn,
  type PlaceCoverage,
  type WayIn,
  type Watcher,
} from "../core/coverage.ts";
import { detectorsOf, type Danger, type Detector, type WayState } from "../core/security.ts";
import type { Seer } from "../core/sights.ts";
import type { Floor, Plan, Point } from "../core/types.ts";
import { sensorsAmong, type Guard } from "../data/alarm.ts";
import { areaOf } from "../data/entities.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { deviceName, entityName, problemName } from "../data/names.ts";
import { t as word } from "../i18n/index.ts";
import { t } from "../i18n/security.ts";

export const SECURITY_TABS = ["seen", "doors", "alarm", "smoke"] as const;
export type SecurityTab = (typeof SECURITY_TABS)[number];

export type Tone = "camera" | "motion" | "good" | "warn" | "bad" | "quiet";

/** Something with a place: one line in the window, and one sign on the plan. */
export interface Entry {
  readonly id: string;
  readonly floorId: string;
  readonly at: Point;
  readonly z: number;
  readonly icon: string;
  readonly tone: Tone;
  readonly name: string;
  /** Below the name. */
  readonly notes: readonly string[];
  /** At the end of the line. */
  readonly state: string;
  readonly planned: boolean;
}

export interface Group {
  readonly title: string;
  readonly text?: string;
  readonly entries: readonly Entry[];
}

/** What lies on the floor. */
export interface Ground {
  /** What cameras and sensors see. With the id of its entry. */
  readonly seen: readonly {
    readonly id: string;
    readonly kind: Seer;
    readonly planned: boolean;
    readonly area: readonly Point[];
  }[];
  /** Stripes where nobody looks: these places without what is seen. */
  readonly blind: readonly (readonly Point[])[];
  /** No stripes here: walls, and holes in the floor. */
  readonly notBlind: readonly (readonly Point[])[];
  /** Rooms in one colour. */
  readonly rooms: readonly { readonly points: readonly Point[]; readonly tone: Tone }[];
}

export interface Page {
  readonly groups: readonly Group[];
  readonly ground: Ground;
  /** On the first tab. */
  readonly coverage: readonly PlaceCoverage[];
  /** Whether there are cameras and motion sensors, so that one can choose. */
  readonly kinds: readonly Seer[];
  /** One sentence at the top. */
  readonly summary: string;
  /** Open doors for the buttons of the floors. */
  readonly counts: ReadonlyMap<string, number>;
}

const NO_GROUND: Ground = { seen: [], blind: [], notBlind: [], rooms: [] };
const EMPTY: Page = {
  groups: [],
  ground: NO_GROUND,
  coverage: [],
  kinds: [],
  summary: "",
  counts: new Map(),
};

const inRoom = (name: string, room: string | undefined): string =>
  room && !name.toLowerCase().includes(room.toLowerCase()) ? t("in_room", { name, room }) : name;

// ---------------------------------------------------------------------------------------
// Who sees what

export function seenPage(hass: HomeAssistant, floor: Floor, who: Seer | "all"): Page {
  const geometry = floorGeometry(floor);
  const all = watchersOf(geometry, hass.states);
  const kinds = (["camera", "motion"] as const).filter((k) => all.some((w) => w.kind === k));
  const watchers = kinds.length > 1 && who !== "all" ? all.filter((w) => w.kind === who) : all;
  const working = watchers.filter((w) => !w.blind);
  const garden = looksOutside(geometry, working) ? geometry.grounds : [];
  return {
    ...EMPTY,
    kinds,
    coverage: coverageOf(geometry, watchers),
    groups: [
      {
        title: t("watchers"),
        ...(watchers.length === 0 ? { text: t("no_watchers") } : {}),
        entries: watchers.map((w) => watcherEntry(hass, floor, w)),
      },
    ],
    ground: {
      ...NO_GROUND,
      seen: working.map(({ device, kind, planned, area }) => ({
        id: device.id,
        kind,
        planned,
        area,
      })),
      blind: [
        ...garden.filter(({ ground }) => ground.name).map(({ ground }) => ground.points),
        ...geometry.rooms.map((r) => r.inner),
      ],
      notBlind: [...geometry.walls.map((w) => w.outline), ...floor.holes.map((h) => h.points)],
    },
  };
}

function watcherEntry(hass: HomeAssistant, floor: Floor, w: Watcher): Entry {
  const { device, kind } = w;
  const problem = problemOf(hass.states[device.entity_id]);
  return {
    id: device.id,
    floorId: floor.id,
    at: [device.x, device.y],
    z: device.z,
    icon: kind === "camera" ? mdiCctv : mdiMotionSensor,
    tone: w.blind ? "bad" : kind,
    name: deviceName(hass, device),
    notes: [
      w.planned && device.label ? t("planned") : "",
      w.assumed ? t("assumed") : "",
      w.blind ? t("blind", { reason: problem ? problemName(problem) : t("off") }) : "",
      w.active ? t("active") : "",
    ].filter(Boolean),
    state: "",
    planned: w.planned,
  };
}

// ---------------------------------------------------------------------------------------
// Doors and windows

const WAY_TONE: Readonly<Record<WayState, Tone>> = {
  open: "bad",
  unlocked: "warn",
  problem: "warn",
  no_sensor: "quiet",
  closed: "good",
  locked: "good",
};
/** The most urgent first. */
const WAY_ORDER: readonly WayState[] = [
  "open",
  "unlocked",
  "problem",
  "no_sensor",
  "closed",
  "locked",
];

function wayIcon({ state, opening }: WayIn): string {
  const isWindow = opening.type === "window";
  if (state === "open") return isWindow ? mdiWindowOpenVariant : mdiDoorOpen;
  if (state === "unlocked") return mdiLockOpenVariant;
  if (state === "locked") return mdiLock;
  if (state === "problem") return mdiHelp;
  return isWindow ? mdiWindowClosedVariant : mdiDoorClosed;
}

export function doorsPage(hass: HomeAssistant, plan: Plan): Page {
  const counts = new Map<string, number>();
  let without = 0;
  let known = 0;
  const groups = plan.floors.flatMap((floor): Group[] => {
    const geometry = floorGeometry(floor);
    const ways = waysIn(geometry, hass.states, watchersOf(geometry, hass.states));
    if (ways.length === 0) return [];
    counts.set(
      floor.id,
      // A passage without a door is always open. That is no news.
      ways.filter((w) => isUrgent(w)).length,
    );
    without += ways.filter((w) => w.state === "no_sensor").length;
    known += ways.filter((w) => w.state !== "no_sensor").length;
    const entries = [...ways]
      .sort((a, b) => WAY_ORDER.indexOf(a.state) - WAY_ORDER.indexOf(b.state))
      .map((way): Entry => {
        const { opening, roomName, state, watchedBy } = way;
        const sensor =
          openContact(opening, hass.states) ??
          opening.lock_entity ??
          (coverIsDoor(opening) ? opening.cover_entity : null);
        const kind = word(`opening.${opening.type}`);
        const names = watchedBy.map((w) => deviceName(hass, w.device)).join(", ");
        return {
          id: `${floor.id}:${opening.id}`,
          floorId: floor.id,
          at: way.at,
          z: way.z,
          icon: wayIcon(way),
          tone: WAY_TONE[state],
          name: inRoom(sensor ? entityName(hass, sensor) : kind, roomName),
          notes: [names ? t("way.seen_by", { names }) : t("way.not_seen")],
          state: t(`way.${state}`),
          planned: false,
        };
      });
    return [{ title: floor.name, entries }];
  });
  const open = [...counts.values()].reduce((sum, n) => sum + n, 0);
  const sum =
    groups.length === 0
      ? t("doors.none")
      : [
          open > 0 ? t("doors.sum_open", { count: open }) : known > 0 ? t("doors.sum_ok") : "",
          without > 0 ? t("doors.no_sensors", { count: without }) : "",
        ]
          .filter(Boolean)
          .join(" · ");
  return { ...EMPTY, groups, counts, summary: sum };
}

const isUrgent = ({ state, opening }: WayIn): boolean =>
  (state === "open" && opening.type !== "opening") || state === "unlocked";

// ---------------------------------------------------------------------------------------
// Alarm

/** `null`: the alarm does not tell. */
export type Guards = readonly Guard[] | "loading" | null;

export function alarmPage(
  hass: HomeAssistant,
  plan: Plan,
  floor: Floor,
  guards: Guards,
  mode: AlarmMode | null,
): Page {
  if (!plan.alarm_entity) return { ...EMPTY, summary: t("alarm.none") };
  if (guards === "loading") return { ...EMPTY, summary: t("alarm.loading") };
  const could = new Set(sensorsAmong(hass, placedEntities(plan)).sensors);
  const used = guards?.filter((g) => g.always || (mode !== null && g.modes.includes(mode)));
  const watched = new Map(
    used ? used.map((g) => [g.entityId, g] as const) : [...could].map((id) => [id, null] as const),
  );
  const isOn = (id: string): boolean => watched.has(id);

  const entry = (id: string): Entry | null => {
    const spot = locate(plan, id, areaOf(hass, id));
    if (!spot) return null;
    const guard = watched.get(id);
    return {
      id,
      ...spot,
      icon: isOn(id) ? mdiShieldCheck : mdiShieldOffOutline,
      tone: isOn(id) ? "good" : "quiet",
      name: entityName(hass, id),
      notes: guard?.always ? [t("alarm.always")] : [],
      state: "",
      planned: false,
    };
  };
  const zones = new Map<string, string[]>();
  for (const [id, guard] of watched) {
    const zone = guard?.zone ?? "";
    zones.set(zone, [...(zones.get(zone) ?? []), id]);
  }
  const groups = [...zones].map(([zone, ids]): Group => {
    const entries = ids.flatMap((id) => entry(id) ?? []);
    const elsewhere = ids.filter((id) => !locate(plan, id, areaOf(hass, id)));
    const names = elsewhere.map((id) => entityName(hass, id)).join(", ");
    return {
      title:
        zone && zones.size > 1
          ? t("alarm.zone", { zone })
          : guards
            ? t("alarm.watched")
            : t("tab.alarm"),
      entries,
      ...(names ? { text: t("alarm.elsewhere", { names }) } : {}),
    };
  });
  const leftOut = guards ? [...could].filter((id) => !isOn(id)) : [];
  if (leftOut.length > 0) {
    groups.push({ title: t("alarm.left_out"), entries: leftOut.flatMap((id) => entry(id) ?? []) });
  }
  const zoneRooms = new Set(
    alarmPlaces(floorGeometry(floor), new Set(watched.keys())).flatMap((p) => p.roomId ?? []),
  );
  return {
    ...EMPTY,
    groups,
    summary: !guards ? t("alarm.unknown") : watched.size === 0 ? t("alarm.nothing") : "",
    ground: {
      ...NO_GROUND,
      rooms: floorGeometry(floor)
        .rooms.filter((r) => zoneRooms.has(r.room.id))
        .map((r) => ({ points: r.inner, tone: "good" })),
    },
  };
}

// ---------------------------------------------------------------------------------------
// Smoke and water

const DETECTOR_ICON: Readonly<Record<Danger, readonly [quiet: string, alert: string]>> = {
  smoke: [mdiSmokeDetectorVariant, mdiFire],
  gas: [mdiGasCylinder, mdiGasCylinder],
  water: [mdiWater, mdiWaterAlert],
};

export function smokePage(hass: HomeAssistant, floor: Floor): Page {
  const geometry = floorGeometry(floor);
  const detectors = detectorsOf(floor, hass.states);
  const missing = new Set(roomsWithoutSmoke(floor, detectors).map((r) => r.id));
  const roomName = (id: string | null): string | undefined =>
    floor.rooms.find((r) => r.id === id)?.name;
  const entry = (d: Detector): Entry => ({
    id: d.device.id,
    floorId: floor.id,
    at: [d.device.x, d.device.y],
    z: d.device.z,
    icon: DETECTOR_ICON[d.kind][d.alert ? 1 : 0],
    tone: d.alert ? "bad" : d.problem ? "warn" : "good",
    name: inRoom(deviceName(hass, d.device), roomName(d.roomId)),
    notes: d.planned && d.device.label ? [t("planned")] : [],
    state: d.alert
      ? t(`smoke.${d.kind}`)
      : d.problem
        ? problemName(d.problem)
        : d.planned
          ? ""
          : t("smoke.quiet"),
    planned: d.planned,
  });
  const names = floor.rooms.filter((r) => missing.has(r.id)).map((r) => r.name || t("no_name"));
  return {
    ...EMPTY,
    groups: [
      {
        title: t("smoke.detectors"),
        entries: detectors.map(entry),
        ...(detectors.length === 0 ? { text: t("smoke.none") } : {}),
      },
      ...(floor.rooms.length > 0
        ? [
            {
              title: t("smoke.missing"),
              text: names.length > 0 ? names.join(", ") : t("smoke.all"),
              entries: [],
            },
          ]
        : []),
    ],
    ground: {
      ...NO_GROUND,
      blind: geometry.rooms.filter((r) => missing.has(r.room.id)).map((r) => r.inner),
      notBlind: floor.holes.map((h) => h.points),
      rooms: geometry.rooms
        .filter((r) => !missing.has(r.room.id))
        .map((r) => ({ points: r.inner, tone: "good" })),
    },
  };
}
