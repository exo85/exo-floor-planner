/** Fences, hedges and railings that are drawn as a line, and the gates in them. */
import {
  ball,
  box,
  group,
  opens,
  round,
  row,
  times,
  type FurnitureType,
  type Part,
} from "./parts.ts";

const fences = group("fences");

const posts = (w: number, size: number, h: number, tone: Part["tone"], every = 2): Part[] => {
  const count = Math.max(1, Math.round(w / every));
  return times(count + 1, (i) =>
    box(
      -w / 2 + Math.min(w - size / 2, Math.max(size / 2, (i * w) / count)),
      0,
      0,
      size,
      size,
      h,
      tone,
      0,
    ),
  );
};

/** Something small that is always the same, whatever is changed around it. */
const noise = (i: number, k: number): number => (i * k) % 1;

/** A gate of upright bars. The first part is all of it, for the way it moves. */
export const gateParts = (x: number, w: number, d: number, h: number): Part[] => [
  box(x, 0, 0.06, w, d * 0.5, 0.08, "main", 0),
  box(x, 0, h - 0.12, w, d * 0.5, 0.08, "main", 0),
  ...row(Math.max(4, Math.round(w / 0.14)), w, (at, each) =>
    box(x + at, 0, 0.06, each * 0.5, d * 0.36, h - 0.06, "main", 0),
  ),
];

const metalLeaf = (x: number, w: number, d: number, h: number): Part[] => [
  box(x, 0, 0.06, w, d * 0.5, 0.05, "dark", 0),
  box(x, 0, h - 0.1, w, d * 0.5, 0.05, "dark", 0),
  ...row(Math.max(4, Math.round(w / 0.11)), w, (at) =>
    round(x + at, 0, 0.08, 0.022, 0.022, h - 0.08, "dark"),
  ),
];

const plankLeaf = (x: number, w: number, d: number, h: number): Part[] => [
  box(x, 0, 0.05, w, d * 0.4, h - 0.05, "wood", 0),
  ...row(Math.max(3, Math.round(w / 0.14)), w, (at, each) =>
    box(x + at, d * 0.24, 0.05, each - 0.015, d * 0.14, h - 0.05, "wood", 0),
  ),
  box(x + w * 0.36, d * 0.36, h * 0.52, 0.12, d * 0.3, 0.03, "metal", 0),
];

