/** Everything else: beds, sofas, tables with chairs, radiators, and boxes that can be anything. */
import { pointInPolygon } from "../../geometry/polygon.ts";
import { dot, normal, rotate, sub, unit } from "../../geometry/vec.ts";
import type { Furniture, Point } from "../../types.ts";
import { boxOf, facing, type Finder } from "./finder.ts";
import { typeFor } from "./names.ts";
import { armsOf, inBox, type Body, type Box } from "./shapes.ts";

export function findRadiators(f: Finder): void {
  for (const box of f.clear((b) => b.shape === "box" && b.short <= 0.24 && b.long >= 0.35)) {
    const gap = f.gapBehind(box);
    if (box.long / box.short < 2.6 || box.inside.length > 0 || gap > 0.2 || gap < -0.02) continue;
    if (f.covers(box)) continue;
    f.use(box);
    f.stand("radiator", box);
  }
}

const isBox = (b: Body): boolean => b.shape === "box";
const back = ([x, y]: Point, sign: number): Point => [-x * sign, -y * sign];

/** Pillows are at the head of a bed. */
export function findBeds(f: Finder): void {
  for (const box of f.clear((b) => isBox(b) && b.long >= 1.7 && b.inside.length > 0)) {
    const type = typeFor("bed", box.long, box.short);
    if (!type || !f.isFree(box)) continue;
    const pillows = box.inside
      .filter((i) => i.short >= 0.2 && i.short <= 0.7 && i.long >= 0.3 && i.long <= 1)
      .map((i) => dot(sub(i.center, box.center), box.u))
      .filter((s) => Math.abs(s) > box.long / 2 - 0.55);
    const [first] = pillows;
    if (!first || pillows.length > 4 || pillows.some((s) => s * first < 0)) continue;
    f.use(box);
    f.stand(type, box, { front: back(box.u, Math.sign(first)) });
  }
}

/** Small boxes on both sides of the head. */
export function findNightstands(f: Finder): void {
  for (const bed of f.furniture.filter(({ type }) => /^(single|double|king)_bed$/.test(type))) {
    for (const box of f.clear((b) => isBox(b) && b.short >= 0.28 && b.long <= 0.7)) {
      const [x, y] = rotate(sub(box.center, [bed.x, bed.y]), -bed.rotation);
      const beside = Math.abs(x) - bed.w / 2;
      if (beside < 0.1 || beside > 0.6 || y > -bed.d / 2 + 0.75 || y < -bed.d / 2 - 0.1) continue;
      f.use(box);
      f.stand("nightstand", box, { front: rotate([0, 1], bed.rotation) });
    }
  }
}

/** Seats next to each other, with a back behind them. */
export function findSofas(f: Finder): void {
  for (const box of f.clear((b) => isBox(b) && b.short >= 0.65 && b.short <= 1.2)) {
    const use = f.useOf(box.center);
    if (!f.isFree(box) || use === "bath" || use === "kitchen" || box.long > 3.4) continue;
    const seats = box.inside.filter(
      (i) =>
        isBox(i) &&
        i.short > box.short * 0.45 &&
        i.area > (box.area * 0.4) / Math.max(1, Math.round(box.long / 0.8)),
    );
    if (seats.length === 0 || seats.length > 5) continue;
    const v = normal(box.u);
    const off = seats.map((s) => sub(s.center, box.center));
    const [along, across] = [box.u, v].map(
      (d) => off.reduce((sum, o) => sum + dot(o, d), 0) / off.length,
    ) as [number, number];
    // A sofa has its back at a long side. An armchair can be deeper than wide.
    const [way, shift] = Math.abs(across) >= Math.abs(along) ? [v, across] : [box.u, along];
    if (Math.abs(shift) < 0.03) continue;
    const type =
      box.long <= 1.15 ? "armchair" : way === v ? typeFor("sofa", box.long, box.short) : null;
    if (!type) continue;
    f.use(box);
    f.stand(type, box, { front: back(way, -Math.sign(shift)) });
  }
  for (const body of f.clear((b) => b.long >= 1.7 && b.long <= 4 && b.short >= 1.3)) {
    if (!f.isFree(body) || !armsOf(body, 0.72, 1.25)) continue;
    cornerSofa(f, body);
  }
}

/** One corner of the box around it is empty. The sofa looks there. */
function cornerSofa(f: Finder, body: Body): void {
  const v = normal(body.u);
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      const [x, y] = [i * (body.long / 2 - 0.2), j * (body.short / 2 - 0.2)];
      const corner: Point = [
        body.center[0] + body.u[0] * x + v[0] * y,
        body.center[1] + body.u[1] * x + v[1] * y,
      ];
      if (pointInPolygon(corner, body.points)) continue;
      const rotation = facing(back(v, -j));
      const [side] = rotate(sub(corner, body.center), -rotation);
      f.use(body);
      f.add(
        side < 0 ? "corner_sofa" : "corner_sofa_left",
        body.center,
        { w: body.long, d: body.short },
        rotation,
      );
      return;
    }
  }
}

