import { groupOf, isMovable, middleOf, turnItems, withGroups } from "../../core/groups.ts";
import { freeOf, isLocked } from "../../core/locks.ts";
import { inProportion } from "../../core/model-shape.ts";
import { resizing } from "../own-models.ts";
import { nothing, svg } from "lit";
import { shiftWall, snapMove, wallNormal, wallRun } from "../../core/arrange.ts";
import { endsOf, fenceEnds, isRun, moveJoint, moveRun } from "../../core/fences.ts";
import { floorGeometry, type OpeningGeometry } from "../../core/floor-geometry.ts";
import {
  hidesUnder,
  hitTest,
  itemsAt,
  itemsInside,
  outlineOf,
  overlapping,
  toLocal,
} from "../../core/hit-test.ts";
import { boundsOf, edges } from "../../core/geometry/polygon.ts";
import {
  add,
  distance,
  dot,
  middle,
  normalizeDegrees,
  pointKey,
  rotate,
  roundMm,
  roundPoint,
  samePoint,
  scale,
  sub,
} from "../../core/geometry/vec.ts";
import { directionTo, lookingTo } from "../../core/sights.ts";
import {
  cornersOf,
  findItem,
  isArea,
  moveCorners,
  moveAreaCorner,
  moveItems,
  sameRef,
  splitWall,
  tidyAreas,
  updateItem,
  type ItemRef,
} from "../../core/ops.ts";
import { placeWiring } from "../../core/wiring.ts";
import { nearestWall, snapFurnitureToWall, snapPoint, type SnapGuide } from "../../core/snap.ts";
import { edgeKey, normalizeFloor } from "../../core/topology.ts";
import type { Floor, Point } from "../../core/types.ts";
import { t } from "../../i18n/editor.ts";
import { guides, handle, line, measure, opensTo, outline } from "./draw.ts";
import {
  snapOptions,
  touchOnly,
  type Drawing,
  type Pointer,
  type Screen,
  type Tool,
  type ToolHost,
} from "./tool.ts";

type Grip =
  | { readonly kind: "corner"; readonly at: Point }
  | { readonly kind: "side"; readonly at: Point; readonly wallId: string }
  | {
      /** A corner of an area outside, or the middle of a side, where a new one appears. */
      readonly kind: "area-corner" | "area-side";
      readonly at: Point;
      readonly index: number;
    }
  /** Where a camera looks, and one side of what it sees. */
  | { readonly kind: "aim" | "aim-side"; readonly at: Point }
  | { readonly kind: "turn"; readonly at: Point }
  /** Turns several things around their middle. */
  | { readonly kind: "turn-all"; readonly at: Point; readonly from: Point }
  | { readonly kind: "size"; readonly at: Point }
  | { readonly kind: "fence-end"; readonly at: Point; readonly end: number }
  | { readonly kind: "opening-end"; readonly at: Point; readonly end: "from" | "to" };

type Drag =
  | { readonly kind: "items"; readonly start: Point; readonly base: Floor }
  | {
      readonly kind: "name";
      readonly start: Point;
      readonly base: Floor;
      readonly ref: ItemRef;
      readonly from: Point;
    }
  | { readonly kind: "grip"; readonly start: Point; readonly base: Floor; readonly grip: Grip }
  | { readonly kind: "box"; readonly start: Point; readonly end: Point };

/** Radius of a handle with its border, in pixels. */
const HANDLE = 10;

/** How far the handle for turning stands away from a piece, in pixels. */
const TURN_GAP = 26;

/** And the ones of a camera, from its middle. */
const AIM_GAP = 74;

/** Selects, moves, resizes and turns things. */
export class SelectTool implements Tool {
  private active: Drag | null = null;
  private guides: readonly SnapGuide[] = [];
  protected readonly host: ToolHost;
  /** Only sockets, switches and devices. The house around them stays as it is. */
  protected readonly wiring: boolean = false;
  /** How far several things were turned since the handle was taken, in degrees. */
  private turned = 0;
  /** Whether the room of the name under the pointer was selected before this press. */
  private nameWasSelected = false;
  /** What was selected before this press, when it was one thing. */
  private before: ItemRef | null = null;
  /** Set by the last drawing, because handles have a size in pixels. */
  private zoom = 50;

