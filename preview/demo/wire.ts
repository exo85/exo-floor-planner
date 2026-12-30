/** The electrical installation of the demo house. All of it is invented. */
import type { Circuit, Plan, Point, WiringKind } from "../../frontend/src/core/types.ts";
import {
  addCircuit,
  addWiring,
  placeWiring,
  setCircuit,
  toggleControl,
  updateCircuit,
} from "../../frontend/src/core/wiring.ts";
import { updateFloor } from "../../frontend/src/core/ops.ts";

type Spot = readonly [
  floor: number,
  kind: WiringKind,
  x: number,
  y: number,
  count?: number,
  label?: string,
];

interface Breaker extends Partial<Circuit> {
  readonly name: string;
  readonly points: readonly Spot[];
}

const BREAKERS: readonly Breaker[] = [
  {
    name: "Living room",
    amps: 16,
    rcd: "RCD 1",
    entities: [
      "light.living_room_floor_lamp",
      "light.living_room_tv_strip",
      "media_player.living_room",
    ],
    points: [
      [0, "socket", 1.2, 4.95, 3, "Behind the TV"],
      [0, "socket", 5.75, 4.4, 2],
      [0, "socket", 0.3, 1.2, 2],
    ],
  },
  {
    name: "Kitchen sockets",
    amps: 16,
    rcd: "RCD 1",
    entities: ["switch.coffee_machine", "light.kitchen_counter"],
    points: [
      [0, "socket", 7.4, 0.3, 3, "Above the worktop"],
      [0, "socket", 10.75, 2.4, 2],
    ],
  },
  {
    name: "Dishwasher",
    amps: 16,
    rcd: "RCD 1",
    entity: "sensor.dishwasher_power",
    points: [[0, "appliance", 6.45, 0.3]],
  },
  {
    name: "Washing machine",
    amps: 16,
    rcd: "RCD 2",
    entity: "switch.washing_machine",
    entities: ["switch.washing_machine"],
    points: [[0, "appliance", 10.3, 6.15]],
  },
  {
    name: "Lights ground floor",
    amps: 10,
    rcd: "RCD 2",
    entities: [
      "light.living_room_ceiling",
      "light.kitchen_ceiling",
      "light.hall_ceiling",
      "light.toilet_light",
      "light.utility_room_light",
      "light.garage_light",
    ],
    points: [],
  },
  {
    name: "Study",
    amps: 16,
    rcd: "RCD 2",
    entities: ["light.study_desk_lamp"],
    points: [
      [0, "socket", 0.3, 7.6, 4, "Desk"],
      [0, "socket", 3.4, 7.4, 2],
    ],
  },
  {
    name: "Car charger",
    amps: 32,
    rcd: "RCD 3",
    entity: "sensor.wallbox_power",
    points: [[0, "appliance", 14.6, 4.3]],
  },
  {
    name: "First floor sockets",
    amps: 16,
    rcd: "RCD 3",
    entities: ["light.bedside_lamp", "light.guest_room_lamp"],
    points: [
      [1, "socket", 0.3, 1, 2],
      [1, "socket", 0.3, 3.4, 2],
      [1, "socket", 8.2, 1.4, 3, "Desk"],
      [1, "socket", 9.6, 4.5, 3, "Desk"],
    ],
  },
  {
    name: "Lights upstairs",
    amps: 10,
    rcd: "RCD 3",
    entities: [
      "light.bedroom_ceiling",
      "light.bathroom_mirror",
      "fan.bathroom_fan",
      "light.blue_room_ceiling",
      "light.green_room_ceiling",
      "light.landing_light",
      "light.studio_ceiling",
      "light.storage_light",
    ],
    points: [],
  },
  {
    name: "Attic",
    amps: 16,
    rcd: "RCD 3",
    entities: ["light.studio_desk_lamp", "light.cinema_strip", "switch.server_rack"],
    points: [
      [2, "socket", 0.3, 2.6, 3],
      [2, "socket", 10.6, 5.2, 4],
    ],
  },
];

/** Each hangs on the breaker of its lamps. */
const SWITCHES: readonly { at: Spot; breaker: string; lamps: readonly string[] }[] = [
  {
    at: [0, "switch", 5.8, 2.2, 2, "By the door to the kitchen"],
    breaker: "Lights ground floor",
    lamps: ["light.living_room_ceiling", "light.kitchen_ceiling"],
  },
  { at: [0, "switch", 7.4, 8.2], breaker: "Lights ground floor", lamps: ["light.hall_ceiling"] },
  // Two for the same lamp, one at each end of the stairs.
  {
    at: [0, "switch", 3.8, 5.6, 1, "Foot of the stairs"],
    breaker: "Lights upstairs",
    lamps: ["light.landing_light"],
  },
  { at: [1, "switch", 5.2, 4.4], breaker: "Lights upstairs", lamps: ["light.landing_light"] },
  { at: [1, "switch", 4.3, 3.4], breaker: "Lights upstairs", lamps: ["light.bedroom_ceiling"] },
  { at: [2, "switch", 5.8, 3], breaker: "Lights upstairs", lamps: ["light.studio_ceiling"] },
];

const NETWORK: readonly Spot[] = [
  [0, "network", 1.7, 4.95, 2, "Behind the TV"],
  [0, "antenna", 2.6, 4.95],
  [0, "network", 0.3, 7, 2],
  [1, "network", 8.2, 1.9],
  [2, "network", 0.3, 1.8, 2],
];

/** Somebody still has to find out about this one. */
const FORGOTTEN: Spot = [0, "socket", 11.2, 7.6, 1, "Old socket"];

export function wireDemo(plan: Plan): Plan {
  let next = plan;
  const put = ([i, kind, x, y, count = 1, label]: Spot, circuit: string | null): string => {
    const floor = next.floors[i]!;
    const at: Point = placeWiring(floor, kind, [x, y], 0.6);
    const added = addWiring(next, floor.id, kind, at, circuit);
    next = updateFloor(added.plan, floor.id, (f) => ({
      ...f,
      wiring: f.wiring.map((w) => (w.id === added.id ? { ...w, count, label: label ?? null } : w)),
    }));
    return added.id;
  };
  const ids = new Map<string, string>();
  for (const { points, entities = [], ...rest } of BREAKERS) {
    const { plan: more, id } = addCircuit(next);
    next = updateCircuit(more, id, rest);
    ids.set(rest.name, id);
    for (const entity of entities) next = setCircuit(next, entity, id);
    for (const spot of points) put(spot, id);
  }
  for (const { at, breaker, lamps } of SWITCHES) {
    const id = put(at, ids.get(breaker)!);
    for (const lamp of lamps) next = toggleControl(next, id, lamp);
  }
  for (const spot of NETWORK) put(spot, null);
  put(FORGOTTEN, null);
  return next;
}
