/** Stairs: many lines of the same length, one step apart from each other. */
import { boundsOf, type Bounds } from "../../geometry/polygon.ts";
import { distance, dot, middle, normal, sub, unit } from "../../geometry/vec.ts";
import type { Point } from "../../types.ts";
import type { Part } from "./shapes.ts";

export interface FoundStairs {
  readonly type: "stairs" | "stairs_u" | "stairs_corner";
  readonly center: Point;
  readonly w: number;
  readonly d: number;
  readonly rotation: number;
  /** What belongs to them, so that nothing else is found there. */
  readonly area: Bounds;
}

interface Step {
  readonly part: Part;
  readonly a: Point;
  readonly b: Point;
}

/** A straight row of steps. Everything is measured along `n`, and across it along `u`. */
interface Flight {
  readonly u: Point;
  readonly n: Point;
  readonly from: number;
  readonly to: number;
  readonly left: number;
  readonly right: number;
  readonly count: number;
  readonly layer: number;
}

const [SHORTEST, LONGEST] = [0.55, 1.7];
const [LOW, HIGH] = [0.17, 0.42];

/** Steps of one flight are parallel, and begin and end in line. */
interface Group {
  readonly layer: number;
  readonly u: Point;
  readonly left: number;
  readonly right: number;
  readonly steps: { readonly at: number; readonly left: number; readonly right: number }[];
}

function groupSteps(steps: readonly Step[]): Group[] {
  const groups: Group[] = [];
  for (const { a, b, part } of steps) {
    const own = unit(sub(b, a));
    const measure = (u: Point): [number, number] => {
      const [p, q] = [dot(a, u), dot(b, u)];
      return p < q ? [p, q] : [q, p];
    };
    let group = groups.find((g) => {
      if (g.layer !== part.layer || Math.abs(dot(g.u, own)) < 0.9985) return false;
      const [left, right] = measure(g.u);
      return Math.abs(left - g.left) < 0.08 && Math.abs(right - g.right) < 0.08;
    });
    const [left, right] = measure(group?.u ?? own);
    if (!group) {
      group = { layer: part.layer, u: own, left, right, steps: [] };
      groups.push(group);
    }
    group.steps.push({ at: dot(a, normal(group.u)), left, right });
  }
  return groups;
}

/** Tiles have lines in both directions. A flight has at most one in its middle. */
function isGrid(flight: Flight, lines: readonly Step[]): boolean {
  const { u, n, from, to, left, right, layer } = flight;
  const across = new Set<number>();
  for (const { a, b, part } of lines) {
    if (part.layer !== layer || Math.abs(dot(unit(sub(b, a)), n)) < 0.998) continue;
    const at = dot(a, u);
    const [p, q] = [dot(a, n), dot(b, n)].sort((x, y) => x - y) as [number, number];
    const covers = Math.min(q, to) - Math.max(p, from) > (to - from) * 0.6;
    if (covers && at > left + 0.08 && at < right - 0.08) across.add(Math.round(at * 20));
  }
  return across.size > 1;
}

function findFlights(steps: readonly Step[], least: number): Flight[] {
  const flights: Flight[] = [];
  for (const { u, layer, steps: list } of groupSteps(steps)) {
    list.sort((p, q) => p.at - q.at);
    const lines = list.filter((l, i) => i === 0 || l.at - list[i - 1]!.at > 0.03);
    let start = 0;
    for (let i = 1; i <= lines.length; i++) {
      const gap = i < lines.length ? lines[i]!.at - lines[i - 1]!.at : Infinity;
      const usual = i - start > 1 ? (lines[i - 1]!.at - lines[start]!.at) / (i - 1 - start) : gap;
      const goesOn = gap >= LOW && gap <= HIGH && Math.abs(gap - usual) < 0.045;
      if (goesOn) continue;
      const row = lines.slice(start, i);
      start = i;
      if (row.length < least) continue;
      flights.push({
        u,
        n: normal(u),
        from: row[0]!.at,
        to: row[row.length - 1]!.at,
        left: Math.min(...row.map((l) => l.left)),
        right: Math.max(...row.map((l) => l.right)),
        count: row.length,
        layer,
      });
    }
  }
  return flights.sort((a, b) => b.count - a.count);
}

const cornersOf = ({ u, n, from, to, left, right }: Flight): Point[] =>
  [left, right].flatMap((l) =>
    [from, to].map((f): Point => [u[0] * l + n[0] * f, u[1] * l + n[1] * f]),
  );

const near = (a: Bounds, b: Bounds, gap: number): boolean =>
  a.minX - gap <= b.maxX &&
  b.minX - gap <= a.maxX &&
  a.minY - gap <= b.maxY &&
  b.minY - gap <= a.maxY;

