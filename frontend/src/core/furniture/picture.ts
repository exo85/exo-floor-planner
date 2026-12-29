/** A small picture of a piece from the front and a little from above, without 3D graphics. */
import { rotate } from "../geometry/vec.ts";
import type { Point } from "../types.ts";
import type { Part, Tone } from "./parts.ts";

/** One visible side. `y` goes down. `light` is how bright it is, 1 is the top. */
export interface Face {
  readonly points: readonly Point[];
  readonly tone: Tone;
  readonly light: number;
}
export interface Picture {
  readonly faces: readonly Face[];
  /** Left, top, width and height. */
  readonly box: readonly [number, number, number, number];
}

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
/** Looks at the front (+y) and at the right side (+x) from above. */
const project = (x: number, y: number, z: number): Point => [
  (x - y) * COS,
  (x + y) * SIN * 0.86 - z * 0.9,
];

interface Solid {
  readonly part: Part;
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

function solidOf(part: Part): Solid {
  const r = (part.turn * Math.PI) / 180;
  const [c, s] = [Math.abs(Math.cos(r)), Math.abs(Math.sin(r))];
  const wide = Math.max(1, part.taper);
  const [w, d] = [(part.w * c + part.d * s) * wide, (part.w * s + part.d * c) * wide];
  return {
    part,
    min: [part.x - w / 2, part.y - d / 2, part.z],
    max: [part.x + w / 2, part.y + d / 2, part.z + part.h],
  };
}

const TOUCH = 0.006;
/** Whether `a` has to be drawn before `b`, because it is behind it or below it. */
const isBehind = (a: Solid, b: Solid): boolean =>
  a.max[2] <= b.min[2] + TOUCH || a.max[1] <= b.min[1] + TOUCH || a.max[0] <= b.min[0] + TOUCH;

/** From the back to the front. Pieces are small, so comparing all of them is fine. */
function sort(solids: readonly Solid[]): Solid[] {
  const rest = [...solids].sort(
    (a, b) => a.min[0] + a.min[1] + a.min[2] - (b.min[0] + b.min[1] + b.min[2]),
  );
  const done: Solid[] = [];
  while (rest.length > 0) {
    const free = rest.findIndex((a) =>
      rest.every((b) => a === b || !isBehind(b, a) || isBehind(a, b)),
    );
    done.push(...rest.splice(Math.max(0, free), 1));
  }
  return done;
}

const circle = (count: number): number[] =>
  Array.from({ length: count }, (_, i) => (i / count) * Math.PI * 2);

function facesOf(part: Part): Face[] {
  const { x, y, z, w, d, h, tone, turn } = part;
  const at = (px: number, py: number, pz: number): Point => {
    const [dx, dy] = rotate([px, py], turn);
    return project(x + dx, y + dy, pz);
  };
  if (part.shape === "ball") {
    // Its outline is an ellipse. A second, smaller one is where the light falls.
    const middle = at(0, 0, z + h / 2);
    const [rx, ry] = [((w + d) / 2) * 0.5, Math.max(h * 0.46, ((w + d) / 2) * 0.3)];
    const oval = (size: number, up: number): Point[] =>
      circle(20).map((a) => [
        middle[0] + Math.cos(a) * rx * size - up * rx * 0.2,
        middle[1] + Math.sin(a) * ry * size - up * ry * 0.3,
      ]);
    return [
      { points: oval(1, 0), tone, light: 0.8 },
      { points: oval(0.62, 1), tone, light: 0.95 },
    ];
  }
  if (part.shape === "cylinder") {
    const ring = (size: number, height: number): Point[] =>
      circle(24).map((a) => at((Math.cos(a) * w * size) / 2, (Math.sin(a) * d * size) / 2, height));
    const [low, high] = [ring(1, z), ring(Math.max(0.01, part.taper), z + h)];
    const top: Face = { points: high, tone, light: 1 };
    return h < 0.03 ? [top] : [{ points: hull([...low, ...high]), tone, light: 0.84 }, top];
  }
  const corners = (
    [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
    ] as const
  ).map(([px, py]): Point => [px, py]);
  const faces: Face[] = [];
  if (h >= 0.012) {
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % 4]!;
      const [nx, ny] = rotate([(a[0] + b[0]) / w, (a[1] + b[1]) / d], turn);
      // Only sides that look to the front or to the right can be seen.
      if (nx + ny <= 0.01) return;
      faces.push({
        points: [at(...a, z), at(...b, z), at(...b, z + h), at(...a, z + h)],
        tone,
        light: 0.76 + 0.12 * Math.max(0, ny),
      });
    });
  }
  faces.push({ points: corners.map((p) => at(...p, z + h)), tone, light: 1 });
  return faces;
}

/** The outline around points. */
function hull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Point[]): Point[] => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2]!, out[out.length - 1]!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

export function pictureOf(parts: readonly Part[]): Picture {
  const faces = sort(parts.map(solidOf)).flatMap(({ part }) => facesOf(part));
  const xs = faces.flatMap((f) => f.points.map((p) => p[0]));
  const ys = faces.flatMap((f) => f.points.map((p) => p[1]));
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return { faces, box: [left, top, Math.max(...xs) - left, Math.max(...ys) - top] };
}
