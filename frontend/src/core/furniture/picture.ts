/** A small picture of a piece from the front and a little from above, without 3D graphics. */
import { hull } from "../geometry/polygon.ts";
import { rotate } from "../geometry/vec.ts";
import type { Point } from "../types.ts";
import type { Part, Tone } from "./parts.ts";

/** One visible side. `y` goes down. `light` is how bright it is, 1 is the top. */
export interface Face {
  readonly points: readonly Point[];
  readonly tone: Tone;
  readonly light: number;
  /** 1, or less when one looks through it. */
  readonly opacity: number;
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
    max: [part.x + w / 2, part.y + d / 2, part.z + part.h + part.rise],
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

/** Which way round the corners go on the screen. */
const windingOf = (points: readonly Point[]): number =>
  points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length]!;
    return sum + a[0] * b[1] - b[0] * a[1];
  }, 0);

const circle = (count: number): number[] =>
  Array.from({ length: count }, (_, i) => (i / count) * Math.PI * 2);

function facesOf(part: Part): Omit<Face, "opacity">[] {
  const { x, y, z, w, d, h, tone, turn, rise, taper } = part;
  const at = (px: number, py: number, pz: number): Point => {
    const [dx, dy] = rotate([px, py], turn);
    return project(x + dx, y + dy, pz + (0.5 - py / d) * rise);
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
    const top = { points: high, tone, light: 1 };
    return h < 0.03 ? [top] : [{ points: hull([...low, ...high]), tone, light: 0.84 }, top];
  }
  const corners = (
    part.outline ??
    ([
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
    ] as const)
  ).map(([px, py]): Point => [px, py]);
  const upper = corners.map(([px, py]) => at(px * taper, py * taper, z + h));
  if (taper !== 1) {
    // Flat roofs show all four sides, steep ones only two.
    const sides = corners.map((a, i) => {
      const j = (i + 1) % 4;
      const points = [at(...a, z), at(...corners[j]!, z), upper[j]!, upper[i]!];
      return { points, tone, light: [0.98, 0.84, 0.92, 1][i]! };
    });
    const seen = sides.filter(({ points }) => windingOf(points) > 0);
    return taper > 0.02 ? [...seen, { points: upper, tone, light: 1 }] : seen;
  }
  const faces: Omit<Face, "opacity">[] = [];
  if (h >= 0.012) {
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % corners.length]!;
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, ny] = rotate([(b[1] - a[1]) / long, (a[0] - b[0]) / long], turn);
      // Only sides that look to the front or to the right can be seen.
      if (nx + ny <= 0.01) return;
      faces.push({
        points: [at(...a, z), at(...b, z), at(...b, z + h), at(...a, z + h)],
        tone,
        light: 0.76 + 0.12 * Math.max(0, ny),
      });
    });
  }
  faces.push({ points: upper, tone, light: 1 });
  return faces;
}

export function pictureOf(parts: readonly Part[]): Picture {
  const faces = sort(parts.map(solidOf)).flatMap(({ part }) => {
    const opacity = part.tone === "glass" ? 0.45 : part.clear ? 0.72 : 1;
    return facesOf(part).map((face): Face => ({ ...face, opacity }));
  });
  const xs = faces.flatMap((f) => f.points.map((p) => p[0]));
  const ys = faces.flatMap((f) => f.points.map((p) => p[1]));
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return { faces, box: [left, top, Math.max(...xs) - left, Math.max(...ys) - top] };
}
