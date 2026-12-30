import { describe, expect, test } from "vitest";
import {
  cameraAxes,
  fitCamera,
  limitCamera,
  mixCameras,
  panCamera,
  pointAtHeight,
  project,
  zoomCamera,
  type Box3,
  type Camera,
  type Point3,
} from "../../../src/core/camera.ts";
import { wallLooks, type WallLook, type WallStyle } from "../../../src/core/cutaway.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { daylight } from "../../../src/core/sun.ts";
import { chooseView, type Hardware } from "../../../src/core/view-choice.ts";
import { sampleHome } from "../../../../scripts/samples/home.ts";

const SIZE = { width: 800, height: 600 };
const BOX: Box3 = { minX: 0, maxX: 9, minY: 0, maxY: 7, minZ: 0, maxZ: 2.5 };

describe("camera", () => {
  test("from above, the plan has the same direction as in 2D", () => {
    for (const [azimuth, right, down] of [
      [0, [1, 0], [0, 1]],
      // Turned by a quarter: the top of the plan is on the right.
      [90, [0, -1], [1, 0]],
    ] as const) {
      const axes = cameraAxes({ target: [4, 3, 0], distance: 10, azimuth, polar: 0 });
      const at = ([dx, dy]: readonly [number, number]) => project(axes, SIZE, [4 + dx, 3 + dy, 0])!;
      expect(at([0, 0])).toEqual([400, 300]);
      expect(at(right)[0]).toBeGreaterThan(410);
      expect(at(right)[1]).toBeCloseTo(300);
      expect(at(down)[1]).toBeGreaterThan(310);
    }
  });

  test("high things are further up on the screen", () => {
    const axes = cameraAxes({ target: [4, 3, 0], distance: 12, azimuth: 30, polar: 50 });
    expect(project(axes, SIZE, [4, 3, 2])![1]).toBeLessThan(project(axes, SIZE, [4, 3, 0])![1]);
    expect(project(axes, SIZE, [4 + 50, 3 + 50, 60])).toBeNull();
  });

  test("a point on the floor is found again from its place on the screen", () => {
    const camera: Camera = { target: [4, 3, 0], distance: 12, azimuth: 200, polar: 60 };
    const axes = cameraAxes(camera);
    for (const p of [
      [1, 1, 0],
      [7, 6, 0],
      [5, 2, 2.4],
    ] as Point3[]) {
      const found = pointAtHeight(axes, SIZE, project(axes, SIZE, p)!, p[2])!;
      expect(found[0]).toBeCloseTo(p[0]);
      expect(found[1]).toBeCloseTo(p[1]);
    }
    // Into the sky.
    const flat = cameraAxes({ ...camera, polar: 80 });
    expect(pointAtHeight(flat, SIZE, [400, 0], 0)).toBeNull();
  });

  test.each([
    [0, 0],
    [35, 50],
    [200, 75],
  ])("everything fits on the screen from azimuth %d, polar %d", (azimuth, polar) => {
    for (const size of [SIZE, { width: 360, height: 640 }, { width: 900, height: 260 }]) {
      const axes = cameraAxes(fitCamera(BOX, size, { azimuth, polar }, 20));
      const seen = [0, 9].flatMap((x) =>
        [0, 7].flatMap((y) => [0, 2.5].map((z) => project(axes, size, [x, y, z])!)),
      );
      const xs = seen.map((p) => p[0]);
      const ys = seen.map((p) => p[1]);
      expect(Math.min(...xs)).toBeGreaterThan(18);
      expect(Math.max(...xs)).toBeLessThan(size.width - 18);
      expect(Math.min(...ys)).toBeGreaterThan(18);
      expect(Math.max(...ys)).toBeLessThan(size.height - 18);
      // And it is as large as possible in one direction.
      const wide = (Math.max(...xs) - Math.min(...xs)) / size.width;
      const high = (Math.max(...ys) - Math.min(...ys)) / size.height;
      expect(Math.max(wide, high)).toBeGreaterThan(0.75);
    }
  });

  test("moving and zooming keep the point under the finger", () => {
    const camera: Camera = { target: [4, 3, 0], distance: 12, azimuth: 25, polar: 45 };
    const from = project(cameraAxes(camera), SIZE, [5, 4, 0])!;
    const moved = panCamera(camera, SIZE, from, [from[0] + 60, from[1] - 40]);
    const after = project(cameraAxes(moved), SIZE, [5, 4, 0])!;
    expect(after[0]).toBeCloseTo(from[0] + 60, 0);
    expect(after[1]).toBeCloseTo(from[1] - 40, 0);

    const closer = zoomCamera(camera, SIZE, from, 1.5, { maxDistance: 40 });
    expect(closer.distance).toBeCloseTo(8);
    const same = project(cameraAxes(closer), SIZE, [5, 4, 0])!;
    expect(Math.hypot(same[0] - from[0], same[1] - from[1])).toBeLessThan(3);
  });

  test("limits keep the home in view", () => {
    const lost: Camera = { target: [500, -30, 9], distance: 900, azimuth: -90, polar: 120 };
    expect(limitCamera(lost, { box: BOX, maxDistance: 30 })).toEqual({
      target: [9, 0, 2.5],
      distance: 30,
      azimuth: 270,
      polar: 80,
    });
  });

  test("a flight turns the short way round", () => {
    const a: Camera = { target: [0, 0, 0], distance: 4, azimuth: 350, polar: 0 };
    const b: Camera = { target: [2, 0, 0], distance: 16, azimuth: 10, polar: 40 };
    expect(mixCameras(a, b, 0.5)).toEqual({
      target: [1, 0, 0],
      distance: 8,
      azimuth: 360,
      polar: 20,
    });
    expect(mixCameras(a, b, 1)).toBe(b);
  });
});

