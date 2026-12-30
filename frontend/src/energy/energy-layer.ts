import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import {
  mdiBattery,
  mdiHomeLightningBolt,
  mdiPowerPlug,
  mdiSwapVertical,
  mdiTransmissionTower,
  mdiWhiteBalanceSunny,
} from "@mdi/js";
import type { EnergyMap, EnergyTag } from "../core/energy-map.ts";
import { energyText, powerText, type EnergyNow } from "../core/energy.ts";
import type { Box } from "../core/labels.ts";
import type { Point } from "../core/types.ts";
import type { Size } from "../core/view.ts";
import { t } from "../i18n/energy.ts";
import { iconPath } from "../ui/icons.ts";
import { energyColors, energyPalette } from "./colors.ts";
import { FlowPainter, type ScreenOf } from "./flow-painter.ts";
import { boxAt, spread, type Label } from "./spread.ts";
import { Stream } from "./stream.ts";

export const TAG_ICON: Readonly<Record<EnergyTag["kind"], string>> = {
  solar: mdiWhiteBalanceSunny,
  battery: mdiBattery,
  grid: mdiTransmissionTower,
  home: mdiHomeLightningBolt,
  riser: mdiSwapVertical,
  device: mdiPowerPlug,
};

/** 30 pictures in a second look smooth, and leave time for everything else. */
const PICTURE_MS = 32;
/** A tap this close still counts. */
const REACH = 8;
/** On a small plan, in pixels for each metre, there is only space for the numbers. */
const COMPACT = 31;
/** Pixels. */
const MOVES_AGAIN = 12;
/** In 3D, cards float so far above their device, in metres. */
const LIFT = 1.15;
/** The ring around the foot of a card, in metres, and its corners. */
const RING = 0.32;
const RING_CORNERS = 20;
/** A new ring runs out in this time, in seconds. */
const PULSE = 2.6;

/** What holds a card: a ring on the device, and a line up to the card. */
interface Stand {
  readonly foot: Point;
  readonly ring: readonly Point[];
  readonly card: Point;
}

/**
 * The energy on top of a plan: cables, what runs in them, and numbers. It moves by itself,
 * so neither the plan nor the 3D scene has to be drawn again.
 *
 * @fires energy-tag with the `EnergyTag` that was tapped
 */
export class ExoEnergyLayer extends LitElement {
  @property({ attribute: false }) map: EnergyMap | null = null;
  @property({ attribute: false }) now: EnergyNow | null = null;
  @property({ attribute: false }) nameOf: (tag: EnergyTag) => string = (tag) => tag.id;
  @property({ attribute: false }) language?: string;
  @property({ type: Boolean, reflect: true }) dark = false;

  /** What each device has used today, in kilowatt hours. */
  @property({ attribute: false }) today: ReadonlyMap<string, number> = new Map();
  /** Somebody wants cards above the devices in 3D. */
  @property({ attribute: false }) withCards = true;
  /** There are cards right now. */
  @property({ type: Boolean, reflect: true }) raised = false;
  /** Called when there are cards. */
  onRaised: () => void = () => undefined;

  /** Called when numbers have new places, so that names of rooms can make space. */
  onLayout: () => void = () => undefined;

  /** What lies above the plan, for example buttons. No number should be below them. */
  covered: () => readonly Box[] = () => [];
  private devices: () => readonly Box[] = () => [];

  /** For the tests: how many pictures were drawn. */
  pictures = 0;

  private readonly painter = new FlowPainter();
  private readonly stream = new Stream();
  private size: Size = { width: 0, height: 0 };
  private screenOf: ScreenOf = () => null;
  private pixelsPerMetre = 44;
  private request = 0;
  private last = 0;
  private onScreen = true;
  private readonly sizes = new Map<string, readonly [number, number]>();
  private moves: ReadonlyMap<string, Point> = new Map();
  private look: readonly number[] = [];
  private compact = false;
  private isDeep = false;
  private stands: readonly Stand[] = [];
  private time = 0;
  private settle: ReturnType<typeof setTimeout> | undefined;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly visibility = new IntersectionObserver(([entry]) => {
    this.onScreen = entry!.isIntersecting;
    this.run();
  });