/** These can be drawn from corner to corner. */
export const FENCES: readonly FurnitureType[] = [
  fences.free("fence", [2, 0.08, 1.1], (w, d, h) => [
    ...[0.24, 0.72].map((z) => box(0, -d * 0.2, h * z, w, d * 0.4, 0.07, "wood", 0)),
    ...row(Math.max(4, Math.round(w / 0.16)), w, (x, each) =>
      box(x, d * 0.16, 0.04, each * 0.68, d * 0.4, h - 0.04, "main", 0),
    ),
  ]),
  fences.free("plank_fence", [2, 0.1, 1.8], (w, d, h) => [
    ...posts(w, d, h, "wood"),
    ...row(Math.max(3, Math.round(w / 0.15)), w, (x, each) =>
      box(x, d * 0.1, 0.05, each - 0.012, d * 0.3, h - 0.08, "wood", 0),
    ),
    box(0, d * 0.05, h - 0.04, w, d * 0.8, 0.04, "wood", 0),
  ]),
  fences.free("slat_fence", [2, 0.1, 1.8], (w, d, h) => [
    ...posts(w, d, h, "dark"),
    ...times(Math.max(3, Math.round(h / 0.13)), (i) => {
      const each = h / Math.max(3, Math.round(h / 0.13));
      return box(0, d * 0.1, i * each + 0.03, w, d * 0.3, each - 0.035, "wood", 0);
    }),
  ]),
  fences.free("metal_fence", [2, 0.05, 1.4], (w, d, h) => [
    ...posts(w, 0.05, h, "dark"),
    ...[0.12, h - 0.16].map((z) => box(0, 0, z, w, d * 0.7, 0.04, "dark", 0)),
    ...row(Math.max(4, Math.round(w / 0.12)), w, (x) =>
      round(x, 0, 0.05, 0.02, 0.02, h - 0.05, "dark"),
    ),
  ]),
  fences.free("mesh_fence", [2.5, 0.05, 1.6], (w, d, h) => [
    ...posts(w, 0.06, h, "main", 2.5),
    ...times(Math.max(3, Math.round(h / 0.2)), (i) =>
      box(
        0,
        0,
        0.06 + (i * (h - 0.12)) / Math.max(2, Math.round(h / 0.2) - 1),
        w,
        d * 0.4,
        0.012,
        "main",
        0,
      ),
    ),
    ...row(Math.max(6, Math.round(w / 0.1)), w, (x) =>
      box(x, 0, 0.05, 0.008, d * 0.3, h - 0.08, "main", 0),
    ),
  ]),
  fences.free("rail_fence", [2.4, 0.12, 1.2], (w, d, h) => [
    ...posts(w, d, h, "wood", 2.4),
    ...[0.26, 0.54, 0.82].map((z) => box(0, d * 0.3, h * z, w, d * 0.35, 0.12, "wood", 0)),
  ]),
  fences.free("rope_fence", [2, 0.12, 0.9], (w, d, h) => [
    ...posts(w, d, h, "wood", 1.6),
    ...[0.42, 0.78].map((z) => box(0, 0, h * z, w, 0.03, 0.03, "sand", 0.01)),
  ]),
  fences.free("bamboo_fence", [2, 0.08, 1.8], (w, d, h) => [
    ...row(Math.max(8, Math.round(w / 0.06)), w, (x, each, i) =>
      round(x, 0, 0, each * 0.94, d * 0.6, h - noise(i, 0.618) * 0.08, "sand"),
    ),
    ...[0.2, 0.8].map((z) => box(0, d * 0.3, h * z, w, d * 0.3, 0.05, "wood", 0)),
  ]),
  fences.free("garden_wall", [2, 0.24, 1.2], (w, d, h) => [
    ...times(Math.max(2, Math.round(h / 0.2)), (i) => {
      const each = (h - 0.06) / Math.max(2, Math.round(h / 0.2));
      return box(0, 0, i * each, w, d - 0.04, each - 0.012, "brick", 0);
    }),
    box(0, 0, h - 0.06, w, d, 0.06, "main", 0),
  ]),
  fences.free("gabion_wall", [2, 0.4, 1], (w, d, h) => [
    box(0, 0, 0, w - 0.02, d - 0.05, h - 0.03, "main", 0),
    ...times(Math.min(90, Math.round(w * 11)), (i) =>
      ball(
        (noise(i, 0.7549) - 0.5) * (w - 0.24),
        (i % 2 ? 1 : -1) * (d / 2 - 0.07),
        noise(i, 0.5698) * (h - 0.24),
        0.2 + noise(i, 0.31) * 0.06,
        0.12,
        0.16,
        i % 3 ? "main" : "soft",
      ),
    ),
    box(0, 0, h - 0.03, w, d, 0.02, "metal", 0),
    ...posts(w, 0.03, h, "metal", 1).map((p) => ({ ...p, y: d / 2 })),
  ]),
  fences.free("glass_fence", [2, 0.06, 1.6], (w, d, h) => [
    ...posts(w, d, h, "metal", 1.5),
    box(0, 0, 0.06, w, 0.02, h - 0.1, "glass", 0),
    box(0, 0, 0, w, d * 0.8, 0.05, "metal", 0),
  ]),
  fences.free("trellis", [1.8, 0.1, 1.8], (w, d, h) => [
    ...posts(w, d * 0.7, h, "wood", 1.8),
    ...times(Math.max(3, Math.round(h / 0.22)), (i) =>
      box(
        0,
        0,
        0.1 + (i * (h - 0.15)) / Math.max(2, Math.round(h / 0.22) - 1),
        w,
        0.02,
        0.025,
        "wood",
        0,
      ),
    ),
    ...row(Math.max(3, Math.round(w / 0.22)), w, (x) =>
      box(x, 0.015, 0.1, 0.025, 0.02, h - 0.14, "wood", 0),
    ),
    ...times(Math.max(5, Math.round(w * 6)), (i) =>
      ball(
        (noise(i, 0.7549) - 0.5) * (w - 0.2),
        0.03,
        noise(i, 0.5698) * (h - 0.3),
        0.26,
        0.1,
        0.24,
        i % 5 ? "green" : "bloom",
      ),
    ),
  ]),
  fences.free("hedge", [2, 0.5, 1.4], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.94, "green", 0.1),
    ...row(Math.max(2, Math.round(w / 0.4)), w, (x, each) =>
      ball(x, 0, h * 0.86, each * 0.98, d * 0.92, h * 0.14, "green"),
    ),
  ]),
  fences.free("box_hedge", [1.5, 0.35, 0.45], (w, d, h) => [box(0, 0, 0, w, d, h, "green", 0.04)]),
  fences.free("railing", [2, 0.08, 1], (w, d, h) => [
    box(0, 0, h - 0.05, w, d, 0.05, "wood", 0),
    ...row(Math.max(3, Math.round(w / 0.14)), w, (x) =>
      box(x, 0, 0, 0.025, 0.025, h - 0.05, "metal", 0),
    ),
  ]),
  fences.free("glass_railing", [2, 0.06, 1], (w, d, h) => [
    box(0, 0, h - 0.04, w, d, 0.04, "metal", 0),
    box(0, 0, 0, w, d, 0.05, "metal", 0),
    box(0, 0, 0.05, w, 0.02, h - 0.09, "glass", 0),
  ]),
];

