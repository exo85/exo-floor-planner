import { nothing, svg } from "lit";
import { hitTest } from "../../core/hit-test.ts";
import { sameRef, type ItemRef } from "../../core/ops.ts";
import type { Floor, Point, WiringKind } from "../../core/types.ts";
import {
  addWiring,
  circuitOf,
  isData,
  placeWiring,
  setCircuit,
  toggleControl,
} from "../../core/wiring.ts";
import { t } from "../../i18n/editor.ts";
import { wiringMark } from "../../wiring/marks.ts";
import { SelectTool } from "./select-tool.ts";
import {
  snapOptions,
  type Drawing,
  type Pointer,
  type Screen,
  type Tool,
  type ToolHost,
} from "./tool.ts";

/**
 * Puts sockets, switches and lamps on the plan, one with every tap, and changes those that
 * are there. Without a kind, it only does the second.
 */
export class WiringTool extends SelectTool {
  protected override readonly wiring = true;
  kind: WiringKind | null;
  /** The breaker of the next ones. */
  private readonly circuit: () => string | null;
  private ghost: Point | null = null;

  constructor(host: ToolHost, kind: WiringKind | null, circuit: () => string | null) {
    super(host);
    this.kind = kind;
    this.circuit = circuit;
  }

  get cursor(): string {
    return this.kind ? "copy" : "default";
  }

  override get hint(): string {
    if (this.kind) return t("hint.wiring");
    return this.host.state.selection.length > 0 ? super.hint : t("hint.wiring_none");
  }

  private place(p: Pointer): Point {
    const { state } = this.host;
    const reach = snapOptions(state, p).tolerance > 0 ? Math.max(0.5, p.tolerance * 1.5) : 0;
    return placeWiring(state.committedFloor, this.kind!, p.at, reach);
  }

  override tap(p: Pointer): void {
    const { kind } = this;
    const { state } = this.host;
    if (!kind || p.more || this.hit(p)) {
      super.tap(p);
      return;
    }
    const { plan, id } = addWiring(state.plan, state.floorId, kind, this.place(p), this.circuit());
    this.ghost = null;
    state.commit(plan, { select: [{ kind: "wiring", id }] });
  }

  /** Two sockets one after the other. The view does not jump. */
  override doubleTap(p: Pointer): boolean {
    this.tap(p);
    return true;
  }

  hover(p: Pointer | null): void {
    const ghost = p && this.kind && !this.hit(p) ? this.place(p) : null;
    if (!ghost && !this.ghost) return;
    this.ghost = ghost;
    this.host.redraw();
  }

  override cancel(): boolean {
    if (super.cancel()) return true;
    if (!this.kind) return false;
    this.kind = null;
    this.ghost = null;
    this.host.redraw();
    return true;
  }

  override draw(screen: Screen): Drawing {
    const { ghost, kind } = this;
    return svg`${super.draw(screen)}${
      ghost && kind && this.rests
        ? wiringMark({ id: "", ref: "", kind, count: 1 }, screen.to(ghost), {
            color: null,
            look: "dim",
          })
        : nothing
    }`;
  }
}

/** What the next taps belong to. */
export type LinkTarget = { readonly circuit: string } | { readonly switch: string };

/** Every tap adds something to a breaker or a switch, or takes it away again. */
export class WiringLinkTool implements Tool {
  readonly cursor = "pointer";
  readonly target: LinkTarget;
  private readonly host: ToolHost;
  private zoom = 50;

  constructor(host: ToolHost, target: LinkTarget) {
    this.host = host;
    this.target = target;
  }

  get hint(): string {
    return t("circuit" in this.target ? "hint.wiring_feed" : "hint.wiring_control");
  }

  tap(p: Pointer): void {
    const { state } = this.host;
    const floor = state.committedFloor;
    const found = hitTest(floor, p.at, p.tolerance, { deviceRadius: 18 / this.zoom, wiring: true });
    const ref = found && this.refOf(floor, found);
    if (!ref) return;
    const { target } = this;
    if ("circuit" in target) {
      const isIn = circuitOf(state.plan, ref) === target.circuit;
      state.commit(setCircuit(state.plan, ref, isIn ? null : target.circuit));
    } else state.commit(toggleControl(state.plan, target.switch, ref));
  }

  /** What can not belong to it does nothing. */
  private refOf(floor: Floor, found: ItemRef): string | null {
    const { target } = this;
    if (found.kind === "device") {
      return floor.devices.find((d) => d.id === found.id)?.entity_id ?? null;
    }
    const point = floor.wiring.find((w) => sameRef({ kind: "wiring", id: w.id }, found));
    if (!point || isData(point.kind)) return null;
    return "switch" in target && target.switch === point.id ? null : point.id;
  }

  doubleTap(p: Pointer): boolean {
    this.tap(p);
    return true;
  }

  draw(screen: Screen): Drawing {
    this.zoom = screen.zoom;
    return nothing;
  }
}
