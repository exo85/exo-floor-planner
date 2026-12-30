import { describe, expect, it } from "vitest";
import { entitiesOf } from "../../../src/core/device-state.ts";
import { addDevice, addFurniture, emptyPlan, takeOver, updateItem } from "../../../src/core/ops.ts";
import { pieceButtons } from "../../../src/core/piece-buttons.ts";
import { linkedDevices, pieceOfLinked, shownDevices } from "../../../src/core/plates.ts";
import type { Device, ExtraValue, Floor, Furniture } from "../../../src/core/types.ts";

const POWER: ExtraValue = { entity: "sensor.washer_power", name: null, period: null };
const ENERGY: ExtraValue = { entity: "sensor.washer_energy", name: "Used", period: "month" };
const empty = emptyPlan("Home", "Ground").floors[0]!;

const withPiece = (type: string, patch: Partial<Furniture>, floor: Floor = empty): Floor => {
  const added = addFurniture(floor, type, [2, 3]);
  return updateItem(added.floor, { kind: "furniture", id: added.id }, patch);
};
const withDevice = (entity: string, patch: Partial<Device> = {}, floor: Floor = empty): Floor => {
  const added = addDevice(floor, entity, [1, 1]);
  return updateItem(added.floor, { kind: "device", id: added.id }, patch);
};

describe("what a piece of furniture tells about its device", () => {
  it("is nothing until somebody asks for it", () => {
    expect(linkedDevices(withPiece("washing_machine", { entity: "switch.washer" }))).toEqual([]);
    const lonely = withPiece("washing_machine", { show_state: true, values: [POWER] });
    expect(linkedDevices(lonely)).toEqual([]);
    const planned = withPiece("washing_machine", { entity: "planned.smoke", show_state: true });
    expect(linkedDevices(planned)).toEqual([]);
  });

  it("is its state with more values, on top of the piece", () => {
    const floor = withPiece("washing_machine", {
      entity: "switch.washer",
      show_state: true,
      values: [POWER, ENERGY],
      show_period: false,
    });
    const piece = floor.furniture[0]!;
    const [plate, ...others] = linkedDevices(floor);
    expect(others).toEqual([]);
    expect(plate).toMatchObject({
      entity_id: "switch.washer",
      x: 2,
      y: 3,
      z: piece.z + piece.h,
      plate: "state",
      values: [POWER, ENERGY],
      show_period: false,
    });
    expect(pieceOfLinked(plate!.id)).toBe(piece.id);
    expect(pieceOfLinked("d1")).toBeNull();
    expect(shownDevices(floor)).toEqual([plate]);
  });

  it("can also be only the values", () => {
    const floor = withPiece("fridge", { entity: "switch.fridge", values: [POWER] });
    expect(linkedDevices(floor)[0]).toMatchObject({ plate: "values" });
  });

  it("goes into the button of a player, which is there anyway", () => {
    const floor = withPiece("tv", {
      entity: "media_player.tv",
      show_state: true,
      values: [POWER],
    });
    const all = linkedDevices(floor);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ entity_id: "media_player.tv", values: [POWER] });
    expect(all[0]!.plate).toBeUndefined();
  });

  it("changes when one of its values changes", () => {
    const floor = withDevice(
      "switch.plug",
      { values: [ENERGY] },
      withPiece("washing_machine", { entity: "switch.washer", values: [POWER] }),
    );
    expect([...entitiesOf(floor)].sort()).toEqual([
      "sensor.washer_energy",
      "sensor.washer_power",
      "switch.plug",
      "switch.washer",
    ]);
  });
});

describe("a tap on a piece with a plug", () => {
  const tapOf = (floor: Floor): string | undefined =>
    pieceButtons(floor)[0]!.device.tap_action?.action;

  it("does not cut the power of a fridge", () => {
    expect(tapOf(withPiece("fridge", { entity: "switch.fridge" }))).toBe("more-info");
  });

  it("still switches lamps, and everything that is a light", () => {
    expect(tapOf(withPiece("floor_lamp", { entity: "switch.lamp" }))).toBeUndefined();
    expect(tapOf(withPiece("sofa", { entity: "light.sofa" }))).toBeUndefined();
  });

  it("does what somebody has chosen for it", () => {
    const tap_action = { action: "toggle" } as const;
    expect(tapOf(withPiece("fridge", { entity: "switch.fridge", tap_action }))).toBe("toggle");
    const icon = withDevice("switch.fridge", { tap_action });
    expect(tapOf(withPiece("fridge", { entity: "switch.fridge" }, icon))).toBe("toggle");
  });
});

describe("one button instead of two", () => {
  const plan = emptyPlan("Home", "Ground");
  const floor = withDevice(
    "sensor.plug_energy",
    { period: "month", show_period: false },
    withDevice("switch.plug"),
  );
  const [plug, energy] = floor.devices as [Device, Device];
  const from = { floorId: floor.id, id: energy.id };
  const both = { ...plan, floors: [floor] };

  it("takes the value over, with the time that it is about", () => {
    const next = takeOver(both, floor.id, { kind: "device", id: plug.id }, from);
    expect(next.floors[0]!.devices).toEqual([
      {
        ...plug,
        values: [{ entity: "sensor.plug_energy", name: null, period: "month" }],
        show_period: false,
      },
    ]);
  });

  it("works for furniture as well, also with a button on another floor", () => {
    const upstairs = { ...withPiece("fridge", { entity: "switch.plug" }), id: "up" };
    const two = { ...plan, floors: [floor, upstairs] };
    const piece = upstairs.furniture[0]!;
    const next = takeOver(two, "up", { kind: "furniture", id: piece.id }, from);
    expect(next.floors[0]!.devices.map((d) => d.id)).toEqual([plug.id]);
    expect(next.floors[1]!.furniture[0]!.values.map((v) => v.entity)).toEqual([
      "sensor.plug_energy",
    ]);
  });

  it("brings the other values of that button along, but none twice and not too many", () => {
    const value = (n: number): ExtraValue => ({ entity: `sensor.v${n}`, name: null, period: null });
    const devices = [
      { ...plug, values: [value(1)] },
      { ...energy, values: [value(1), value(2), value(3)] },
    ];
    const full = { ...plan, floors: [{ ...floor, devices }] };
    const next = takeOver(full, floor.id, { kind: "device", id: plug.id }, from);
    expect(next.floors[0]!.devices[0]!.values.map((v) => v.entity)).toEqual([
      "sensor.v1",
      "sensor.plug_energy",
      "sensor.v2",
      "sensor.v3",
    ]);
  });

  it("leaves everything as it is when there is no more space", () => {
    const value = (n: number): ExtraValue => ({ entity: `sensor.v${n}`, name: null, period: null });
    const full = {
      ...plan,
      floors: [{ ...floor, devices: [{ ...plug, values: [1, 2, 3, 4].map(value) }, energy] }],
    };
    expect(takeOver(full, floor.id, { kind: "device", id: plug.id }, from)).toBe(full);
  });
});