  constructor(host: ToolHost) {
    this.host = host;
  }

  /** Nothing is being dragged. */
  get rests(): boolean {
    return this.active === null;
  }

  get hint(): string {
    const { selection } = this.host.state;
    const touch = touchOnly();
    if (selection.length === 0) return t(touch ? "hint.select_touch" : "hint.select");
    if (selection.length > 1) {
      const isGroup = this.isOneGroup(selection);
      return t(isGroup ? "hint.group" : "hint.selected_many", { count: selection.length });
    }
    if (isLocked(this.host.state.floor, selection[0]!)) return t("hint.locked");
    if (selection[0]!.kind === "wall") {
      return t(touch ? "hint.selected_wall_touch" : "hint.selected_wall");
    }
    if (!this.wiring && overlapping(this.host.state.committedFloor, selection[0]!).length > 0) {
      return t("hint.selected_overlap");
    }
    return t(touch ? "hint.selected_touch" : "hint.selected");
  }

  // ---------------------------------------------------------------------------------------
  // Handles

  private isOneGroup(selection: readonly ItemRef[]): boolean {
    const { floor } = this.host.state;
    const group = groupOf(floor, selection[0]!);
    return group !== null && selection.every((ref) => groupOf(floor, ref) === group);
  }

  /** Below everything that is selected. While it turns, the handle goes around with it. */
  private gripForAll(): Grip[] {
    const { committedFloor } = this.host.state;
    const selection = freeOf(committedFloor, this.host.state.selection);
    if (selection.length < 2 || !selection.every(isMovable)) return [];
    // A button of a device is as large on the screen as before when somebody zooms.
    const button = 20 / this.zoom;
    const box = boundsOf(
      selection.flatMap((ref) =>
        outlineOf(committedFloor, ref).flatMap(([x, y]): Point[] =>
          ref.kind === "device"
            ? [
                [x, y - button],
                [x, y + button],
              ]
            : [[x, y]],
        ),
      ),
    );
    const center = middleOf(committedFloor, selection);
    if (!box || !center) return [];
    const around = (p: Point): Point => add(center, rotate(sub(p, center), this.turned));
    const x = (box.minX + box.maxX) / 2;
    const from = around([x, box.maxY]);
    return [{ kind: "turn-all", at: around([x, box.maxY + TURN_GAP / this.zoom]), from }];
  }

