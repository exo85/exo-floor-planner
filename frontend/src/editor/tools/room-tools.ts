import { nothing, svg } from "lit";
import { pointInPolygon } from "../../core/geometry/polygon.ts";
import { updateItem } from "../../core/ops.ts";
import type { Room } from "../../core/types.ts";
import { t } from "../../i18n/editor.ts";
import { outline } from "./draw.ts";
import type { Drawing, Pointer, Screen, Tool, ToolHost } from "./tool.ts";

/** What rooms can have in common. */
export type Look = Pick<
  Room,
  "floor_material" | "floor_color" | "floor_turn" | "wall_material" | "wall_color" | "wall_turn"
>;

/** Tapping on rooms, whatever stands in them. */
abstract class RoomPicker implements Tool {
  readonly cursor = "pointer";
  protected readonly host: ToolHost;
  private under: string | null = null;

  constructor(host: ToolHost) {
    this.host = host;
  }

  abstract get hint(): string;
  protected abstract pick(room: Room): void;
  /** Rooms that are done. */
  protected abstract isPicked(room: Room): boolean;

  private roomAt({ at, name }: Pointer): Room | undefined {
    const { rooms } = this.host.state.committedFloor;
    // The name of a room can be next to it.
    const named = name && rooms.find((r) => r.id === name.ref.id);
    return named || rooms.find((r) => pointInPolygon(at, r.points));
  }

  tap(p: Pointer): void {
    const room = this.roomAt(p);
    if (room) this.pick(room);
  }

  hover(p: Pointer | null): void {
    const id = (p && this.roomAt(p)?.id) ?? null;
    if (id === this.under) return;
    this.under = id;
    this.host.redraw();
  }

  /** Two rooms one after the other. The view does not jump. */
  doubleTap(p: Pointer): boolean {
    this.tap(p);
    return true;
  }

  draw(screen: Screen): Drawing {
    return svg`${this.host.state.floor.rooms.map((r) =>
      this.isPicked(r)
        ? outline(screen, r.points, "selected")
        : r.id === this.under
          ? outline(screen, r.points, "box")
          : nothing,
    )}`;
  }
}

/** Gives rooms the floor and the walls of another one. Every tap can be undone on its own. */
export class LookTool extends RoomPicker {
  readonly look: Look;
  /** Of the room that it comes from. */
  readonly name: string;
  floor = true;
  walls = true;

  constructor(host: ToolHost, room: Room) {
    super(host);
    const { floor_material, floor_color, floor_turn, wall_material, wall_color, wall_turn } = room;
    this.look = { floor_material, floor_color, floor_turn, wall_material, wall_color, wall_turn };
    this.name = room.name || t("look.this_room");
  }

  get hint(): string {
    return t("hint.copy_look", { name: this.name });
  }

  private get patch(): Partial<Look> {
    const { floor_material, floor_color, floor_turn, wall_material, wall_color, wall_turn } =
      this.look;
    return {
      ...(this.floor ? { floor_material, floor_color, floor_turn } : {}),
      ...(this.walls ? { wall_material, wall_color, wall_turn } : {}),
    };
  }

  protected pick(room: Room): void {
    const { state } = this.host;
    if (this.isPicked(room)) return;
    state.commitFloor(updateItem(state.committedFloor, { kind: "room", id: room.id }, this.patch));
  }

  protected isPicked(room: Room): boolean {
    const wanted = Object.entries(this.patch);
    return wanted.length > 0 && wanted.every(([key, value]) => room[key as keyof Look] === value);
  }
}

/** Adds rooms to the selection, or takes them out. Like holding Shift, but also for fingers. */
export class SelectRoomsTool extends RoomPicker {
  get hint(): string {
    return t("hint.select_rooms");
  }

  protected pick(room: Room): void {
    this.host.state.toggle({ kind: "room", id: room.id });
  }

  protected isPicked(room: Room): boolean {
    return this.host.state.isSelected({ kind: "room", id: room.id });
  }
}
