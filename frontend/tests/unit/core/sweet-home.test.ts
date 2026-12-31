import { describe, expect, it } from "vitest";
import { readXml } from "../../../src/core/import/sweet-home/xml.ts";
import { readHome } from "../../../src/core/import/sweet-home/index.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import { area } from "../../../src/core/geometry/polygon.ts";
import { distance } from "../../../src/core/geometry/vec.ts";
import { SMALL_HOME } from "../../sweet-home.ts";

const read = (xml: string) =>
  readHome(readXml(xml), {
    name: "Test",
    floor: "Floor",
    areas: [{ area_id: "hall_1", name: "hall" }],
    pieces: new Map([["sofa rund", "round_sofa"]]),
  });
const home = (inside: string, attributes = "") =>
  read(
    `<?xml version='1.0'?><home version='7000' wallHeight='250.0' ${attributes}>${inside}</home>`,
  );
const wall = (x1: number, y1: number, x2: number, y2: number, more = ""): string =>
  `<wall id='w${x1}-${y1}-${x2}-${y2}' xStart='${x1}' yStart='${y1}' xEnd='${x2}' yEnd='${y2}' height='250' thickness='10' ${more}/>`;
const square =
  wall(0, 0, 400, 0) + wall(400, 0, 400, 300) + wall(400, 300, 0, 300) + wall(0, 300, 0, 0);
const room = (name: string, points: number[][], more = "", inside = ""): string =>
  `<room name='${name}' ${more}>${points.map(([x, y]) => `<point x='${x}' y='${y}'/>`).join("")}${inside}</room>`;

describe("the XML of a home", () => {
  it("reads elements, attributes and characters that are written in another way", () => {
    const root = readXml(
      `<?xml version="1.0"?><!-- <no> --><a x='1 &lt; 2' y="&#65;&#x42; &amp; 'c'"><b/><c>text<d z='&quot;'/></c></a>`,
    );
    expect(root.name).toBe("a");
    expect(root.attributes).toEqual({ x: "1 < 2", y: "AB & 'c'" });
    expect(root.children.map((c) => c.name)).toEqual(["b", "c"]);
    expect(root.children[1]!.children[0]!.attributes).toEqual({ z: '"' });
  });

  it("refuses broken files, own entities, and never ends in a loop", () => {
    for (const xml of ["", "text", "<a>", "<a></b>", "<a x=1/>", "<a", "<a/><b/>", "<!-- <a/>"]) {
      expect(() => readXml(xml), xml).toThrow();
    }
    expect(() => readXml(`<!DOCTYPE a [<!ENTITY b "c">]><a/>`)).toThrow();
    expect(() => readXml("<a>".repeat(100_000))).toThrow();
    // A name like this must not reach the prototype of anything.
    expect(readXml(`<a __proto__='x'/>`).attributes["y"]).toBeUndefined();
  });
});

