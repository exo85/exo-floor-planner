import { nothing, svg } from "lit";
import { furnitureType } from "../../core/furniture.ts";
import { rectangle } from "../../core/geometry/polygon.ts";
import { fenceAt, insertGate } from "../../core/fences.ts";
import { normalizeDegrees, rotate, roundPoint } from "../../core/geometry/vec.ts";
import { addDevice, addFurniture } from "../../core/ops.ts";
import { snapFurnitureToWall, snapPoint } from "../../core/snap.ts";
import { NO_LINKS, USUAL_LOOK, type Furniture, type Point } from "../../core/types.ts";
import { paintOf } from "../../core/themes.ts";
import { renderPiece } from "../../view2d/layers.ts";
import { t } from "../../i18n/editor.ts";
import { guides, handle, line, measure, outline } from "./draw.ts";
import {
  snapOptions,
  type Drawing,
  type Pointer,
  type Screen,
  type Tool,
  type ToolHost,
} from "./tool.ts";

/** Places one kind of furniture. Follows the mouse until it is put down. */
export class FurnitureTool implements Tool {
  readonly cursor = "copy";
  readonly type: string;
  protected readonly host: ToolHost;
  private rotation = 0;
  private ghost: { point: Point; rotation: number } | null = null;
  private last: Pointer | null = null;

  constructor(
    host: ToolHost,
    type: string,
    /** For own 3D models: the model and its size. */
    readonly own: Partial<Furniture> = {},
  ) {
    this.host = host;
    this.type = type;
  }

  private get size(): Pick<Furniture, "w" | "d" | "h" | "z"> {
    const { w = 1, d = 1, h = 1, z = 0 } = { ...furnitureType(this.type), ...this.own };
    return { w, d, h, z };
  }

  get hint(): string {
    return t("hint.furniture");
  }

  protected place(p: Pointer): { point: Point; rotation: number } {
    const { state } = this.host;
    const size = furnitureType(this.type)!;
    const options = snapOptions(state, p);
    const near =
      options.grid > 0 && size.againstWall
        ? snapFurnitureToWall(state.committedFloor, p.at, size, Math.max(0.25, p.tolerance))
        : null;
    if (near) return near;
    const { grid } = options;
    const [x, y] = p.at;
    const point: Point =
      grid > 0 ? [Math.round(x / grid) * grid, Math.round(y / grid) * grid] : [x, y];
    return { point: roundPoint(point), rotation: this.rotation };
  }

  hover(p: Pointer | null): void {
    this.last = p;
    this.ghost = p ? this.place(p) : null;
    this.host.redraw();
  }

  tap(p: Pointer): void {
    const { state } = this.host;
    const { point, rotation } = this.place(p);
    const { floor, id } = addFurniture(state.committedFloor, this.type, point, rotation, this.own);
    this.ghost = null;
    state.commitFloor(floor, { select: [{ kind: "furniture", id }] });
    if (!p.more) this.host.done();
  }

  doubleTap(): boolean {
    return true;
  }

  key(event: KeyboardEvent): boolean {
    if (event.key.toLowerCase() !== "t") return false;
    this.rotation = normalizeDegrees(this.rotation + (event.shiftKey ? -90 : 90));
    if (this.last) this.hover(this.last);
    return true;
  }

  drawInPlan(dark: boolean): Drawing {
    const { ghost, type } = this;
    if (!ghost) return nothing;
    const { w, d, h, z } = this.size;
    const [x, y] = ghost.point;
    const piece: Furniture = {
      id: "ghost",
      type,
      x,
      y,
      w,
      d,
      h,
      z,
      rotation: ghost.rotation,
      color: null,
      wood_color: null,
      ...USUAL_LOOK,
      ...NO_LINKS,
      ...this.own,
    };
    return svg`<g class="ghost">${renderPiece(piece, paintOf("home", null, dark))}</g>`;
  }

  draw(screen: Screen): Drawing {
    const { ghost } = this;
    if (!ghost) return nothing;
    const { w, d } = this.size;
    return outline(screen, rectangle(ghost.point, w, d, ghost.rotation), "selected");
  }
}

/** Sets a gate into the fence under the pointer. Without a fence there, it stands alone. */
export class GateTool extends FurnitureTool {
  override get hint(): string {
    return t("hint.gate");
  }

  private at(p: Pointer): ReturnType<typeof fenceAt> {
    return fenceAt(this.host.state.committedFloor, p.at, Math.max(0.4, p.tolerance * 1.5));
  }

  protected override place(p: Pointer): { point: Point; rotation: number } {
    const found = this.at(p);
    if (!found) return super.place(p);
    const { fence, offset } = found;
    const w = Math.min(furnitureType(this.type)!.w, fence.w);
    const middle = Math.min(fence.w - w / 2, Math.max(w / 2, offset)) - fence.w / 2;
    const [x, y] = rotate([middle, 0], fence.rotation);
    return { point: roundPoint([fence.x + x, fence.y + y]), rotation: fence.rotation };
  }

  override tap(p: Pointer): void {
    const { state } = this.host;
    const found = this.at(p);
    const set = found && insertGate(state.committedFloor, found.fence.id, found.offset, this.type);
    if (!set) {
      super.tap(p);
      return;
    }
    this.hover(null);
    state.commitFloor(set.floor, { select: [{ kind: "furniture", id: set.id }] });
    if (!p.more) this.host.done();
  }
}