  override connectedCallback(): void {
    super.connectedCallback();
    this.visibility.observe(this);
    this.calm.addEventListener("change", this.run);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.visibility.disconnect();
    this.calm.removeEventListener("change", this.run);
    cancelAnimationFrame(this.request);
    clearTimeout(this.settle);
    this.request = 0;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("withCards")) this.raise();
    if (changed.has("map")) this.stream.set(this.map?.flows ?? []);
  }

  private raise(): void {
    this.raised = this.withCards && this.isDeep && !this.compact;
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("raised") && this.raised) this.onRaised();
    this.measure();
    this.arrange();
    this.run();
  }

  /** The plan has moved, or is another one. */
  place(
    size: Size,
    screenOf: ScreenOf,
    pixelsPerMetre: number,
    devices: () => readonly Box[],
    isDeep: boolean,
  ): void {
    this.isDeep = isDeep;
    this.size = size;
    this.devices = devices;
    this.screenOf = screenOf;
    this.pixelsPerMetre = pixelsPerMetre;
    this.arrange();
    // While it moves, numbers keep their places next to each other. Then they look again.
    clearTimeout(this.settle);
    this.settle = setTimeout(() => {
      this.look = [];
      this.arrange();
    }, 200);
  }

  /** Returns whether there was a number at this point of the screen. */
  tap(point: Point): boolean {
    const box = this.getBoundingClientRect();
    const [x, y] = [point[0] + box.left, point[1] + box.top];
    let best: string | undefined;
    let gap = REACH;
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-tag]")) {
      if (element.hidden) continue;
      const r = element.getBoundingClientRect();
      const d = Math.hypot(
        Math.max(r.left - x, 0, x - r.right),
        Math.max(r.top - y, 0, y - r.bottom),
      );
      if (d <= gap) [best, gap] = [element.dataset["tag"], d];
    }
    const tag = this.map?.tags.find((e) => e.id === best);
    if (tag) this.dispatchEvent(new CustomEvent<EnergyTag>("energy-tag", { detail: tag }));
    return tag !== undefined;
  }

  boxes(): Box[] {
    const { map, screenOf } = this;
    return (map?.tags ?? []).flatMap((tag): Box[] => {
      const at = screenOf(tag.at, this.heightOf(tag));
      const label = at && this.labelOf(tag, at);
      const [dx, dy] = this.moves.get(tag.id) ?? [0, 0];
      return label ? [boxAt([label.at[0] + dx, label.at[1] + dy], label)] : [];
    });
  }

  private heightOf({ kind, z }: EnergyTag): number {
    return this.raised && kind === "device" ? z + LIFT : z;
  }

  /** Where the middle of a number wants to be. Null before it was drawn. */
  private labelOf(tag: EnergyTag, at: Point): Label | null {
    const [w, h] = this.sizes.get(tag.id) ?? [0, 0];
    return w > 0 ? { id: tag.id, at, w, h } : null;
  }

  private arrange(): void {
    const { map, size, screenOf } = this;
    if (!map || size.width === 0) return;
    this.painter.place(map, screenOf, this.pixelsPerMetre);
    const compact = this.pixelsPerMetre < COMPACT;
    if (compact !== this.compact) {
      this.compact = compact;
      this.toggleAttribute("compact", compact);
      this.measure();
    }
    this.raise();
    const labels = map.tags.flatMap((tag): Label[] => {
      const at = screenOf(tag.at, this.heightOf(tag));
      const label = at && this.labelOf(tag, at);
      return label ? [label] : [];
    });
    const isNew = this.moveApart(labels);
    const places = new Map(labels.map((l) => [l.id, l.at]));
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-tag]")) {
      const id = element.dataset["tag"]!;
      const at = places.get(id);
      element.hidden = !at;
      if (!at) continue;
      const [dx, dy] = this.moves.get(id) ?? [0, 0];
      const [x, y] = [at[0] + dx, at[1] + dy];
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
    this.stands = this.raised ? this.findStands(places) : [];
    this.draw();
    if (isNew) this.onLayout();
  }

  private findStands(places: ReadonlyMap<string, Point>): Stand[] {
    const { screenOf } = this;
    return this.map!.tags.flatMap((tag): Stand[] => {
      const at = places.get(tag.id);
      const foot = tag.kind === "device" ? screenOf(tag.at, tag.z) : null;
      if (!at || !foot) return [];
      const ring = Array.from({ length: RING_CORNERS }, (_, i) => {
        const angle = (i / RING_CORNERS) * 2 * Math.PI;
        const [x, y] = [Math.cos(angle) * RING, Math.sin(angle) * RING];
        return screenOf([tag.at[0] + x, tag.at[1] + y], tag.z);
      });
      if (ring.includes(null)) return [];
      const [dx, dy] = this.moves.get(tag.id) ?? [0, 0];
      return [{ foot, ring: ring as Point[], card: [at[0] + dx, at[1] + dy] }];
    });
  }

  /** Reading sizes is slow, so this is not done while the plan moves. */
  private measure(): void {
    this.sizes.clear();
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-tag]")) {
      element.hidden = false;
      this.sizes.set(element.dataset["tag"]!, [element.offsetWidth, element.offsetHeight]);
    }
    this.look = [];
  }

  /** Again only when they are at other places next to each other, so they do not jump. */
  private moveApart(labels: readonly Label[]): boolean {
    const [first] = labels;
    const look = first
      ? labels.flatMap(({ at }) => [at[0] - first.at[0], at[1] - first.at[1]])
      : [];
    const same =
      look.length === this.look.length &&
      look.every((v, i) => Math.abs(v - this.look[i]!) < MOVES_AGAIN);
    if (same) return false;
    this.look = look;
    const order = { home: 0, riser: 0, solar: 1, battery: 1, grid: 1, device: 2 };
    const tags = new Map(this.map!.tags.map((tag) => [tag.id, tag]));
    const rank = ({ id }: Label): number => {
      const tag = tags.get(id)!;
      return order[tag.kind] * 1e9 - Math.min(1e8, Math.abs(tag.watts ?? 0));
    };
    this.moves = spread(
      [...labels].sort((a, b) => rank(a) - rank(b)),
      [...this.covered(), ...this.devices()],
    );
    return true;
  }

  private readonly run = (): void => {
    const moves = !this.calm.matches && this.onScreen && this.isConnected && !this.stream.isEmpty;
    if (moves && !this.request) {
      this.last = performance.now();
      this.request = requestAnimationFrame(this.next);
    } else if (!moves) {
      cancelAnimationFrame(this.request);
      this.request = 0;
      this.draw();
    }
  };

  private readonly next = (time: number): void => {
    this.request = requestAnimationFrame(this.next);
    const passed = time - this.last;
    if (passed < PICTURE_MS) return;
    this.last = time;
    // After a pause, it goes on where it was.
    this.stream.step(Math.min(0.1, passed / 1000));
    this.time += Math.min(0.1, passed / 1000);
    this.draw();
  };

  private draw(): void {
    const canvas = this.renderRoot.querySelector("canvas");
    const { width, height } = this.size;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || width === 0) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    this.pictures++;
    if (this.stream.isEmpty) return;
    this.painter.draw(ctx, this.stream, energyPalette(this.dark), this.calm.matches);
    this.drawStands(ctx);
  }

  private drawStands(ctx: CanvasRenderingContext2D): void {
    const out = this.calm.matches ? 0 : (this.time % PULSE) / PULSE;
    const path = ({ foot, ring }: Stand, size: number): void => {
      ctx.beginPath();
      for (const [x, y] of ring) {
        ctx.lineTo(foot[0] + (x - foot[0]) * size, foot[1] + (y - foot[1]) * size);
      }
      ctx.closePath();
    };
    for (const stand of this.stands) {
      const { foot, card } = stand;
      // Dark below light, so that one sees it on every floor.
      for (const [color, width] of [
        ["rgba(8, 28, 48, 0.55)", 4],
        ["#5fd0ff", 1.6],
      ] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        path(stand, 1);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(...foot);
        ctx.lineTo(...card);
        ctx.stroke();
      }
      if (out === 0) continue;
      ctx.globalAlpha = 1 - out;
      path(stand, 1 + out * 1.2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  override render(): TemplateResult {
    return html`<canvas aria-hidden="true"></canvas> ${repeat(
        this.map?.tags ?? [],
        (tag) => tag.id,
        (tag) => this.renderTag(tag),
      )}`;
  }

  private renderTag(tag: EnergyTag): TemplateResult {
    const { kind, watts, ids } = tag;
    const name = this.nameOf(tag);
    const value = watts === null ? t("no_answer") : powerText(watts, this.language);
    const words = this.wordsOf(tag);
    if (kind === "device" && this.raised) return this.renderCard(tag, name, value);
    return html`<button
      type="button"
      class=${`tag ${kind}`}
      data-tag=${tag.id}
      title=${name}
      aria-label=${[name, value, words].filter(Boolean).join(", ")}
      @click=${(event: MouseEvent) => this.choose(event, tag)}
    >
      ${kind === "device" ? nothing : iconPath(TAG_ICON[kind])}
      <span
        ><b>${watts === null ? "–" : value}</b>${
          kind === "device" || words
            ? html`<small>${words || (ids.length > 1 ? `${name}` : name)}</small>`
            : nothing
        }</span
      >
    </button>`;
  }

  /** A card in 3D: what it is, what it needs, its part of everything, and today. */
  private renderCard(tag: EnergyTag, name: string, value: string): TemplateResult {
    const { watts, ids } = tag;
    const used = this.now?.used ?? null;
    const part = used && watts ? Math.min(1, watts / used) : 0;
    const counted = ids.flatMap((id) => this.today.get(id) ?? []);
    const today =
      counted.length === ids.length
        ? t("today", {
            energy: energyText(
              counted.reduce((a, b) => a + b, 0),
              this.language,
            ),
          })
        : "";
    return html`<button
      type="button"
      class="tag device card"
      data-tag=${tag.id}
      title=${name}
      aria-label=${[name, value, today].filter(Boolean).join(", ")}
      @click=${(event: MouseEvent) => this.choose(event, tag)}
    >
      <span
        ><small>${name}</small><b>${value}</b
        ><i class="part"><i style=${`width:${(part * 100).toFixed(0)}%`}></i></i
        >${today ? html`<small>${today}</small>` : nothing}</span
      >
    </button>`;
  }

  /** Taps come from the plan. This is the keyboard, or a screen reader. */
  private choose(event: MouseEvent, tag: EnergyTag): void {
    if (event.detail !== 0) return;
    event.stopPropagation();
    this.dispatchEvent(new CustomEvent<EnergyTag>("energy-tag", { detail: tag }));
  }

  /** "78 % full", "takes back" */
  private wordsOf({ kind, ids, watts }: EnergyTag): string {
    if (kind === "battery") {
      const levels = (this.now?.sources ?? []).flatMap((s) =>
        ids.includes(s.source.id) && s.level !== null ? [s.level] : [],
      );
      if (levels.length > 0) {
        const level = levels.reduce((a, b) => a + b, 0) / levels.length;
        return `${Math.round(level)} %`;
      }
    }
    if (kind === "grid" && watts !== null && watts < 0) return t("way.grid.out");
    return "";
  }

  // The colours of a theme come from the plan around it.
  static override styles = [
    energyColors,
    css`
      :host {
        position: absolute;
        inset: 0;
        z-index: 1;
        pointer-events: none;
      }
      canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      .tag {
        position: absolute;
        top: 0;
        left: 0;
        display: flex;
        align-items: center;
        gap: 5px;
        max-width: 132px;
        padding: 3px 9px;
        border: 2px solid var(--ph-line);
        border-radius: 16px;
        background: var(--ph-surface);
        box-shadow: 0 1px 5px rgba(0, 0, 0, 0.28);
        color: var(--ph-text);
        font: inherit;
        font-size: 13px;
        line-height: 1.15;
        text-align: start;
        white-space: nowrap;
        cursor: pointer;
        pointer-events: auto;
      }
      .tag[hidden] {
        display: none;
      }
      .tag svg {
        flex: none;
        width: 20px;
        height: 20px;
        fill: currentColor;
      }
      .tag span {
        display: block;
        min-width: 0;
      }
      .tag b {
        display: block;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .tag small {
        display: block;
        overflow: hidden;
        color: var(--ph-text-2);
        font-size: 10.5px;
        text-overflow: ellipsis;
      }
      .tag.solar {
        border-color: var(--energy-solar);
      }
      .tag.solar svg {
        fill: var(--energy-solar);
      }
      .tag.battery {
        border-color: var(--energy-battery);
      }
      .tag.battery svg {
        fill: var(--energy-battery);
      }
      .tag.grid {
        border-color: var(--energy-grid);
      }
      .tag.grid svg {
        fill: var(--energy-grid);
      }
      .tag.home,
      .tag.riser {
        z-index: 1;
        border-color: var(--ph-text);
        font-size: 15px;
      }
      .tag.device {
        padding: 2px 8px;
        border-width: 1px;
        border-radius: 11px;
        font-size: 12px;
      }
      .tag.card {
        padding: 5px 10px 6px;
        border-color: #5fd0ff;
        border-radius: 8px;
        background: linear-gradient(160deg, rgba(14, 44, 72, 0.9), rgba(8, 24, 44, 0.86));
        box-shadow:
          0 0 12px rgba(95, 208, 255, 0.45),
          inset 0 0 10px rgba(95, 208, 255, 0.18);
        color: #f1faff;
      }
      .tag.card small {
        color: #b9dcf0;
      }
      .tag.card b {
        font-size: 15px;
      }
      .tag.card .part {
        display: block;
        height: 3px;
        margin: 3px 0;
        border-radius: 2px;
        background: rgba(95, 208, 255, 0.22);
      }
      .tag.card .part i {
        display: block;
        height: 100%;
        border-radius: 2px;
        background: #5fd0ff;
      }
      :host([compact]) .tag {
        gap: 3px;
        padding: 1px 7px;
        border-width: 1.5px;
        font-size: 11.5px;
      }
      :host([compact]) .tag small {
        display: none;
      }
      :host([compact]) .tag svg {
        width: 15px;
        height: 15px;
      }
      :host([compact]) .tag.device {
        padding: 0 5px;
        font-size: 10.5px;
      }
      .tag:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
    `,
  ];
}
