import { describe, expect, it } from "vitest";
import type { States } from "../../../src/core/device-state.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { fades, lampsOf, trialOf, type Lamp } from "../../../src/core/lamps.ts";
import { addDevice, addFurniture, addRoom, emptyPlan, updateItem } from "../../../src/core/ops.ts";
import type { Device, Floor, Furniture, Point } from "../../../src/core/types.ts";

const room = (w: number, d: number): Floor =>
  addRoom(emptyPlan("Home", "Ground").floors[0]!, [
    [0, 0],
    [w, 0],
    [w, d],
    [0, d],
  ]).floor;

const lit = (floor: Floor, brightness = 255): Lamp[] => {
  const state = {
    state: "on",
    attributes: { brightness, color_mode: "color_temp", color_temp_kelvin: 3000 },
  };
  return lampsOf(floorGeometry(floor), {
    "light.a": state,
    "light.b": state,
    "switch.a": state,
  } as unknown as States);
};

const withLight = (floor: Floor, at: Point, patch: Partial<Device> = {}): Floor => {
  const added = addDevice(floor, "light.a", at);
  return updateItem(added.floor, { kind: "device", id: added.id }, patch);
};
const withLamp = (floor: Floor, type: string, at: Point, patch: Partial<Furniture>): Floor => {
  const added = addFurniture(floor, type, at);
  return updateItem(
    added.floor,
    { kind: "furniture", id: added.id },
    { entity: "light.a", ...patch },
  );
};

/** How bright it is at this distance, from 0 to 1. */
const at = (lamp: Lamp, metres: number): number => {
  const part = metres / lamp.radius;
  const stops = fades(lamp, "solid");
  const next = stops.findIndex(([offset]) => offset >= part);
  if (next < 0) return 0;
  if (next === 0) return stops[0]![1];
  const [[a, from], [b, to]] = [stops[next - 1]!, stops[next]!];
  return from + ((to - from) * (part - a)) / (b - a);
};

describe("the light of lamps", () => {
  it("reaches the corners of a large room, and is as usual in a small one", () => {
    const large = lit(withLight(room(5, 9), [2.5, 3]))[0]!;
    expect(at(large, Math.hypot(2.5, 6))).toBeGreaterThan(0.08);
    expect(lit(withLight(room(3, 3), [1.5, 1.5]))[0]!.radius).toBe(5);
  });

  it("of a small lamp does not fill a large room", () => {
    const [lamp] = lit(withLamp(room(9, 9), "table_lamp", [2, 2], {}));
    expect(lamp!.radius).toBe(5);
    const [pendant] = lit(withLamp(room(9, 9), "pendant_lamp", [2, 2], {}));
    expect(pendant!.radius).toBeGreaterThan(9);
  });

  it("does not grow without end in a hall", () => {
    expect(lit(withLight(room(60, 40), [2, 2]))[0]!.radius).toBeLessThanOrEqual(14);
  });

  it("is as strong as somebody has chosen", () => {
    const of = (light: number | null): Lamp =>
      lit(withLight(room(5, 5), [2.5, 2.5], { light }))[0]!;
    const [low, usual, high] = [of(40), of(null), of(250)];
    expect(of(100)).toEqual({ ...usual, device: of(100).device });
    for (const metres of [0, 1, 2, 3.5]) {
      expect(at(low, metres)).toBeLessThan(at(usual, metres));
      expect(at(high, metres)).toBeGreaterThanOrEqual(at(usual, metres));
    }
    expect(at(high, 3)).toBeGreaterThan(1.6 * at(usual, 3));
    // Nothing is brighter than full light.
    expect(at(high, 0)).toBeLessThanOrEqual(1);
  });

  it("still follows the brightness of the lamp", () => {
    const floor = withLight(room(5, 5), [2.5, 2.5], { light: 200 });
    expect(at(lit(floor, 60)[0]!, 1.5)).toBeLessThan(at(lit(floor)[0]!, 1.5));
  });

  it("of a lamp without an icon has the strength of the lamp, or of its hidden icon", () => {
    const lamp = withLamp(room(5, 5), "floor_lamp", [1, 1], { light: 50 });
    expect(lit(lamp)[0]!.power).toBe(0.5);
    const both = withLight(withLamp(room(5, 5), "floor_lamp", [1, 1], {}), [2, 2], {
      display: "hidden",
      light: 300,
    });
    expect(lit(both).map((l) => l.power)).toEqual([3]);
  });

  it("becomes weaker with the distance, and ends", () => {
    for (const light of [10, 100, 400]) {
      const stops = fades(lit(withLight(room(5, 5), [2.5, 2.5], { light }))[0]!, "flat");
      expect(stops.map(([, k]) => k)).toEqual(stops.map(([, k]) => k).sort((a, b) => b - a));
      expect(stops[stops.length - 1]).toEqual([1, 0]);
    }
  });

  it("can be tried in the editor: only the selected lamp is on, as bright as it can be", () => {
    const { floor, id } = addFurniture(withLight(room(5, 5), [1, 1]), "floor_lamp", [3, 3]);
    const linked = updateItem(floor, { kind: "furniture", id }, { entity: "switch.a" });
    const lamp = linked.devices[0]!;
    const states = {
      "light.a": { state: "on", attributes: { brightness: 20, rgb_color: [255, 0, 0] } },
    } as unknown as States;

    const trial = trialOf(linked, { kind: "device", id: lamp.id }, states)!;
    expect(Object.keys(trial)).toEqual(["light.a"]);
    const [light] = lampsOf(floorGeometry(linked), trial);
    expect(light!.brightness).toBe(1);
    expect(light!.color).toEqual([255, 0, 0]);

    expect(Object.keys(trialOf(linked, { kind: "furniture", id }, null)!)).toEqual(["switch.a"]);
    // A lamp without a link, a socket and a room have no light.
    expect(trialOf(floor, { kind: "furniture", id }, null)).toBeNull();
    const socket = addDevice(floor, "switch.b", [1, 1]);
    expect(trialOf(socket.floor, { kind: "device", id: socket.id }, null)).toBeNull();
    expect(trialOf(floor, { kind: "room", id: floor.rooms[0]!.id }, null)).toBeNull();
  });
});