  private grips(floor: Floor): Grip[] {
    const { single } = this.host.state;
    if (!single) return this.gripForAll();
    if (isLocked(floor, single)) return [];
    switch (single.kind) {
      case "room": {
        const room = findItem(floor, { kind: "room", id: single.id });
        if (!room) return [];
        const walls = new Map(floor.walls.map((w) => [edgeKey(w.a, w.b), w.id]));
        const seen = new Set<string>();
        const sides = [...edges(room.points)].flatMap(([a, b]): Grip[] => {
          const wallId = walls.get(edgeKey(a, b));
          if (!wallId) return [];
          // One handle for a straight side, even when other walls end on it.
          const run = wallRun(floor, wallId);
          const key = run
            .map((w) => w.id)
            .sort()
            .join();
          if (seen.has(key)) return [];
          seen.add(key);
          return [{ kind: "side", at: middle(a, b), wallId }];
        });
        return [...room.points.map((at): Grip => ({ kind: "corner", at })), ...sides];
      }
      case "wall": {
        const wall = findItem(floor, { kind: "wall", id: single.id });
        return wall ? [wall.a, wall.b].map((at) => ({ kind: "corner", at })) : [];
      }
      case "hole":
      case "ground": {
        const area = findItem(floor, { kind: single.kind, id: single.id });
        if (!area) return [];
        return [
          ...area.points.map((at, index): Grip => ({ kind: "area-corner", at, index })),
          ...[...edges(area.points)].flatMap(([a, b], index): Grip[] =>
            distance(a, b) * this.zoom > 60 ? [{ kind: "area-side", at: middle(a, b), index }] : [],
          ),
        ];
      }
      case "opening": {
        const g = this.openingGeometry(floor, single.id);
        if (!g) return [];
        const at = (offset: number): Point =>
          add(g.wall.wall.a, [g.wall.direction[0] * offset, g.wall.direction[1] * offset]);
        return [
          { kind: "opening-end", at: at(g.from), end: "from" },
          { kind: "opening-end", at: at(g.to), end: "to" },
        ];
      }
      case "furniture": {
        const f = findItem(floor, { kind: "furniture", id: single.id });
        if (!f) return [];
        if (isRun(f)) return endsOf(f).map((at, end): Grip => ({ kind: "fence-end", at, end }));
        const local = (x: number, y: number): Point => add([f.x, f.y], rotate([x, y], f.rotation));
        return [
          { kind: "turn", at: local(0, f.d / 2 + TURN_GAP / this.zoom) },
          { kind: "size", at: local(f.w / 2, f.d / 2) },
        ];
      }
      case "device": {
        const d = findItem(floor, { kind: "device", id: single.id });
        if (!d?.camera) return [];
        const { direction, angle } = d.camera;
        const at = (turn: number, far: number): Point =>
          add([d.x, d.y], scale(lookingTo(direction + turn), far / this.zoom));
        return [
          { kind: "aim", at: at(0, AIM_GAP) },
          ...(angle < 340 ? [{ kind: "aim-side" as const, at: at(angle / 2, AIM_GAP) }] : []),
        ];
      }
      case "wiring":
        return [];
    }
  }

  private openingGeometry(floor: Floor, id: string): OpeningGeometry | undefined {
    return floorGeometry(floor).openings.find((g) => g.opening.id === id);
  }

  private gripAt(p: Pointer): Grip | null {
    let best: Grip | null = null;
    let reach = p.tolerance * (p.touch ? 1.2 : 1);
    for (const grip of this.grips(this.host.state.floor)) {
      // Corners win from sides when both are close.
      const isCorner = grip.kind === "corner" || grip.kind === "area-corner";
      const gap = distance(grip.at, p.at) - (isCorner ? p.tolerance * 0.2 : 0);
      if (gap <= reach) {
        reach = gap;
        best = grip;
      }
    }
    return best;
  }

  /** Names lie on everything but devices. */
  protected hit(p: Pointer, through = false): ItemRef | null {
    const ref = hitTest(this.host.state.floor, p.at, p.tolerance, {
      deviceRadius: 18 / this.zoom,
      wiring: this.wiring,
    });
    if (this.wiring) return ref;
    return p.name && !through && ref?.kind !== "device" ? p.name.ref : ref;
  }

  /** What a drag moves: something small that is selected, although a larger thing covers it. */
  private grab(p: Pointer): ItemRef | null {
    const ref = this.hit(p);
    if (!ref || this.wiring || p.more) return ref;
    const { floor, selection } = this.host.state;
    const radius = 18 / this.zoom;
    const below = itemsAt(floor, p.at, p.tolerance, radius).find(
      (r) => selection.some((s) => sameRef(s, r)) && hidesUnder(floor, r, ref, radius),
    );
    return below ?? ref;
  }

  /** The next thing below the one that was selected already, and after the last one the first. */
  private below(p: Pointer): ItemRef | null {
    if (!this.before || this.wiring || p.more) return null;
    const pile = itemsAt(this.host.state.floor, p.at, p.tolerance, 18 / this.zoom);
    const i = pile.findIndex((ref) => sameRef(ref, this.before!));
    return i < 0 || pile.length < 2 ? null : (pile[i + 1] ?? p.name?.ref ?? pile[0]!);
  }