/** A free place in the room that a device belongs to. */
export interface Suggestion {
  readonly name: string;
  readonly at: Point;
  readonly floorId: string;
}

/** Places one device: in a room or outside, wherever one taps. */
export class DeviceTool implements Tool {
  readonly cursor = "copy";
  readonly entityId: string;
  private readonly host: ToolHost;
  private at: Point | null = null;

  /** The sensor that belongs to a camera. */
  private readonly motion: string | null;
  private readonly offered: Suggestion | null;

  constructor(
    host: ToolHost,
    entityId: string,
    motion: string | null = null,
    suggestion: Suggestion | null = null,
  ) {
    this.host = host;
    this.entityId = entityId;
    this.motion = motion;
    this.offered = suggestion;
  }

  /** Somebody can go to another floor in the meantime. There, it would be a wrong place. */
  private get suggestion(): Suggestion | null {
    const { offered } = this;
    return offered?.floorId === this.host.state.floorId ? offered : null;
  }

  get offer(): Tool["offer"] {
    const { suggestion } = this;
    if (!suggestion) return null;
    return {
      label: t("hint.device_offer", { name: suggestion.name }),
      run: () => this.put(suggestion.at),
    };
  }

  get hint(): string {
    return t("hint.device");
  }

  hover(p: Pointer | null): void {
    this.at = p ? p.at : null;
    this.host.redraw();
  }

  tap(p: Pointer): void {
    this.put(p.at);
  }

  private put(at: Point): void {
    const { state } = this.host;
    const { floor, id } = addDevice(state.committedFloor, this.entityId, at, this.motion);
    state.commitFloor(floor, { select: [{ kind: "device", id }] });
    this.host.done();
  }

  doubleTap(): boolean {
    return true;
  }

  draw(screen: Screen): Drawing {
    const at = this.at ?? this.suggestion?.at;
    return at ? handle(screen, at, "device-ghost", 16) : nothing;
  }
}

/** Two points of the picture with a known distance. The editor then asks for the distance. */
export class ScaleTool implements Tool {
  readonly cursor = "crosshair";
  private readonly host: ToolHost;
  private readonly found: (a: Point, b: Point) => void;
  private from: Point | null = null;
  private next: Point | null = null;

  constructor(host: ToolHost, found: (a: Point, b: Point) => void) {
    this.host = host;
    this.found = found;
  }

  get hint(): string {
    return t(this.from ? "hint.scale_second" : "hint.scale_first");
  }

  /** Straight lines are measured most often. */
  private straight(p: Pointer): Point {
    const { from } = this;
    if (!from) return p.at;
    const { state } = this.host;
    const free = p.alt === state.snapping;
    return free
      ? p.at
      : snapPoint({ ...state.committedFloor, walls: [], rooms: [] }, p.at, {
          tolerance: p.tolerance * 0.6,
          grid: 0,
          anchor: from,
        }).point;
  }

  down(p: Pointer): boolean {
    this.from ??= p.at;
    return true;
  }

  drag(p: Pointer): void {
    this.next = this.straight(p);
    this.host.redraw();
  }

  drop(p: Pointer): void {
    this.end(this.straight(p));
  }

  tap(p: Pointer): void {
    // The first tap has set `from` already.
    if (this.next && this.from) this.end(this.straight(p));
    else {
      this.from ??= p.at;
      this.next = this.from;
      this.host.redraw();
    }
  }

  private end(to: Point): void {
    const { from } = this;
    this.from = null;
    this.next = null;
    this.host.redraw();
    if (from && Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.01) this.found(from, to);
  }

  hover(p: Pointer | null): void {
    if (this.from && p) {
      this.next = this.straight(p);
      this.host.redraw();
    }
  }

  cancel(): boolean {
    const busy = this.from !== null;
    this.from = null;
    this.next = null;
    this.host.redraw();
    return busy;
  }

  draw(screen: Screen): Drawing {
    const { from, next } = this;
    if (!from) return nothing;
    return svg`
      ${next ? svg`${line(screen, from, next, "scale-line")}${handle(screen, next, "corner", 5)}` : nothing}
      ${handle(screen, from, "corner", 5)}
      ${next ? measure(screen, from, next) : nothing}
      ${guides(screen, [])}`;
  }
}

/** Moves the picture under the plan. */
export class PictureTool implements Tool {
  readonly cursor = "move";
  private readonly host: ToolHost;
  private start: Point | null = null;

  constructor(host: ToolHost) {
    this.host = host;
  }

  get hint(): string {
    return t("hint.picture");
  }

  down(p: Pointer): boolean {
    this.start = p.at;
    return true;
  }

  drag(p: Pointer): void {
    const { state } = this.host;
    if (!this.start) return;
    const floor = state.committedFloor;
    const { background } = floor;
    const [x, y] = roundPoint([
      background.x + p.at[0] - this.start[0],
      background.y + p.at[1] - this.start[1],
    ]);
    state.preview({ ...floor, background: { ...background, x, y } });
  }

  drop(p: Pointer): void {
    this.drag(p);
    this.start = null;
    this.host.state.commitFloor(this.host.state.floor);
  }

  cancelDrag(): void {
    this.start = null;
    this.host.state.preview(null);
  }

  tap(): void {
    this.host.done();
  }

  doubleTap(): boolean {
    return true;
  }
}
