import { nothing, svg } from "lit";
import { moveFloor, snapToFloor } from "../../core/import/place.ts";
import type { Bounds } from "../../core/geometry/polygon.ts";
import { pointInPolygon } from "../../core/geometry/polygon.ts";
import { distance, sub } from "../../core/geometry/vec.ts";
import { divideRoom, dividingCorners, dividingLine } from "../../core/divide.ts";
import { snapPoint } from "../../core/snap.ts";
import type { Floor, Point, Room } from "../../core/types.ts";
import { t } from "../../i18n/editor.ts";
import { handle, line, measure, outline } from "./draw.ts";
import {
  snapOptions,
  type Drawing,
  type Pointer,
  type Screen,
  type Tool,
  type ToolHost,
} from "./tool.ts";

const boxOutline = (b: Bounds): Point[] => [
  [b.minX, b.minY],
  [b.maxX, b.minY],
  [b.maxX, b.maxY],
  [b.minX, b.maxY],
];

export interface SheetPart {
  /** In metres on the sheet. */
  readonly bounds: Bounds;
  readonly chosen: boolean;
}

/** Tap a drawing on the sheet to take it or to leave it out. */
export class PartsTool implements Tool {
  private readonly parts: () => readonly SheetPart[];
  private readonly toggle: (index: number) => void;

  constructor(parts: () => readonly SheetPart[], toggle: (index: number) => void) {
    this.parts = parts;
    this.toggle = toggle;
  }

  get hint(): string {
    return t(this.parts().length > 1 ? "hint.parts" : "hint.sheet");
  }

  tap(p: Pointer): void {
    const parts = this.parts();
    if (parts.length < 2) return;
    const i = parts.findIndex(({ bounds }) => pointInPolygon(p.at, boxOutline(bounds)));
    if (i >= 0) this.toggle(i);
  }

  draw(screen: Screen): Drawing {
    return svg`${this.parts().map(({ bounds, chosen }) =>
      outline(screen, boxOutline(bounds), chosen ? "part chosen" : "part"),
    )}`;
  }
}

/** Drag a rectangle around the part to import. */
export class CropTool implements Tool {
  readonly cursor = "crosshair";
  private readonly host: ToolHost;
  private readonly done: (area: Bounds) => void;
  private from: Point | null = null;
  private to: Point | null = null;

  constructor(host: ToolHost, done: (area: Bounds) => void) {
    this.host = host;
    this.done = done;
  }

  get hint(): string {
    return t("hint.crop");
  }

  private get area(): Bounds | null {
    const { from: a, to: b } = this;
    return (
      a &&
      b && {
        minX: Math.min(a[0], b[0]),
        minY: Math.min(a[1], b[1]),
        maxX: Math.max(a[0], b[0]),
        maxY: Math.max(a[1], b[1]),
      }
    );
  }

  down(p: Pointer): boolean {
    this.from = p.at;
    this.to = p.at;
    return true;
  }

  drag(p: Pointer): void {
    this.to = p.at;
    this.host.redraw();
  }

  drop(p: Pointer): void {
    this.to = p.at;
    const { area } = this;
    this.cancelDrag();
    if (area && area.maxX - area.minX > 0.5 && area.maxY - area.minY > 0.5) this.done(area);
  }

  cancelDrag(): void {
    this.from = null;
    this.to = null;
    this.host.redraw();
  }

  doubleTap(): boolean {
    return true;
  }

  draw(screen: Screen): Drawing {
    const { area } = this;
    return area ? outline(screen, boxOutline(area), "box") : nothing;
  }
}

/**
 * Two taps divide a room without a wall, for example a kitchen that is open to the hall. They
 * do not have to be exact: see `dividingLine`.
 */
export class DivideTool implements Tool {
  readonly cursor = "crosshair";
  private readonly host: ToolHost;
  private readonly roomId: string;
  private readonly divided: (floor: Floor, newId: string) => void;
  private from: Point | null = null;
  private next: Point | null = null;
  private failed = false;

  constructor(host: ToolHost, roomId: string, divided: (floor: Floor, newId: string) => void) {
    this.host = host;
    this.roomId = roomId;
    this.divided = divided;
  }

  get hint(): string {
    if (this.failed) return t("hint.divide_failed");
    return t(this.from ? "hint.divide_second" : "hint.divide_first");
  }

  private get room(): Room | undefined {
    return this.host.state.committedFloor.rooms.find((r) => r.id === this.roomId);
  }

  private snap(p: Pointer): Point {
    const { state } = this.host;
    const { committedFloor: floor } = state;
    const options = snapOptions(state, p, { anchor: this.from, thick: true });
    if (options.tolerance > 0 && this.room) {
      // Most lines begin at the end of a wall, so it catches from further away.
      const reach = Math.max(options.tolerance * 2, 0.2);
      const [corner] = dividingCorners(floor, this.room)
        .filter((q) => distance(p.at, q) <= reach)
        .sort((q, r) => distance(p.at, q) - distance(p.at, r));
      if (corner) return corner;
    }
    return snapPoint(floor, p.at, options).point;
  }

  hover(p: Pointer | null): void {
    this.next = p && this.snap(p);
    this.host.redraw();
  }

  tap(p: Pointer): void {
    const point = this.snap(p);
    if (!this.from) {
      this.from = point;
      this.failed = false;
      this.host.redraw();
      return;
    }
    const result = divideRoom(this.host.state.committedFloor, this.roomId, this.from, point);
    this.from = null;
    this.failed = !result;
    if (result) this.divided(result.floor, result.id);
    else this.host.redraw();
  }

  doubleTap(): boolean {
    return true;
  }

  cancel(): boolean {
    const busy = this.from !== null;
    this.from = null;
    this.host.redraw();
    return busy;
  }

  /** The line as it will be, up to the walls. Dashed as long as it does not divide the room. */
  private drawLine(screen: Screen, from: Point, next: Point): Drawing {
    const path = this.room && dividingLine(this.host.state.committedFloor, this.room, from, next);
    if (!path) return line(screen, from, next, "guide");
    return svg`${path.slice(1).map((p, i) => {
      const before = path[i]!;
      return svg`${line(screen, before, p, "scale-line")}${measure(screen, before, p)}`;
    })}`;
  }

  draw(screen: Screen): Drawing {
    const { from, next } = this;
    return svg`
      ${from && next ? this.drawLine(screen, from, next) : nothing}
      ${from ? handle(screen, from, "corner", 5) : nothing}
      ${next ? handle(screen, next, "aim corner", 6) : nothing}`;
  }
}

/** Drags the whole floor with its picture. Snaps to the walls of the floor below. */
export class MoveFloorTool implements Tool {
  readonly cursor = "move";
  private readonly host: ToolHost;
  private start: Point | null = null;

  constructor(host: ToolHost) {
    this.host = host;
  }

  get hint(): string {
    return t("hint.move_floor");
  }

  down(p: Pointer): boolean {
    this.start = p.at;
    return true;
  }

  drag(p: Pointer): void {
    if (!this.start) return;
    const { state } = this.host;
    const { committedFloor, floorBelow } = state;
    const raw = sub(p.at, this.start);
    const { tolerance } = snapOptions(state, p);
    const by = floorBelow ? snapToFloor(committedFloor, floorBelow, raw, tolerance) : raw;
    state.preview(moveFloor(committedFloor, by));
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