const pillars = (w: number, size: number, h: number, tone: Part["tone"]): Part[] =>
  [-1, 1].map((i) => box(i * (w / 2 - size / 2), 0, 0, size, size, h, tone, 0));

/** These are set into a fence. All of them can have a sensor. */
export const GATES: readonly FurnitureType[] = [
  fences.free("garden_gate", [1.1, 0.1, 1.15], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.05), 0, 0, 0.1, d, h, "wood", 0)),
    ...opens("left", gateParts(0, w - 0.22, d, h - 0.05), null),
  ]),
  fences.free("plank_gate", [1.1, 0.12, 1.8], (w, d, h) => [
    ...pillars(w, 0.1, h, "wood"),
    ...opens("left", plankLeaf(0, w - 0.22, d, h - 0.04), null),
  ]),
  fences.free("metal_gate", [1.1, 0.1, 1.4], (w, d, h) => [
    ...pillars(w, 0.09, h, "dark"),
    ...opens("left", metalLeaf(0, w - 0.2, d, h - 0.04), null),
  ]),
  fences.free("double_gate", [1.8, 0.1, 1.3], (w, d, h) =>
    [-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.05), 0, 0, 0.1, d, h, "wood", 0),
      ...opens(
        i < 0 ? "left" : "right",
        gateParts((i * (w - 0.22)) / 4, (w - 0.24) / 2, d, h - 0.05),
        null,
      ),
    ]),
  ),
  fences.free("garden_door", [1.2, 0.16, 2.2], (w, d, h) => [
    ...pillars(w, d, h - 0.12, "brick"),
    box(0, 0, h - 0.12, w, d, 0.12, "brick", 0),
    ...opens("left", plankLeaf(0, w - 2 * d - 0.02, d * 0.8, h - 0.16), null),
  ]),
  fences.free("driveway_gate", [3.6, 0.12, 1.4], (w, d, h) =>
    [-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.09), 0, 0, 0.18, 0.18, h, "brick", 0),
      ...opens(
        i < 0 ? "left" : "right",
        gateParts((i * (w - 0.38)) / 4, (w - 0.4) / 2 - 0.01, d * 0.6, h - 0.1),
        null,
      ),
    ]),
  ),
  fences.free("metal_driveway_gate", [3.6, 0.12, 1.6], (w, d, h) =>
    [-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.12), 0, 0, 0.24, 0.22, h, "main", 0),
      ...opens(
        i < 0 ? "left" : "right",
        metalLeaf((i * (w - 0.5)) / 4, (w - 0.52) / 2 - 0.01, d * 0.6, h - 0.1),
        null,
      ),
    ]),
  ),
  fences.free("sliding_gate", [4, 0.12, 1.4], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.09), 0, 0, 0.18, 0.18, h, "brick", 0)),
    box(0, 0, 0, w - 0.36, d * 0.4, 0.012, "metal", 0),
    ...opens("slide_left", gateParts(0, w - 0.38, d * 0.5, h - 0.1), null),
  ]),
];