/** A chair looks straight at the side of a table. Round tables have no sides. */
function towards(table: Box, round: boolean, from: Point): Point {
  const off = sub(table.center, from);
  if (round) return unit(off);
  const [x, y] = [dot(off, table.u), dot(off, normal(table.u))];
  const beside = Math.abs(x) - table.long / 2 > Math.abs(y) - table.short / 2;
  const way = beside ? table.u : normal(table.u);
  return back(way, -(Math.sign(beside ? x : y) || 1));
}

export function findTables(f: Finder): void {
  const isSeat = (b: Body): boolean => b.short >= 0.28 && b.long <= 0.72 && b.long / b.short < 1.6;
  const seatsAt = (table: Body): Body[] =>
    f.clear(
      (s) =>
        s !== table &&
        isSeat(s) &&
        s.area < table.area * 0.8 &&
        !inBox(s.center, table, -0.12) &&
        inBox(s.center, table, 0.55),
    );
  for (const table of f.clear((b) => b.shape !== "other" && b.short >= 0.45 && b.long <= 3.6)) {
    const round = table.shape === "round";
    if (!f.isFree(table) || table.short > (round ? 1.9 : 1.3)) continue;
    const seats = seatsAt(table);
    const atWall = f.gapBehind(table) < 0.15;
    const isDesk = seats.length === 1 && atWall && table.short <= 0.95 && table.long >= 0.9;
    if (seats.length < 2 && !isDesk) continue;
    f.use(table);
    f.stand(
      isDesk ? "desk" : round && table.short / table.long > 0.87 ? "round_table" : "dining_table",
      table,
    );
    for (const seat of seats) {
      f.use(seat);
      f.stand(isDesk ? "office_chair" : "chair", seat, {
        front: towards(table, round, seat.center),
      });
    }
  }
}

const isTable = ({ type }: Furniture): boolean =>
  /^(dining_table|round_table|desk|standing_desk|bar_table)$/.test(type);

/** Chairs from blocks: a block does not say where its front is. */
export function turnChairs(f: Finder): void {
  for (const chair of f.furniture.filter(({ type }) => type === "chair")) {
    const table = f.furniture.find((t) => isTable(t) && inBox([chair.x, chair.y], boxOf(t), 0.6));
    if (!table) continue;
    const front = towards(boxOf(table), table.type === "round_table", [chair.x, chair.y]);
    const turns = [0, 90, 180, 270].map((by) => chair.rotation + by);
    const fits = (r: number): number => dot(rotate([0, 1], r), front);
    f.turn(
      chair.id,
      turns.reduce((best, r) => (fits(r) > fits(best) + 1e-6 ? r : best)),
    );
  }
}

/** A box or a round thing that is as large as furniture. Someone has to say what it is. */
export function guessTheRest(f: Finder): void {
  for (const box of f.clear((b) => b.shape !== "other" && b.short >= 0.3 && b.area <= 6)) {
    if (!f.isFree(box) || box.long > 3.6 || f.covers(box)) continue;
    const type = guess(f, box);
    if (!type) continue;
    f.use(box);
    // A box of this size in a bedroom is a bed.
    const isBed = type.endsWith("_bed");
    f.stand(type, box, { sure: isBed && f.useOf(box.center) === "bedroom" });
    if (isBed) findNightstands(f);
  }
}

function guess(f: Finder, box: Body): string | null {
  const { long, short } = box;
  const use = f.useOf(box.center);
  if (box.shape === "round") {
    return long < 0.6 ? null : long < 0.9 ? "round_coffee_table" : "round_table";
  }
  const atWall = f.gapBehind(box) < 0.15;
  const square = long / short < 1.25;
  if (long >= 1.8 && long <= 2.4 && (short >= 1.3 || (use === "bedroom" && short >= 0.75))) {
    return typeFor("bed", long, short);
  }
  if (use === "bath") {
    if (short >= 0.6 && long >= 1.4) return "bathtub";
    if (short >= 0.68) return "shower";
    return square && short >= 0.52 ? "washing_machine" : short >= 0.4 ? "washbasin" : null;
  }
  if (use === "kitchen" && short >= 0.5 && short <= 0.75) {
    return long < 0.75 ? "tall_cabinet" : "kitchen_counter";
  }
  if (use === "office" && short >= 0.5 && short <= 0.95 && long >= 1) return "desk";
  if (short > 0.72) {
    if (square && long <= 1.1) return atWall ? "armchair" : "coffee_table";
    return long > 1.3 && short <= 1.15 && atWall ? typeFor("sofa", long, short) : "dining_table";
  }
  if (!atWall) return long < 1.5 ? "coffee_table" : "dining_table";
  if (short >= 0.52) return long < 0.75 ? "tall_cabinet" : "wardrobe";
  if (long < 0.7) return use === "bedroom" ? "nightstand" : "side_table";
  return use === "bedroom" && short >= 0.38 ? "dresser" : "sideboard";
}