  // ---------------------------------------------------------------------------------------
  // Pointer

  tap(p: Pointer): void {
    const { state } = this.host;
    const below = this.below(p);
    if (below) {
      const group = groupOf(state.floor, below);
      // Inside of a group, one goes from one thing to the next.
      const isSame = group !== null && group === groupOf(state.floor, this.before!);
      state.select(isSame ? [below] : withGroups(state.floor, [below]));
      return;
    }
    // A name can cover a chair completely. The second tap goes through it.
    const ref = this.hit(p, this.nameWasSelected && !p.more);
    if (!ref) {
      if (!p.more) state.select([]);
      return;
    }
    // What belongs together is selected together, unless a double tap took out a single one.
    if (!p.more && state.single && sameRef(state.single, ref)) return;
    const refs = withGroups(state.floor, [ref]);
    if (!p.more) state.select(refs);
    else if (refs.every((r) => state.isSelected(r))) {
      state.select(state.selection.filter((r) => !refs.some((other) => sameRef(r, other))));
    } else state.select(withGroups(state.floor, [...state.selection, ref]));
  }

  /** A double tap on a wall adds a corner there. In a group, it selects only this one thing. */
  doubleTap(p: Pointer): boolean {
    const { state } = this.host;
    const ref = this.hit(p);
    if (ref && groupOf(state.floor, ref)) state.select([ref]);
    // Two quick taps are two taps: the second one goes to what is below.
    else if (this.below(p)) this.tap(p);
    if (ref?.kind !== "wall") return ref !== null;
    state.commitFloor(splitWall(state.committedFloor, ref.id, p.at));
    return true;
  }

  down(p: Pointer): boolean {
    const { state } = this.host;
    const base = state.committedFloor;
    this.before = state.single;
    this.nameWasSelected = p.name !== undefined && state.isSelected(p.name.ref);
    const grip = this.gripAt(p);
    // On a name, only a handle that one really touches wins.
    if (grip && !(p.name && distance(grip.at, p.at) * this.zoom > HANDLE)) {
      this.active = { kind: "grip", start: p.at, base, grip };
      return true;
    }
    const ref = this.grab(p);
    if (p.name && ref === p.name.ref && !p.more && this.takeName(ref, p.name.at, p)) return true;
    if (p.more && (!ref || ref.kind === "room" || isArea(ref))) {
      this.active = { kind: "box", start: p.at, end: p.at };
      return true;
    }
    if (!ref || p.more) return false;
    const selected = state.selection.some((r) => sameRef(r, ref));
    // Large things have to be selected first, so that moving the plan does not move a room.
    // On a touch screen this goes for everything.
    const small = !["room", "wall", "ground", "hole"].includes(ref.kind);
    if (isLocked(base, ref)) return false;
    if (!selected && (p.touch || !small)) return false;
    if (!selected) state.select(withGroups(state.floor, [ref]));
    this.active = { kind: "items", start: p.at, base };
    return true;
  }

  /** Like every small thing: with a finger, its room has to be selected first. */
  private takeName(ref: ItemRef, from: Point, p: Pointer): boolean {
    const { state } = this.host;
    if (state.isSelected(ref)) {
      // With several things selected, all of them move.
      if (!state.single) return false;
    } else {
      if (p.touch) return false;
      state.select([ref]);
    }
    this.active = { kind: "name", start: p.at, base: state.committedFloor, ref, from };
    return true;
  }

  drag(p: Pointer): void {
    const { state } = this.host;
    const drag = this.active;
    if (!drag) return;
    if (drag.kind === "box") {
      this.active = { ...drag, end: p.at };
      this.host.redraw();
      return;
    }
    this.guides = [];
    const by = sub(p.at, drag.start);
    if (drag.kind === "name") {
      const name_at = roundPoint(add(drag.from, by));
      state.preview(updateItem(drag.base, drag.ref, { name_at }));
      return;
    }
    state.preview(
      drag.kind === "grip"
        ? this.moveGrip(drag.base, drag.grip, p, by)
        : this.moveSelection(drag.base, p, by),
    );
  }