describe("walls in the way", () => {
  const geometry = floorGeometry(sampleHome());
  const looks = (style: WallStyle, azimuth: number, polar: number): WallLook[] => {
    const camera = fitCamera(BOX, SIZE, { azimuth, polar });
    return wallLooks(geometry, style, cameraAxes(camera).eye, polar);
  };
  const heights = (azimuth: number, polar: number): number[] =>
    looks("cut", azimuth, polar).map((l) => l.height);
  const along = (axis: 0 | 1, at: number): number[] =>
    geometry.walls.flatMap((w, i) => (w.wall.a[axis] === at && w.wall.b[axis] === at ? [i] : []));

  test("the front goes down, the back stays, whatever the direction", () => {
    const full = geometry.floor.height;
    // The camera is at the bottom of the plan, y = 8.6 is in front.
    const south = heights(0, 50);
    for (const i of along(1, 8.6)) expect(south[i]).toBeLessThan(0.5);
    for (const i of along(1, 0)) expect(south[i]).toBe(full);
    // Walls inside stay high enough to see that they are walls.
    for (const i of along(1, 5.4)) expect(south[i]).toBe(1);
    const north = heights(180, 50);
    for (const i of along(1, 8.6)) expect(north[i]).toBe(full);
    for (const i of along(1, 0)) expect(north[i]).toBeLessThan(0.5);
  });

  test("from above, all walls stay", () => {
    expect(new Set(heights(30, 5))).toEqual(new Set([geometry.floor.height]));
  });

  test("full and low walls do not depend on the camera", () => {
    const eye: Point3 = [0, 30, 20];
    for (const [style, height] of [
      ["full", 2.5],
      ["low", 1],
    ] as const) {
      for (const look of wallLooks(geometry, style, eye, 50)) {
        expect(look).toEqual({ height, clear: false });
      }
    }
  });

  test("glass walls keep their height, and are the same ones that would go down", () => {
    for (const azimuth of [0, 45, 130, 270]) {
      const cut = looks("cut", azimuth, 50);
      const glass = looks("glass", azimuth, 50);
      expect(glass.map((l) => l.height)).toEqual(geometry.walls.map((w) => w.height));
      expect(glass.map((l) => l.clear)).toEqual(cut.map((l, i) => l.height < glass[i]!.height));
      expect(glass.some((l) => l.clear)).toBe(true);
    }
  });

  test.each(["cut", "glass"] as const)("a wall does not flicker at the limit: %s", (style) => {
    const eye: Point3 = [4.5, 22, 30];
    const at = (polar: number, before: WallLook[] | null = null): WallLook[] =>
      wallLooks(geometry, style, eye, polar, before);
    const isOpen = ({ height, clear }: WallLook): boolean => clear || height < 2.5;
    const open = at(21);
    expect(open.some(isOpen)).toBe(true);
    expect(at(19).some(isOpen)).toBe(false);
    expect(at(19, open)).toEqual(open);
    expect(at(16, open).some(isOpen)).toBe(false);
  });
});

describe("daylight", () => {
  const sun = (elevation: number, azimuth: number) => ({
    "sun.sun": {
      entity_id: "sun.sun",
      state: elevation > 0 ? "above_horizon" : "below_horizon",
      attributes: { elevation, azimuth },
    },
  });

  test("the sun shines from the right side", () => {
    // North is up: at noon the sun is in the south, at the bottom of the plan.
    const noon = daylight(sun(50, 180), 0);
    expect(noon.direction[0]).toBeCloseTo(0);
    expect(noon.direction[1]).toBeGreaterThan(0.5);
    expect(noon.direction[2]).toBeGreaterThan(0.7);
    expect(noon).toMatchObject({ day: 1, sun: 1 });
    // In the east in the morning, on the right.
    expect(daylight(sun(20, 90), 0).direction[0]).toBeGreaterThan(0.9);
    // North is to the right: then the south is on the left.
    expect(daylight(sun(30, 180), 90).direction[0]).toBeLessThan(-0.8);
  });

  test("night, dawn, and no sun at all", () => {
    expect(daylight(sun(-30, 0), 0)).toMatchObject({ day: 0, sun: 0 });
    const dawn = daylight(sun(1, 100), 0);
    expect(dawn.day).toBeGreaterThan(0.3);
    expect(dawn.day).toBeLessThan(0.8);
    // Low sun is orange.
    expect(dawn.color[2]).toBeLessThan(130);
    expect(daylight({}, 0)).toMatchObject({ day: 1, sun: 1 });
    expect(daylight(null, 0)).toMatchObject({ day: 1 });
  });
});

test("the view: the person first, then the card, then the hardware", () => {
  const good: Hardware = { webgl: true, software: false, cores: 8, memory: 8 };
  const never = (): Hardware => {
    throw new Error("not needed");
  };
  expect(chooseView("3d", "2d", never)).toBe("2d");
  expect(chooseView("3d", null, never)).toBe("3d");
  expect(chooseView("auto", null, () => good)).toBe("3d");
  for (const weak of [{ webgl: false }, { software: true }, { cores: 2 }, { memory: 2 }]) {
    expect(chooseView("auto", null, () => ({ ...good, ...weak }))).toBe("2d");
  }
  expect(chooseView("auto", null, () => ({ ...good, memory: null }))).toBe("3d");
});