/** Everything on the same layer that hangs together with these steps. */
function areaOf(flights: readonly Flight[], parts: readonly Part[]): Bounds {
  let area = boundsOf(flights.flatMap(cornersOf))!;
  const own = parts.filter((p) => p.layer === flights[0]!.layer);
  for (let round = 0; round < 4; round++) {
    const more = own.filter((p) => {
      const box = boundsOf(p.points)!;
      const size = Math.max(box.maxX - box.minX, box.maxY - box.minY);
      return size < 5 && near(box, area, 0.05);
    });
    const next = boundsOf([
      [area.minX, area.minY],
      [area.maxX, area.maxY],
      ...more.flatMap((p) => [...p.points]),
    ])!;
    // A layer with everything on it says nothing about the size.
    if (next.maxX - next.minX > 5.5 || next.maxY - next.minY > 5.5) return area;
    area = next;
  }
  return area;
}

/** The tip of an arrow shows the way up. */
function arrowIn(area: Bounds, parts: readonly Part[]): Point | null {
  for (const { points, closed } of parts) {
    if (closed || points.length !== 3) continue;
    const [a, tip, b] = points as [Point, Point, Point];
    const [p, q] = [distance(a, tip), distance(b, tip)];
    if (p < 0.05 || q < 0.05 || p > 0.45 || q > 0.45) continue;
    const open = dot(unit(sub(a, tip)), unit(sub(b, tip)));
    if (open > 0.94 || open < -0.35) continue;
    if (!near({ minX: tip[0], maxX: tip[0], minY: tip[1], maxY: tip[1] }, area, 0)) continue;
    return unit(sub(tip, middle(a, b)));
  }
  return null;
}

/** The rotation whose back, the upper side of a piece, looks in this direction. */
const backTo = ([x, y]: Point): number =>
  Math.round(((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360);

export function findStairs(parts: readonly Part[]): FoundStairs[] {
  const lines = parts.flatMap((part): Step[] =>
    part.points.length > 12
      ? []
      : part.points.slice(1).map((b, i) => ({ part, a: part.points[i]!, b })),
  );
  const steps = lines.filter(({ a, b }) => {
    const l = distance(a, b);
    return l >= SHORTEST && l <= LONGEST;
  });
  const vague = new Set(parts.filter((p) => p.vague).map((p) => p.layer));
  const flights = findFlights(steps, 4).filter((f) => !isGrid(f, lines));
  const found: FoundStairs[] = [];
  const done = new Set<Flight>();
  for (const flight of flights) {
    if (done.has(flight)) continue;
    done.add(flight);
    const own = boundsOf(cornersOf(flight))!;
    const other = flights.find(
      (f) => !done.has(f) && f.layer === flight.layer && near(boundsOf(cornersOf(f))!, own, 0.5),
    );
    // Four lines alone can also be a shelf, and more when nobody knows what the lines are.
    const count = flight.count + (other?.count ?? 0);
    if (count < (vague.has(flight.layer) ? 8 : 5)) continue;
    if (other) done.add(other);
    const area = areaOf(other ? [flight, other] : [flight], parts);
    if (found.some((s) => near(s.area, area, -0.2))) continue;
    const { n, u } = flight;
    const center: Point = [(area.minX + area.maxX) / 2, (area.minY + area.maxY) / 2];
    const size = (d: Point): number =>
      Math.abs(d[0]) * (area.maxX - area.minX) + Math.abs(d[1]) * (area.maxY - area.minY);
    const parallel = other ? Math.abs(dot(other.n, n)) > 0.9 : false;
    if (other && !parallel) {
      // Both flights meet in one corner. In the catalogue, that one is at the back on the left.
      const at = (f: Flight): Point => middle(cornersOf(f)[0]!, cornersOf(f)[3]!);
      const [a, b] = [sub(at(flight), center), sub(at(other), center)];
      const x = Math.abs(n[1]) > 0.5 ? a[0] : b[0];
      const y = Math.abs(n[1]) > 0.5 ? b[1] : a[1];
      const rotation = x <= 0 ? (y <= 0 ? 0 : 270) : y <= 0 ? 90 : 180;
      const [w, d] = [area.maxX - area.minX, area.maxY - area.minY];
      const swap = rotation % 180 !== 0;
      found.push({
        type: "stairs_corner",
        center,
        w: swap ? d : w,
        d: swap ? w : d,
        rotation,
        area,
      });
      continue;
    }
    // The flights end where one turns around: there is a landing, or steps like a fan.
    const middleOf = (f: Flight): number => (f.from + f.to) / 2;
    const ahead = dot(center, n) - (other ? Math.max(middleOf(flight), middleOf(other)) : 0);
    const around = other ? (ahead >= 0 ? 1 : -1) : 0;
    const arrow = other ? null : arrowIn(area, parts);
    const up = arrow && Math.abs(dot(arrow, n)) > 0.8 ? Math.sign(dot(arrow, n)) : 1;
    const back = other ? around : up;
    found.push({
      type: other ? "stairs_u" : "stairs",
      center: other ? center : middle(cornersOf(flight)[0]!, cornersOf(flight)[3]!),
      w: other ? size(u) : flight.right - flight.left,
      d: other ? size(n) : flight.to - flight.from,
      rotation: backTo([n[0] * back, n[1] * back]),
      area,
    });
  }
  return found;
}