  drop(p: Pointer): void {
    const { state } = this.host;
    const drag = this.active;
    this.drag(p);
    this.active = null;
    this.guides = [];
    this.turned = 0;
    if (drag?.kind === "box") {
      const inside = itemsInside(state.floor, drag.start, drag.end, this.wiring);
      state.select(withGroups(state.floor, [...state.selection, ...inside]));
    } else if (drag) {
      state.commitFloor(tidyAreas(normalizeFloor(state.floor)));
    }
  }

  cancelDrag(): void {
    this.active = null;
    this.guides = [];
    this.turned = 0;
    this.host.state.preview(null);
  }

  cancel(): boolean {
    if (this.active) {
      this.cancelDrag();
      return true;
    }
    if (this.host.state.selection.length === 0) return false;
    this.host.state.select([]);
    return true;
  }

  // ---------------------------------------------------------------------------------------
  // Moving

  private moveSelection(base: Floor, p: Pointer, by: Point): Floor {
    const { state } = this.host;
    const { single } = state;
    const selection = freeOf(base, state.selection);
    if (single) {
      switch (single.kind) {
        case "wall":
          return this.pushWall(base, single.id, p, by);
        case "opening":
          return this.slideOpening(base, single.id, p, by);
        case "furniture": {
          const f = findItem(base, { kind: "furniture", id: single.id });
          if (!f) return base;
          if (isRun(f)) return moveRun(base, f.id, this.onGrid(by, p));
          const at = add([f.x, f.y], by);
          const near =
            p.alt === state.snapping ? null : snapFurnitureToWall(base, at, f, p.tolerance);
          if (near) {
            return updateItem(
              base,
              { kind: "furniture", id: f.id },
              {
                x: near.point[0],
                y: near.point[1],
                rotation: near.rotation,
              },
            );
          }
          const [x, y] = this.onGrid(at, p);
          return updateItem(base, { kind: "furniture", id: f.id }, { x, y });
        }
        case "device": {
          const d = findItem(base, { kind: "device", id: single.id });
          if (!d) return base;
          const [x, y] = this.onGrid(add([d.x, d.y], by), p);
          return updateItem(base, { kind: "device", id: d.id }, { x, y });
        }
        case "wiring": {
          const w = findItem(base, { kind: "wiring", id: single.id });
          if (!w) return base;
          const at = add([w.x, w.y], by);
          const near = placeWiring(base, w.kind, at, p.alt === state.snapping ? 0 : p.tolerance);
          const [x, y] = samePoint(near, roundPoint(at)) ? this.onGrid(at, p) : near;
          return updateItem(base, { kind: "wiring", id: w.id }, { x, y });
        }
        case "room":
        case "ground":
        case "hole":
          break;
      }
    }
    const areas = selection.filter(isArea).flatMap((ref) => findItem(base, ref) ?? []);
    const corners = [...cornersOf(base, selection), ...areas.flatMap((g) => g.points)];
    const move = corners.length
      ? snapMove(base, corners, by, snapOptions(state, p))
      : { by: this.onGrid(by, p), guides: [] };
    this.guides = move.guides;
    return moveItems(base, selection, move.by);
  }

  private onGrid(p: Point, pointer: Pointer): Point {
    const { grid } = snapOptions(this.host.state, pointer);
    return grid > 0
      ? roundPoint([Math.round(p[0] / grid) * grid, Math.round(p[1] / grid) * grid])
      : roundPoint(p);
  }

