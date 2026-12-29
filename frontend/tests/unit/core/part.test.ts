import { describe, expect, test } from "vitest";
import { entitiesInRoom, onlyRooms } from "../../../src/core/part.ts";
import { addDevice, addWall, updateItem } from "../../../src/core/ops.ts";
import type { Floor } from "../../../src/core/types.ts";
import type { HomeAssistant } from "../../../src/data/hass.ts";
import { nameInRoom } from "../../../src/data/names.ts";
import { roomEntities } from "../../../src/data/room-entities.ts";
import { sampleHome } from "../../../../scripts/samples/home.ts";

function home(): Floor {
  let floor = sampleHome();
  for (const [id, at] of [
    ["light.living", [2, 2]],
    ["sensor.living", [3, 1]],
    ["light.kitchen", [7, 1.5]],
  ] as const) {
    ({ floor } = addDevice(floor, id, at));
  }
  // A blind at the living room window, and a lock at the front door in the hall.
  const at = (type: string, x: number): string =>
    floor.openings.find((o) => {
      const wall = floor.walls.find((w) => w.id === o.wall_id)!;
      return o.type === type && (wall.a[0] === x || wall.b[0] === x);
    })!.id;
  floor = updateItem(
    floor,
    { kind: "opening", id: at("window", 0) },
    { cover_entity: "cover.living" },
  );
  return updateItem(floor, { kind: "opening", id: at("door", 9) }, { lock_entity: "lock.front" });
}
const roomOf = (floor: Floor, name: string) => floor.rooms.find((r) => r.name === name)!;

test("a room has its devices, and the blinds and locks of its walls", () => {
  const floor = home();
  expect(entitiesInRoom(floor, roomOf(floor, "Living room"))).toEqual([
    "light.living",
    "sensor.living",
    "cover.living",
  ]);
  expect(entitiesInRoom(floor, roomOf(floor, "Hall"))).toEqual(["lock.front"]);
  expect(entitiesInRoom(floor, roomOf(floor, "Bathroom"))).toEqual([]);
});

describe("only some rooms", () => {
  test("keeps their walls, doors and devices, and nothing else", () => {
    const floor = home();
    const kitchen = roomOf(floor, "Kitchen");
    const part = onlyRooms(floor, [kitchen.id]);
    expect(part.rooms).toEqual([kitchen]);
    expect(part.devices.map((d) => d.entity_id)).toEqual(["light.kitchen"]);
    // The window, the door to the hall and the way to the living room.
    expect(part.openings.map((o) => o.type).sort()).toEqual(["door", "opening", "window"]);
    expect(part.walls.length).toBeLessThan(floor.walls.length);
    // The same object every time, because the views use it as a key.
    expect(onlyRooms(floor, [kitchen.id])).toBe(part);
  });

  test("walls that stand free in the room stay", () => {
    const floor = addWall(home(), [7, 1], [7, 2]);
    expect(onlyRooms(floor, [roomOf(floor, "Kitchen").id]).walls).toContainEqual(
      expect.objectContaining({ a: [7, 1], b: [7, 2] }),
    );
  });

  test("rooms that do not exist any more do not make an empty card", () => {
    const floor = home();
    expect(onlyRooms(floor, ["gone"])).toBe(floor);
  });
});

test("the panel adds what one can control in the area, but no hidden things or sensors", () => {
  const plain = home();
  const room = { ...roomOf(plain, "Living room"), area_id: "living" };
  const floor = { ...plain, rooms: plain.rooms.map((r) => (r.id === room.id ? room : r)) };
  const names: Record<string, string> = {
    "light.living": "Ceiling",
    "light.shelf": "A shelf",
    "switch.fan": "Fan",
    "switch.hidden": "Hidden",
    "switch.led": "Status light",
    "sensor.power": "Power",
    "sensor.living": "Temperature",
    "cover.living": "Blind",
    "light.other": "Other room",
  };
  const hass = {
    states: Object.fromEntries(
      Object.entries(names).map(([id, friendly_name]) => [
        id,
        { entity_id: id, state: "on", attributes: { friendly_name } },
      ]),
    ),
    entities: {
      "light.shelf": { entity_id: "light.shelf", device_id: "lamp" },
      "switch.fan": { entity_id: "switch.fan", area_id: "living" },
      "switch.hidden": { entity_id: "switch.hidden", area_id: "living", hidden: true },
      "switch.led": { entity_id: "switch.led", area_id: "living", entity_category: "config" },
      "sensor.power": { entity_id: "sensor.power", area_id: "living" },
      "light.other": { entity_id: "light.other", area_id: "kitchen" },
    },
    devices: { lamp: { id: "lamp", area_id: "living" } },
  } as unknown as HomeAssistant;
  // Lights first, then by name.
  expect(roomEntities(hass, floor, room)).toEqual([
    "light.shelf",
    "light.living",
    "switch.fan",
    "cover.living",
    "sensor.living",
  ]);
});

test("the name of the room is not repeated", () => {
  expect(nameInRoom("Living room ceiling", "Living room")).toBe("Ceiling");
  expect(nameInRoom("living room Left lamp", "Living Room")).toBe("Left lamp");
  expect(nameInRoom("Living room", "Living room")).toBe("Living room");
  expect(nameInRoom("Kitchenette light", "Kitchen")).toBe("Kitchenette light");
  expect(nameInRoom("Lamp", "")).toBe("Lamp");
});
