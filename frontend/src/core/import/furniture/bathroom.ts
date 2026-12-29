/** Bathrooms: toilets, basins, bathtubs and showers. */
import { dot, normal, sub } from "../../geometry/vec.ts";
import { facing, type Finder } from "./finder.ts";
import { typeFor } from "./names.ts";
import { boxAround, inBox, type Body, type Box } from "./shapes.ts";

/** An oval with a small box at its end. The box tells the direction: an oval has none. */
export function findToilets(f: Finder): void {
  const bowls = f.free(
    (b) =>
      b.shape !== "box" &&
      b.points.length > 6 &&
      b.short >= 0.28 &&
      b.short <= 0.52 &&
      b.long <= 0.75,
  );
  for (const bowl of bowls) {
    if (!f.isFree(bowl)) continue;
    const tanks = f.free(
      (b) => b !== bowl && b.long >= 0.24 && b.long <= 0.7 && b.short >= 0.05 && b.short <= 0.32,
    );
    for (const tank of tanks) {
      const v = normal(tank.u);
      const front = dot(sub(bowl.center, tank.center), v) > 0 ? v : ([-v[0], -v[1]] as const);
      const [from, back] = [-tank.short / 2, tank.short / 2].map(
        (d) => dot(tank.center, front) + d,
      ) as [number, number];
      const along = bowl.points.map((p) => dot(p, front));
      const across = bowl.points.map((p) => dot(sub(p, tank.center), tank.u));
      const [start, to] = [Math.min(...along), Math.max(...along)];
      const [left, right] = [Math.min(...across), Math.max(...across)];
      const touches = start > back - 0.2 && start < back + 0.08;
      if (!touches || to - from < 0.45 || Math.abs(left + right) > 0.2) continue;
      const far = (from + to) / 2 - dot(tank.center, front);
      f.use(bowl, tank);
      f.mark(bowl.center, "bath");
      f.add(
        "toilet",
        [tank.center[0] + front[0] * far, tank.center[1] + front[1] * far],
        { w: Math.max(right - left, tank.long), d: to - from },
        facing(front),
      );
      break;
    }
  }
}

/** Drawn with a curve, or with round corners. */
const isSoft = (b: Body): boolean => b.shape === "round" || b.points.length > 6;

/** A box with something oval in it: a basin, or a bathtub when it is large. */
export function findBasins(f: Finder): void {
  for (const box of f.free((b) => b.shape === "box" && b.inside.length > 0)) {
    if (!f.isFree(box) || f.useOf(box.center) === "kitchen") continue;
    const bowls = box.inside.filter(
      (i) => i.short > 0.14 && i.area > box.area * 0.1 && f.isFree(i),
    );
    const [bowl] = bowls;
    if (!bowl) continue;
    const soft = isSoft(bowl);
    if (box.short >= 0.55 && box.long >= 1.15 && box.long <= 2.3 && bowl.area > box.area * 0.4) {
      const type = typeFor("bathtub", box.long, box.short);
      // A box in a box can be many things. With round corners, it is a bathtub.
      if (!type || (!soft && (box.part.vague || f.useOf(box.center) !== "bath"))) continue;
      f.use(box);
      f.mark(box.center, "bath");
      f.stand(type, box);
    } else if (soft && box.short <= 0.75 && box.long <= 2.2 && bowls.length <= 2) {
      const type = typeFor("washbasin", box.long, box.short);
      if (!type) continue;
      f.use(box);
      f.stand(bowls.length === 2 && box.long > 0.9 ? "double_washbasin" : type, box);
    }
  }
  // Only the bowl, with a drain in it.
  for (const bowl of f.clear((b) => isSoft(b) && b.short >= 0.28 && b.long <= 0.75)) {
    const drain = bowl.inside.some((i) => i.shape === "round" && i.long < 0.1);
    if (!f.isFree(bowl) || !drain || bowl.long < 0.36 || f.gapBehind(bowl) > 0.2) continue;
    f.use(bowl);
    f.stand("washbasin", bowl);
  }
}

const isTray = (b: Box): boolean => b.short >= 0.62 && b.long <= 1.75 && b.long / b.short < 2;

/** A tray with a drain. In a corner, two of its sides are often the walls. */
export function findShowers(f: Finder): void {
  for (const drain of f.clear((b) => b.shape === "round" && b.long <= 0.24 && b.long >= 0.04)) {
    if (!f.isFree(drain)) continue;
    const body = f.clear((b) => isTray(b) && b.inside.includes(drain)).pop();
    const open = (): Box | undefined =>
      f.parts
        .filter((p) => p !== drain.part && p.points.length >= 3 && p.points.length < 20)
        .map((p) => boxAround(p.points, 0, true))
        .find((b): b is Box => b !== null && isTray(b) && inBox(drain.center, b, -0.05));
    const tray = body ?? open();
    if (!tray) continue;
    const inside = f.clear((b) => b !== drain && b !== body && inBox(b.center, tray));
    // Several rings are a hob or a lamp.
    if (inside.filter((b) => b.shape === "round" && b.long < 0.35).length > 1) continue;
    f.use(drain, ...inside.filter((b) => b.long <= tray.long + 0.05));
    if (body) f.use(body);
    f.mark(tray.center, "bath");
    f.stand("shower", tray);
  }
}