  /** A wall moves sideways, and takes the rest of its straight line along. */
  private pushWall(base: Floor, wallId: string, p: Pointer, by: Point): Floor {
    const run = wallRun(base, wallId);
    if (run.length === 0) return base;
    const corners = run.flatMap((w) => [w.a, w.b]);
    const move = snapMove(base, corners, by, snapOptions(this.host.state, p), wallNormal(run[0]!));
    this.guides = move.guides;
    return moveCorners(base, shiftWall(base, wallId, move.by));
  }

  /** Slides along the wall, or jumps to another wall that is closer to the pointer. */
  private slideOpening(base: Floor, id: string, p: Pointer, by: Point): Floor {
    const g = this.openingGeometry(base, id);
    if (!g) return base;
    const wall = nearestWall(base, add(g.center, by), Math.max(0.5, p.tolerance * 2));
    if (!wall) return base;
    const { grid } = snapOptions(this.host.state, p);
    const offset = grid > 0 ? Math.round(wall.offset / grid) * grid : wall.offset;
    return updateItem(base, { kind: "opening", id }, { wall_id: wall.wallId, offset });
  }

  private moveGrip(base: Floor, grip: Grip, p: Pointer, by: Point): Floor {
    const { state } = this.host;
    const { single } = state;
    switch (grip.kind) {
      case "corner": {
        const snapped = snapPoint(
          base,
          add(grip.at, by),
          snapOptions(state, p, { ignore: (q) => pointKey(q) === pointKey(grip.at) }),
        );
        this.guides = snapped.guides;
        return moveCorners(base, new Map([[pointKey(grip.at), snapped.point]]));
      }
      case "side":
        return this.pushWall(base, grip.wallId, p, by);
      case "aim":
      case "aim-side": {
        const d = single && findItem(base, { kind: "device", id: single.id });
        if (!d?.camera) return base;
        const { camera } = d;
        const to = directionTo([d.x, d.y], add(grip.at, by));
        const step = state.snapping !== p.alt ? 5 : 1;
        const round = (v: number): number => Math.round(v / step) * step;
        const patch =
          grip.kind === "aim"
            ? { direction: normalizeDegrees(round(to)) }
            : {
                // The same on both sides of the middle.
                angle: Math.min(
                  360,
                  Math.max(10, round(Math.abs(((to - camera.direction + 540) % 360) - 180) * 2)),
                ),
              };
        return updateItem(base, { kind: "device", id: d.id }, { camera: { ...camera, ...patch } });
      }
      case "fence-end": {
        const f = single && findItem(base, { kind: "furniture", id: single.id });
        if (!f) return base;
        const snapped = snapPoint(
          base,
          add(grip.at, by),
          snapOptions(state, p, {
            anchor: endsOf(f)[1 - grip.end]!,
            extra: fenceEnds(base).filter((q) => distance(q, grip.at) > 0.05),
          }),
        );
        this.guides = snapped.guides;
        return moveJoint(base, grip.at, snapped.point);
      }
      case "area-corner":
      case "area-side": {
        const points = isArea(single) ? findItem(base, single)?.points : undefined;
        if (!isArea(single) || !points) return base;
        const before = points[(grip.index + points.length - 1) % points.length];
        const snapped = snapPoint(
          base,
          add(grip.at, by),
          snapOptions(state, p, {
            anchor: grip.kind === "area-corner" ? before! : points[grip.index]!,
            ignore: (q) => pointKey(q) === pointKey(grip.at),
          }),
        );
        this.guides = snapped.guides;
        return moveAreaCorner(base, single, grip.index, snapped.point, grip.kind === "area-side");
      }
      case "opening-end": {
        const g = single ? this.openingGeometry(base, single.id) : undefined;
        if (!g) return base;
        const { grid } = snapOptions(state, p);
        const raw = dot(sub(p.at, g.wall.wall.a), g.wall.direction);
        const at = grid > 0 ? Math.round(raw / grid) * grid : raw;
        const from = grip.end === "from" ? Math.min(at, g.to - 0.2) : g.from;
        const to = grip.end === "to" ? Math.max(at, g.from + 0.2) : g.to;
        const a = Math.max(0, from);
        const b = Math.min(g.wall.length, to);
        return updateItem(
          base,
          { kind: "opening", id: g.opening.id },
          {
            width: roundMm(b - a),
            offset: roundMm((a + b) / 2),
          },
        );
      }
      case "turn": {
        const f = single && findItem(base, { kind: "furniture", id: single.id });
        if (!f) return base;
        const [x, y] = sub(p.at, [f.x, f.y]);
        const raw = (Math.atan2(y, x) * 180) / Math.PI - 90;
        const step = p.alt === state.snapping ? 1 : 15;
        const rotation = normalizeDegrees(Math.round(raw / step) * step);
        return updateItem(base, { kind: "furniture", id: f.id }, { rotation });
      }
      case "turn-all": {
        const selection = freeOf(base, state.selection);
        const center = middleOf(base, selection);
        if (!center) return base;
        const angle = ([x, y]: Point): number => (Math.atan2(y, x) * 180) / Math.PI;
        const raw = angle(sub(p.at, center)) - angle(sub(grip.at, center));
        const step = p.alt === state.snapping ? 1 : 15;
        this.turned = normalizeDegrees(Math.round(raw / step) * step);
        return turnItems(base, selection, this.turned);
      }
      case "size": {
        const f = single && findItem(base, { kind: "furniture", id: single.id });
        if (!f) return base;
        // The opposite corner stays where it is.
        const fixed = add([f.x, f.y], rotate([-f.w / 2, -f.d / 2], f.rotation));
        const [x, y] = toLocal({ x: fixed[0], y: fixed[1], rotation: f.rotation }, p.at);
        const { grid } = snapOptions(state, p);
        const size = (v: number): number =>
          Math.max(0.1, grid > 0 ? Math.round(v / grid) * grid : roundMm(v));
        let [w, d, h] = [roundMm(size(x)), roundMm(size(y)), f.h];
        if (f.model && resizing.keepsShape) {
          // As large as the pointer wants it in one of the two directions.
          ({ w, d, h } = inProportion(f, w / f.w > d / f.d ? { w } : { d }));
        }
        const center = roundPoint(add(fixed, rotate([w / 2, d / 2], f.rotation)));
        return updateItem(
          base,
          { kind: "furniture", id: f.id },
          { w, d, h, x: center[0], y: center[1] },
        );
      }
    }
  }