describe("a home of Sweet Home 3D", () => {
  it("has its floors, walls, rooms, doors, windows and furniture", () => {
    const { plan, left } = read(SMALL_HOME);
    expect(parsePlan(plan).ok).toBe(true);
    expect(plan.floors.map((f) => [f.name, f.elevation, f.height])).toEqual([
      ["Downstairs", 0, 2.5],
      ["Upstairs", 2.8, 2.4],
    ]);
    const [down, up] = plan.floors;
    expect(down!.rooms.map((r) => r.name).sort()).toEqual(["Hall", "Living & dining"]);
    // Rooms go to the middle of the walls, not only to their face.
    expect(area(down!.rooms.find((r) => r.name === "Living & dining")!.points)).toBeCloseTo(20, 1);
    expect(down!.rooms.find((r) => r.name === "Hall")!.area_id).toBe("hall_1");
    expect(down!.openings.map((o) => o.type).sort()).toEqual(["door", "window"]);
    expect(down!.grounds.map((g) => [g.name, g.material])).toEqual([["Terrace", "decking"]]);
    expect(down!.furniture.map((f) => f.type).sort()).toEqual([
      "ceiling_lamp",
      "dining_table",
      "sofa",
      "stairs",
    ]);
    expect(down!.furniture.find((f) => f.type === "sofa")).toMatchObject({
      x: 1.5,
      y: 0.6,
      w: 2,
      d: 0.9,
      h: 0.8,
      rotation: 0,
      color: "#336699",
    });
    // The stairs need a way up.
    expect(up!.holes).toHaveLength(1);
    expect(left).toEqual(["Dragon"]);
    expect(plan.north).toBe(90);
  });

  it("does not take over where the house is", () => {
    expect(JSON.stringify(read(SMALL_HOME))).not.toMatch(
      /latitude|longitude|0.9137|0.0408|Europe|home-of/,
    );
  });

  it("has one floor when there are no levels", () => {
    const { plan } = home(square);
    expect(plan.floors).toHaveLength(1);
    expect(plan.floors[0]).toMatchObject({ name: "Floor", height: 2.5 });
    expect(plan.floors[0]!.rooms).toHaveLength(1);
  });

  it("puts levels at the same height together, and leaves empty ones out", () => {
    const { plan } = home(
      `<level id='a' name='Ground' elevation='0' floorThickness='12' height='250'/>
       <level id='b' name='Furniture' elevation='0' floorThickness='12' height='250' elevationIndex='1'/>
       <level id='c' name='Nothing' elevation='300' floorThickness='12' height='250'/>
       ${square.replace(/<wall /g, "<wall level='a' ")}
       <pieceOfFurniture level='b' name='Chair' x='100' y='100' width='45' depth='45' height='90'/>`,
    );
    expect(plan.floors.map((f) => [f.name, f.walls.length, f.furniture.length])).toEqual([
      ["Ground", 4, 1],
    ]);
  });

  it("closes walls that end at the side of another one", () => {
    // The wall in the middle ends 5 cm before the middle of both others.
    const { plan } = home(square + wall(200, 5, 200, 295));
    expect(plan.floors[0]!.rooms).toHaveLength(2);
    // So do corners that only touch.
    const loose = home(
      wall(0, 0, 400, 0) + wall(400, 5, 400, 300) + wall(395, 300, 0, 300) + wall(0, 300, 0, 0),
    );
    expect(loose.plan.floors[0]!.rooms).toHaveLength(1);
  });

  it("makes round walls from short straight ones", () => {
    const { plan } = home(
      wall(0, 0, 400, 0) +
        wall(400, 0, 400, 300) +
        wall(400, 300, 0, 300, `arcExtent='${-Math.PI}'`) +
        wall(0, 300, 0, 0),
    );
    const [floor] = plan.floors;
    expect(floor!.walls.length).toBeGreaterThan(8);
    const far = floor!.walls.flatMap((w) => [w.a, w.b]).map((p) => distance(p, [2, 3]));
    // All ends of the arc are on a circle around its middle.
    expect(far.filter((d) => Math.abs(d - 2) < 0.002).length).toBeGreaterThan(16);
    expect(floor!.rooms).toHaveLength(1);
  });

  it("knows the side of the hinge and where a door opens to", () => {
    const door = (sash: string, more = ""): string =>
      `<doorOrWindow name='Door' x='100' y='0' width='90' depth='10' height='205' ${more}>${sash}</doorOrWindow>`;
    // The leaf hangs on the left end and swings into the room, which is below the wall.
    const left = `<sash xAxis='0.05' yAxis='0.5' width='0.9' startAngle='0' endAngle='${Math.PI / 2}'/>`;
    const first = (xml: string) => home(square + xml).plan.floors[0]!.openings[0]!;
    // The wall runs from left to right, so the room is on its right hand side.
    expect(first(door(left))).toMatchObject({ hinge: "left", swing: "in", width: 0.9, sill: 0 });
    expect(first(door(left, "modelMirrored='true'"))).toMatchObject({
      hinge: "right",
      swing: "in",
    });
    expect(first(door(left, `angle='${Math.PI}'`))).toMatchObject({ hinge: "right", swing: "out" });
    expect(first(door(left)).offset).toBeCloseTo(1, 3);
  });

  it("gives windows with several sashes their wings", () => {
    const { plan } = home(
      `${square}<doorOrWindow name='Fenster' x='200' y='0' elevation='90' width='160' depth='10' height='120'>
        <sash xAxis='0.95' yAxis='0.5' width='0.3' startAngle='${Math.PI}' endAngle='${Math.PI / 2}'/>
        <sash xAxis='0.05' yAxis='0.5' width='0.6' startAngle='0' endAngle='${Math.PI / 2}'/>
      </doorOrWindow>`,
    );
    const [window] = plan.floors[0]!.openings;
    expect(window).toMatchObject({ type: "window", sill: 0.9, height: 1.2 });
    expect(window!.wings.map((w) => w.kind)).toEqual(["left", "right"]);
    expect(window!.wings[0]!.share / window!.wings[1]!.share).toBeCloseTo(2, 3);
  });

  it("tells kinds of doors by their names", () => {
    const type = (name: string, id = ""): string =>
      home(
        `${square}<doorOrWindow name='${name}' catalogId='${id}' x='200' y='0' width='200' depth='10' height='210'/>`,
      ).plan.floors[0]!.openings[0]!.type;
    expect(type("Garage door")).toBe("garage_door");
    expect(type("Tor", "eTeks#garageDoor")).toBe("garage_door");
    expect(type("Schiebetür")).toBe("sliding_door");
    expect(type("Door frame", "eTeks#doorFrame")).toBe("opening");
    expect(type("Tür")).toBe("door");
    expect(type("French window")).toBe("door");
  });

  it("says which doors have no wall", () => {
    const { plan, left } = home(
      `${square}<doorOrWindow name='Lost door' x='900' y='900' width='90' depth='10' height='205'/>`,
    );
    expect(plan.floors[0]!.openings).toEqual([]);
    expect(left).toEqual(["Lost door"]);
  });

  it("keeps rooms that share one open space, and names from the file", () => {
    const { plan } = home(
      square +
        room(
          "Kitchen",
          [
            [5, 5],
            [200, 5],
            [200, 295],
            [5, 295],
          ],
          "floorColor='FFAABBCC'",
        ) +
        room("Dining", [
          [200, 5],
          [395, 5],
          [395, 295],
          [200, 295],
        ]),
    );
    const [floor] = plan.floors;
    expect(floor!.rooms.map((r) => [r.name, Math.round(area(r.points) * 10) / 10])).toEqual([
      ["Kitchen", 6],
      ["Dining", 6],
    ]);
    expect(floor!.rooms[0]).toMatchObject({ floor_material: "none", floor_color: "#aabbcc" });
  });

  it("knows a garden that is around the house", () => {
    const { plan } = home(
      square +
        room("Living", [
          [5, 5],
          [395, 5],
          [395, 295],
          [5, 295],
        ]) +
        room("Garden", [
          [-900, -900],
          [1300, -900],
          [1300, 1200],
          [-900, 1200],
        ]),
    );
    expect(plan.floors[0]!.rooms.map((r) => r.name)).toEqual(["Living"]);
    expect(plan.floors[0]!.grounds.map((g) => [g.name, g.material])).toEqual([["Garden", "grass"]]);
  });

  it("takes pieces out of groups, and leaves invisible ones out", () => {
    const piece = (name: string, more = ""): string =>
      `<pieceOfFurniture name='${name}' x='100' y='100' width='50' depth='50' height='90' ${more}/>`;
    const { plan, left } = home(
      `${square}<furnitureGroup name='Set' x='1' y='1' width='1' depth='1' height='1'>
        ${piece("Chair", `angle='${Math.PI / 2}'`)}${piece("Chair", "visible='false'")}
        <furnitureGroup name='In it'>${piece("Office", "catalogId='Someone#officeChair'")}</furnitureGroup>
      </furnitureGroup>
      <furnitureGroup name='Hidden' visible='false'>${piece("Chair")}</furnitureGroup>
      ${piece("Sofa rund")}`,
    );
    expect(plan.floors[0]!.furniture.map((f) => [f.type, f.rotation])).toEqual([
      ["chair", 90],
      ["office_chair", 0],
      ["round_sofa", 0],
    ]);
    expect(left).toEqual([]);
  });

  it("survives nonsense, and says no when there is nothing in it", () => {
    const { plan } = home(
      `${square}${wall(5, 5, 5, 5)}<wall xStart='x' yStart='1' xEnd='1e99' yEnd='2'/>
       ${room("Line", [
         [1, 1],
         [2, 2],
       ])}
       <pieceOfFurniture name='Chair' x='NaN' y='1' width='50' depth='50' height='90'/>
       <pieceOfFurniture name='Chair' x='50' y='50' width='-50' depth='0' height='90'/>`,
    );
    expect(parsePlan(plan).ok).toBe(true);
    expect(plan.floors[0]!.walls).toHaveLength(4);
    expect(() => home("")).toThrow();
    expect(() => read("<html/>")).toThrow();
  });
});
