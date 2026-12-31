import { RAILINGS, addBalcony, isUpper } from "../../core/balcony.ts";
import { nothing, svg } from "lit";
import { isSimplePolygon } from "../../core/geometry/polygon.ts";
import { addFence, fenceEnds } from "../../core/fences.ts";
import { distance, dot, sub } from "../../core/geometry/vec.ts";
import {
  GROUND_KINDS,
  addGround,
  addHole,
  addOpening,
  addRoom,
  addWall,
  stripAlong,
  updateItem,
  type GroundKind,
} from "../../core/ops.ts";
import { floorGeometry } from "../../core/floor-geometry.ts";
import { nearestWall, snapPoint, type SnapResult } from "../../core/snap.ts";
import type { Opening, OpeningType, Point } from "../../core/types.ts";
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

const MIN_ROOM = 0.3;

const corners = (a: Point, b: Point): Point[] => [a, [b[0], a[1]], b, [a[0], b[1]]];

/** Drag for a rectangle, or tap corner by corner for any shape. */
export class RoomTool implements Tool {
  readonly cursor = "crosshair";
  protected readonly host: ToolHost;
  protected points: Point[] = [];
  /** Corners that are needed for a shape. */
  protected readonly least: number = 3;
  /** A lawn ends at the outside of a wall, a room in its middle. */
  protected readonly joinsWalls: boolean = true;
  private start: SnapResult | null = null;
  private next: SnapResult | null = null;

  constructor(host: ToolHost) {
    this.host = host;
  }

  get hint(): string {
    const { state } = this.host;
    const touch = touchOnly();
    if (this.start) return t("hint.room_drag");
    if (this.points.length > 0) return t(touch ? "hint.room_points_touch" : "hint.room_points");
    if (state.showPicture && state.floor.background.image_id) return t("hint.room_trace");
    return t(touch ? "hint.room_touch" : "hint.room");
  }

  /** What a drag from one point to another makes. */
  protected fromDrag(a: Point, b: Point): Point[] | null {
    const [w, d] = sub(b, a);
    return Math.abs(w) >= MIN_ROOM && Math.abs(d) >= MIN_ROOM ? corners(a, b) : null;
  }

  /** What tapping corner by corner makes. */
  protected fromPoints(points: readonly Point[]): Point[] {
    return [...points];
  }

  private snap(p: Pointer): SnapResult {
    const { state } = this.host;
    return snapPoint(
      state.committedFloor,
      p.at,
      snapOptions(state, p, {
        anchor: this.points[this.points.length - 1] ?? null,
        extra: this.points,
        thick: this.joinsWalls,
      }),
    );
  }

  down(p: Pointer): boolean {
    if (this.points.length === 0) this.start = this.snap(p);
    return true;
  }

  drag(p: Pointer): void {
    this.next = this.snap(p);
    this.host.redraw();
  }

  drop(p: Pointer): void {
    const { start } = this;
    this.start = null;
    this.next = null;
    if (!start) {
      this.tap(p);
      return;
    }
    const end = this.snap(p).point;
    const shape = this.fromDrag(start.point, end);
    if (shape) this.add(shape);
    else this.host.redraw();
  }

  cancelDrag(): void {
    this.start = null;
    this.next = null;
    this.host.redraw();
  }

  tap(p: Pointer): void {
    const { point } = this.snap(p);
    const [first] = this.points;
    if (first && this.points.length >= 3 && distance(point, first) < 0.01) this.finish();
    else if (!this.points.some((q) => distance(p.at, q) < 0.01 || distance(point, q) < 0.01)) {
      this.points = [...this.points, point];
    }
    this.host.redraw();
  }

  doubleTap(): boolean {
    this.finish();
    return true;
  }

  hover(p: Pointer | null): void {
    this.next = p ? this.snap(p) : null;
    this.host.redraw();
  }

  key(event: KeyboardEvent): boolean {
    if (this.points.length === 0) return false;
    if (event.key === "Enter") this.finish();
    else if (event.key === "Backspace") this.points = this.points.slice(0, -1);
    else return false;
    this.host.redraw();
    return true;
  }

  cancel(): boolean {
    const busy = this.points.length > 0 || this.start !== null;
    this.points = [];
    this.cancelDrag();
    return busy;
  }

  private finish(): void {
    if (this.points.length < this.least) return;
    const shape = this.fromPoints(this.points);
    if (shape.length >= 3 && isSimplePolygon(shape)) this.add(shape);
  }

  protected add(points: readonly Point[]): void {
    const { state } = this.host;
    const { floor, id } = addRoom(state.committedFloor, points);
    this.points = [];
    state.commitFloor(floor, { select: [{ kind: "room", id }] });
  }