  // ---------------------------------------------------------------------------------------
  // Drawing

  draw(screen: Screen): Drawing {
    this.zoom = screen.zoom;
    const { state } = this.host;
    const { floor, selection } = state;
    const drag = this.active;
    return svg`
      ${selection.map((ref) => this.drawSelected(screen, ref))}
      ${guides(screen, this.guides)}
      ${this.drawMeasures(screen, floor)}
      ${
        drag?.kind === "box"
          ? outline(
              screen,
              [drag.start, [drag.end[0], drag.start[1]], drag.end, [drag.start[0], drag.end[1]]],
              "box",
            )
          : nothing
      }
      ${this.grips(floor).map((grip) =>
        grip.kind === "turn" || grip.kind === "aim" || grip.kind === "turn-all"
          ? svg`${line(screen, grip.kind === "turn-all" ? grip.from : this.gripFrom(floor), grip.at, "stem")}${handle(screen, grip.at, "turn", 8)}`
          : handle(
              screen,
              grip.at,
              grip.kind.replace("area-", ""),
              grip.kind.endsWith("side") ? 6 : 7,
            ),
      )}`;
  }

  /** Where the line to a handle for turning starts: the front of a piece, or a camera. */
  private gripFrom(floor: Floor): Point {
    const { single } = this.host.state;
    if (single?.kind === "device") {
      const d = findItem(floor, { kind: "device", id: single.id });
      return d ? [d.x, d.y] : [0, 0];
    }
    const f = single && findItem(floor, { kind: "furniture", id: single.id });
    return f ? add([f.x, f.y], rotate([0, f.d / 2], f.rotation)) : [0, 0];
  }

