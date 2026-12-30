import { describe, expect, it } from "vitest";
import { buildDemoPlan } from "../../../../preview/demo/build-plan.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { lampsOf } from "../../../src/core/lamps.ts";
import { glowsOf, isLampPiece, litParts, pieceButtons } from "../../../src/core/piece-buttons.ts";
import type { States } from "../../../src/core/device-state.ts";
import type { Device, Floor, Furniture } from "../../../src/core/types.ts";

const first = buildDemoPlan().floors[0]!;
const place = first.devices[0]!;
const own = (entity_id: string, more: Partial<Device> = {}): Device => ({
  ...place,
  id: "own",
  entity_id,
  x: 4,
  y: 4,
  display: "auto",
  tap_action: null,
  hold_action: null,
  ...more,
});
const piece = (type: string, entity: string | null, more: Partial<Furniture> = {}): Furniture => ({
  ...first.furniture[0]!,
  id: type,
  type,
  entity,
  x: 2,
  y: 2,
  z: 0,
  w: 0.4,
  d: 0.4,
  h: 1.6,
  rotation: 0,
  ...more,
});
const home = (furniture: Furniture[], devices: Device[] = []): Floor => ({
  ...first,
  devices,
  furniture,
});
const states = (...all: [id: string, state: string, attributes?: object][]): States =>
  Object.fromEntries(
    all.map(([entity_id, state, attributes = {}]) => [
      entity_id,
      { entity_id, state, attributes, last_changed: "", last_updated: "" },
    ]),
  ) as unknown as States;

describe("furniture as a button", () => {
  it("is every piece that is linked to something one can switch", () => {
    const floor = home([
      piece("floor_lamp", "light.a"),
      piece("sofa", "switch.b"),
      piece("tv", "media_player.c"),
      piece("fridge", "sensor.d"),
      piece("pouf", null),
      piece("wardrobe", "planned.light"),
    ]);
    expect(pieceButtons(floor).map((b) => [b.piece.id, b.device.entity_id])).toEqual([
      ["floor_lamp", "light.a"],
      ["sofa", "switch.b"],
    ]);
  });

  it("lets several pieces switch the same light", () => {
    const floor = home([piece("floor_lamp", "light.a"), piece("table_lamp", "light.a")]);
    expect(new Set(pieceButtons(floor).map((b) => b.device.id)).size).toBe(2);
  });

  it("does what one has chosen for the icon of the light", () => {
    const tap_action = { action: "more-info" } as const;
    const floor = home([piece("floor_lamp", "light.a")], [own("light.a", { tap_action })]);
    expect(pieceButtons(floor)[0]!.device).toMatchObject({ tap_action, x: 2, y: 2 });
  });
});

describe("the light of furniture", () => {
  const on = states(["light.a", "on", { brightness: 255 }], ["switch.b", "on"]);
  const lampsIn = (floor: Floor, now = on): Point2[] =>
    lampsOf(floorGeometry(floor), now).map((l) => [l.device.x, l.device.y]);
  type Point2 = [number, number];

  it("shines from the lamp when there is no icon", () => {
    expect(lampsIn(home([piece("floor_lamp", "light.a")]))).toEqual([[2, 2]]);
    expect(lampsIn(home([piece("floor_lamp", "light.a")]), states(["light.a", "off"]))).toEqual([]);
  });

  it("does not shine twice when there is also an icon", () => {
    expect(lampsIn(home([piece("floor_lamp", "light.a")], [own("light.a")]))).toEqual([[4, 4]]);
  });

  it("shines from the lamp when only the light of the icon is shown", () => {
    const hidden = own("light.a", { display: "hidden" });
    expect(lampsIn(home([piece("floor_lamp", "light.a")], [hidden]))).toEqual([[2, 2]]);
  });

  it("comes from where the lamp hangs, and not from its foot", () => {
    const arc = piece("arc_lamp", "light.a", { w: 0.4, d: 1.5, h: 1.95, rotation: 90 });
    const [[x, y]] = lampsIn(home([arc])) as [Point2];
    expect(x).toBeCloseTo(2 - 0.55);
    expect(y).toBeCloseTo(2);
  });

  it("also comes from a lamp on a smart plug, but not from a coffee machine", () => {
    expect(lampsIn(home([piece("floor_lamp", "switch.b")]))).toHaveLength(1);
    expect(lampsIn(home([piece("sofa", "switch.b")]))).toEqual([]);
  });
});

describe("what glows on a piece", () => {
  it("is the shade of a lamp", () => {
    expect(litParts(piece("floor_lamp", null)).map((p) => p.tone)).toEqual(["shade"]);
    expect(isLampPiece("floor_lamp")).toBe(true);
    for (const type of ["stone_lantern", "ball_lamps", "spot_light", "chandelier", "candles"]) {
      expect(isLampPiece(type), type).toBe(true);
    }
    for (const type of ["sofa", "fridge", "car", "wardrobe"]) {
      expect(isLampPiece(type), type).toBe(false);
    }
  });

  it("has the colour of the light, and nothing glows that is off or not there", () => {
    const floor = home([
      piece("floor_lamp", "light.a"),
      piece("sofa", "switch.b"),
      piece("table_lamp", "light.off"),
      piece("desk_lamp", "light.gone"),
    ]);
    const now = states(
      ["light.a", "on", { rgb_color: [10, 20, 200], color_mode: "rgb" }],
      ["switch.b", "on"],
      ["light.off", "off"],
      ["light.gone", "unavailable"],
    );
    expect(glowsOf(floor, now).map((g) => [g.piece.id, g.color, g.isRim])).toEqual([
      ["floor_lamp", [10, 20, 200], false],
      ["sofa", expect.any(Array), true],
    ]);
    expect(glowsOf(floor, null)).toEqual([]);
  });
});