  draw(screen: Screen): Drawing {
    const { points, start, next } = this;
    if (start && next) {
      const box = this.fromDrag(start.point, next.point);
      if (!box) return svg`${guides(screen, next.guides)}`;
      return svg`${outline(screen, box, "draft")}
        ${guides(screen, next.guides)}
        ${measure(screen, box[0]!, box[1]!, -16)}${measure(screen, box[1]!, box[2]!, -16)}`;
    }
    const last = points[points.length - 1];
    const shape = next ? [...points, next.point] : points;
    return svg`
      ${points.length > this.least - 2 && shape.length >= this.least ? outline(screen, this.fromPoints(shape), "draft") : nothing}
      ${last && next ? svg`${line(screen, last, next.point, "draft-line")}${measure(screen, last, next.point)}` : nothing}
      ${guides(screen, next?.guides ?? [])}
      ${points.map((p, i) => handle(screen, p, i === 0 && points.length > 2 && this.least > 2 ? "close" : "corner"))}
      ${next ? handle(screen, next.point, `aim ${next.kind}`, 5) : nothing}`;
  }
}

const PATH_WIDTH = 1.2;

/** Areas around the house. Like rooms, but without walls. */
export class GroundTool extends RoomTool {
  readonly kind: GroundKind;
  protected override readonly least: number;
  protected override readonly joinsWalls = false;

  constructor(host: ToolHost, kind: GroundKind) {
    super(host);
    this.kind = kind;
    // A path is a line that gets wide. Everything else is a shape with corners.
    this.least = kind === "path" ? 2 : 3;
  }

  override get hint(): string {
    const touch = touchOnly();
    if (this.kind === "path") {
      if (this.points.length > 0) return t(touch ? "hint.path_points_touch" : "hint.path_points");
      return t("hint.path");
    }
    if (this.points.length > 0) return t(touch ? "hint.room_points_touch" : "hint.room_points");
    return t("hint.ground");
  }

  protected override fromDrag(a: Point, b: Point): Point[] | null {
    if (this.kind !== "path") return super.fromDrag(a, b);
    return distance(a, b) >= MIN_ROOM ? stripAlong([a, b], PATH_WIDTH) : null;
  }

  protected override fromPoints(points: readonly Point[]): Point[] {
    return this.kind === "path" ? stripAlong(points, PATH_WIDTH) : super.fromPoints(points);
  }

  protected override add(points: readonly Point[]): void {
    const { state } = this.host;
    this.points = [];
    if (this.kind === "balcony" && isUpper(state.plan, state.floorId)) {
      const name = t("ground.balcony");
      const { floor, id } = addBalcony(state.committedFloor, points, RAILINGS[0], name);
      state.commitFloor(floor, { select: [{ kind: "ground", id }] });
      return;
    }
    const { floor, id } = addGround(state.committedFloor, points, {
      ...GROUND_KINDS[this.kind],
      name: this.kind === "terrace" || this.kind === "balcony" ? t(`ground.${this.kind}`) : "",
    });
    state.commitFloor(floor, { select: [{ kind: "ground", id }] });
  }
}

/** A hole in the floor. Like a room without walls. */
export class HoleTool extends RoomTool {
  protected override readonly joinsWalls = false;

  override get hint(): string {
    if (this.points.length > 0) {
      return t(touchOnly() ? "hint.room_points_touch" : "hint.room_points");
    }
    return t("hint.hole");
  }

  protected override add(points: readonly Point[]): void {
    const { state } = this.host;
    const { floor, id } = addHole(state.committedFloor, points);
    this.points = [];
    state.commitFloor(floor, { select: [{ kind: "hole", id }] });
  }
}

/** Free-standing walls: drag one, or tap from corner to corner. */
export class WallTool implements Tool {
  readonly cursor = "crosshair";
  protected readonly host: ToolHost;
  protected from: Point | null = null;
  private dragging = false;
  private next: SnapResult | null = null;

  constructor(host: ToolHost) {
    this.host = host;
  }

  get hint(): string {
    if (!this.from) return t("hint.wall");
    return t(touchOnly() ? "hint.wall_next_touch" : "hint.wall_next");
  }

  /** More places where one can start or end. */
  protected get corners(): readonly Point[] {
    return [];
  }

  private snap(p: Pointer): SnapResult {
    const { state } = this.host;
    const options = snapOptions(state, p, { anchor: this.from, thick: true, extra: this.corners });
    return snapPoint(state.committedFloor, p.at, options);
  }

  down(p: Pointer): boolean {
    if (!this.from) {
      this.from = this.snap(p).point;
      this.dragging = true;
    }
    return true;
  }

  drag(p: Pointer): void {
    this.next = this.snap(p);
    this.host.redraw();
  }

  drop(p: Pointer): void {
    this.add(this.snap(p).point);
    // One drag is one wall. Tapping goes on from corner to corner.
    if (this.dragging) this.from = null;
    this.dragging = false;
    this.host.redraw();
  }

  cancelDrag(): void {
    if (this.dragging) this.from = null;
    this.dragging = false;
    this.next = null;
    this.host.redraw();
  }

  tap(p: Pointer): void {
    const { point } = this.snap(p);
    if (this.from) this.add(point);
    this.from = point;
    this.host.redraw();
  }

  doubleTap(): boolean {
    this.cancel();
    return true;
  }