  private drawSelected(screen: Screen, ref: ItemRef): Drawing {
    // Devices have a ring around their button.
    if (ref.kind === "device" || ref.kind === "wiring") return nothing;
    const { floor } = this.host.state;
    const points = outlineOf(floor, ref);
    if (points.length === 0) return nothing;
    // The plan shows this for doors anyway.
    const g = ref.kind === "opening" ? this.openingGeometry(floor, ref.id) : undefined;
    return svg`${outline(screen, points, "selected")}
      ${g && g.opening.type !== "door" ? opensTo(screen, g) : nothing}`;
  }

  /** Lengths of what is selected. For rooms: between the walls. */
  private drawMeasures(screen: Screen, floor: Floor): Drawing {
    const { single } = this.host.state;
    if (single?.kind === "room") {
      const g = floorGeometry(floor).rooms.find((r) => r.room.id === single.id);
      if (!g) return nothing;
      const inward = g.inner.length > 0 && signed(g.inner) > 0 ? 1 : -1;
      return svg`${[...edges(straightCorners(g.inner))].map(([a, b]) => measure(screen, a, b, 14 * inward))}`;
    }
    if (isArea(single)) {
      const points = findItem(floor, single)?.points ?? [];
      // The sides of a round hole would only be a cloud of numbers.
      if (points.length > 12) return nothing;
      const outward = signed(points) > 0 ? -1 : 1;
      return svg`${[...edges(points)].map(([a, b]) => measure(screen, a, b, 16 * outward))}`;
    }
    if (single?.kind === "furniture") {
      const f = findItem(floor, { kind: "furniture", id: single.id });
      return f && isRun(f) ? measure(screen, ...endsOf(f), 18) : nothing;
    }
    if (single?.kind === "wall") {
      const wall = findItem(floor, { kind: "wall", id: single.id });
      return wall ? measure(screen, wall.a, wall.b, 18) : nothing;
    }
    if (single?.kind === "opening") {
      const g = this.openingGeometry(floor, single.id);
      if (!g) return nothing;
      const { a, b } = g.wall.wall;
      const at = (offset: number): Point =>
        add(a, [g.wall.direction[0] * offset, g.wall.direction[1] * offset]);
      return svg`${measure(screen, a, at(g.from), 18)}${measure(screen, at(g.from), at(g.to), 18)}${measure(screen, at(g.to), b, 18)}`;
    }
    return nothing;
  }
}

function signed(points: readonly Point[]): number {
  let sum = 0;
  for (const [a, b] of edges(points)) sum += a[0] * b[1] - a[1] * b[0];
  return sum;
}

/** Without the corners that lie in the middle of a straight side. */
function straightCorners(points: readonly Point[]): Point[] {
  return points.filter((p, i) => {
    const a = sub(p, points[(i + points.length - 1) % points.length]!);
    const b = sub(points[(i + 1) % points.length]!, p);
    return Math.abs(a[0] * b[1] - a[1] * b[0]) > 1e-4;
  });
}

/** Every tap adds a thing, or takes it out again. Like holding Shift, but also for fingers. */
export class SelectMoreTool extends SelectTool {
  override get hint(): string {
    return t("hint.select_more", { count: this.host.state.selection.length });
  }

  override tap(p: Pointer): void {
    super.tap({ ...p, more: true });
  }

  /** Only what can be in a group. Rooms, walls and names are too easy to touch by mistake. */
  protected override hit(p: Pointer): ItemRef | null {
    const ref = super.hit(p, true);
    return ref && isMovable(ref) ? ref : null;
  }

  /** Two things one after the other. The view does not jump. */
  override doubleTap(p: Pointer): boolean {
    this.tap(p);
    return true;
  }

  /** Only what is selected already moves. A mouse would replace the selection otherwise. */
  override down(p: Pointer): boolean {
    return super.down({ ...p, touch: true });
  }
}