  hover(p: Pointer | null): void {
    this.next = p ? this.snap(p) : null;
    this.host.redraw();
  }

  key(event: KeyboardEvent): boolean {
    return event.key === "Enter" && this.cancel();
  }

  cancel(): boolean {
    const busy = this.from !== null;
    this.from = null;
    this.host.redraw();
    return busy;
  }

  protected add(to: Point): void {
    const { state } = this.host;
    if (this.from && distance(this.from, to) > 0.05) {
      state.commitFloor(addWall(state.committedFloor, this.from, to), { select: [] });
    }
  }

  draw(screen: Screen): Drawing {
    const { from, next } = this;
    return svg`
      ${from && next ? svg`${line(screen, from, next.point, "draft-wall")}${measure(screen, from, next.point)}` : nothing}
      ${guides(screen, next?.guides ?? [])}
      ${from ? handle(screen, from, "corner") : nothing}
      ${next ? handle(screen, next.point, `aim ${next.kind}`, 5) : nothing}`;
  }
}

/** A fence is drawn like a wall. Each side of it is a piece of its own. */
export class FenceTool extends WallTool {
  readonly type: string;

  constructor(host: ToolHost, type: string) {
    super(host);
    this.type = type;
  }

  override get hint(): string {
    if (!this.from) return t("hint.fence");
    return t(touchOnly() ? "hint.wall_next_touch" : "hint.wall_next");
  }

  protected override get corners(): readonly Point[] {
    return fenceEnds(this.host.state.committedFloor);
  }

  protected override add(to: Point): void {
    const { state } = this.host;
    if (!this.from) return;
    const { floor, ids } = addFence(state.committedFloor, this.type, [this.from, to]);
    if (ids.length > 0) state.commitFloor(floor, { select: [] });
  }
}

/** Doors, windows and holes. They open towards the side of the wall where the pointer is. */
export class OpeningTool implements Tool {
  readonly cursor = "crosshair";
  readonly type: OpeningType;
  private readonly host: ToolHost;
  private ghost: Opening | null = null;

  constructor(host: ToolHost, type: OpeningType) {
    this.host = host;
    this.type = type;
  }

  get hint(): string {
    return t("hint.opening");
  }

  private place(p: Pointer): { floor: ReturnType<typeof updateItem>; id: string } | null {
    const { state } = this.host;
    const floor = state.committedFloor;
    const near = nearestWall(floor, p.at, Math.max(0.35, p.tolerance * 1.5));
    if (!near) return null;
    const { grid } = snapOptions(state, p);
    const offset = grid > 0 ? Math.round(near.offset / grid) * grid : near.offset;
    const added = addOpening(floor, near.wallId, offset, this.type);
    const wall = floorGeometry(floor).walls.find((w) => w.wall.id === near.wallId);
    if (!added || !wall) return null;
    const side = dot(sub(p.at, near.point), wall.normal);
    return {
      id: added.id,
      floor: updateItem(
        added.floor,
        { kind: "opening", id: added.id },
        { swing: side >= 0 ? "in" : "out" },
      ),
    };
  }

  hover(p: Pointer | null): void {
    const placed = p && this.place(p);
    this.ghost = placed ? (placed.floor.openings.find((o) => o.id === placed.id) ?? null) : null;
    this.host.redraw();
  }

  tap(p: Pointer): void {
    const placed = this.place(p);
    if (!placed) return;
    this.ghost = null;
    this.host.state.commitFloor(placed.floor, { select: [{ kind: "opening", id: placed.id }] });
  }

  doubleTap(): boolean {
    return true;
  }

  /** What was just placed. Its settings are open, so people have to see what they change. */
  private drawPlaced(screen: Screen): Drawing {
    const { committedFloor, single } = this.host.state;
    if (single?.kind !== "opening") return nothing;
    const g = floorGeometry(committedFloor).openings.find((o) => o.opening.id === single.id);
    if (!g) return nothing;
    return svg`${outline(screen, g.outline, "selected")}
      ${g.opening.type === "door" ? nothing : opensTo(screen, g)}`;
  }

  draw(screen: Screen): Drawing {
    const { ghost } = this;
    if (!ghost) return this.drawPlaced(screen);
    const { committedFloor } = this.host.state;
    const g = floorGeometry({ ...committedFloor, openings: [ghost] }).openings[0];
    if (!g) return nothing;
    const { a, b } = g.wall.wall;
    const tip: Point = [g.center[0] + g.swing[0] * 0.45, g.center[1] + g.swing[1] * 0.45];
    const at = (offset: number): Point => [
      a[0] + g.wall.direction[0] * offset,
      a[1] + g.wall.direction[1] * offset,
    ];
    return svg`${this.drawPlaced(screen)}${outline(screen, g.outline, "draft")}
      ${this.type === "garage_door" ? line(screen, g.center, tip, "draft-line") : opensTo(screen, g)}
      ${measure(screen, a, at(g.from), 18)}${measure(screen, at(g.to), b, 18)}`;
  }
}
