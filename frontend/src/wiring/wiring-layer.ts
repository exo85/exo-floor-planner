import { LitElement, css, svg, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { mdiFuse, mdiLan, mdiSwapVertical } from "@mdi/js";
import type { Box } from "../core/labels.ts";
import type { Point } from "../core/types.ts";
import type { Size } from "../core/view.ts";
import type { WiringCable, WiringItem, WiringMap } from "../core/wiring.ts";
import { planColors } from "../ui/theme.ts";
import { MARK, markStyles, wiringMark } from "./marks.ts";

type ScreenOf = (p: Point, z: number) => Point | null;
export type WiringTab = "power" | "switches" | "data";

/** Between cables in the same wall, in pixels. */
const LANE = 4;
/** On a small plan, in pixels for each metre, signs are smaller and have no numbers. */
const COMPACT = 31;
const SMALL = 0.72;
/** A tap this close still counts. */
const REACH = 22;

/** Everything that the layer draws. The window decides what of it stands out. */
export interface WiringPicture {
  readonly map: WiringMap;
  readonly tab: WiringTab;
  readonly items: readonly WiringItem[];
  readonly colorOf: (circuitId: string | null) => string | null;
  readonly numberOf: (circuitId: string | null) => string;
  readonly nameOf: (item: WiringItem) => string;
  /** Null when everything is equally important. */
  readonly strong: ReadonlySet<string> | null;
  /** The only breaker whose cables stand out. */
  readonly circuit: string | null;
}

/** Moves a line to its place beside the others, in pixels. The side does not depend on its direction. */
export function lane(a: Point, b: Point, index: number, count: number): readonly [Point, Point] {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dy);
  if (count < 2 || length < 1) return [a, b];
  const sign = dx < -0.01 || (Math.abs(dx) <= 0.01 && dy < 0) ? -1 : 1;
  const by = ((index - (count - 1) / 2) * LANE * sign) / length;
  return [
    [a[0] - dy * by, a[1] + dx * by],
    [b[0] - dy * by, b[1] + dx * by],
  ];
}

/**
 * Cables, sockets, switches and lamps on top of a plan.
 *
 * @fires wiring-tap with a `WiringItem`, or null for an empty place
 */
export class ExoWiringLayer extends LitElement {
  @property({ attribute: false }) picture: WiringPicture | null = null;
  @property({ type: Boolean, reflect: true }) dark = false;

  onLayout: () => void = () => undefined;

  private size: Size = { width: 0, height: 0 };
  private screenOf: ScreenOf = () => null;
  private isSmall = false;

  protected override updated(): void {
    this.arrange();
    this.onLayout();
  }

  /** The plan has moved, or is another one. Only attributes change, so it is quick. */
  place(size: Size, screenOf: ScreenOf, scale: number): void {
    this.size = size;
    this.screenOf = screenOf;
    this.isSmall = scale < COMPACT;
    this.toggleAttribute("small", this.isSmall);
    this.arrange();
  }

  private get cables(): readonly WiringCable[] {
    const { picture } = this;
    if (!picture || picture.tab === "switches") return [];
    return picture.tab === "power" ? picture.map.power : picture.map.data;
  }

  private groups(): (string | null)[] {
    return [...new Set(this.cables.map((c) => c.circuitId))];
  }

  private arrange(): void {
    const { picture } = this;
    if (!picture || this.size.width === 0) return;
    const lines = new Map<string, string>();
    for (const { circuitId, a, b, lane: index, lanes } of this.cables) {
      const from = this.screenOf([a[0], a[1]], a[2]);
      const to = this.screenOf([b[0], b[1]], b[2]);
      if (!from || !to || Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.5) continue;
      const [p, q] = lane(from, to, index, lanes);
      const key = circuitId ?? "";
      lines.set(
        key,
        `${lines.get(key) ?? ""}M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`,
      );
    }
    for (const path of this.renderRoot.querySelectorAll<SVGPathElement>("[data-cable]")) {
      path.setAttribute("d", lines.get(path.dataset["cable"]!) ?? "");
    }
    for (const path of this.renderRoot.querySelectorAll<SVGPathElement>("[data-link]")) {
      const link = picture.map.links[Number(path.dataset["link"])]!;
      const from = this.screenOf(link.from.at, link.from.z);
      const to = this.screenOf(link.to.at, link.to.z);
      path.setAttribute("d", from && to ? `M${from.join(" ")}L${to.join(" ")}` : "");
    }
    const scale = this.isSmall ? ` scale(${SMALL})` : "";
    const put = (element: SVGElement, at: Point | null): void => {
      element.style.display = at ? "" : "none";
      if (at)
        element.setAttribute(
          "transform",
          `translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})${scale}`,
        );
    };
    const items = new Map(picture.items.map((i) => [i.id, i]));
    for (const element of this.renderRoot.querySelectorAll<SVGElement>("[data-wire]")) {
      const item = items.get(element.dataset["wire"]!);
      put(element, item ? this.screenOf(item.at, item.z) : null);
    }
    const { box } = this;
    const sign = this.renderRoot.querySelector<SVGElement>(".wire-box");
    if (sign) put(sign, box && this.screenOf(box.at, box.z));
  }

  private get box(): WiringMap["box"] {
    const { picture } = this;
    if (!picture || picture.tab === "switches") return null;
    return picture.tab === "power" ? picture.map.box : picture.map.dataBox;
  }

  /** Names of rooms leave them free. */
  boxes(): Box[] {
    const r = (MARK + 3) * (this.isSmall ? SMALL : 1);
    return (this.picture?.items ?? []).flatMap((item): Box[] => {
      const at = this.screenOf(item.at, item.z);
      return at ? [{ x: at[0] - r, y: at[1] - r, w: 2 * r, h: 2 * r }] : [];
    });
  }

  /** A preset keeps it on the plan. Then only a tap on something in it is for it. */
  isQuiet = false;

  /** As long as this is open, a tap never switches anything. */
  tap(point: Point): boolean {
    let best: WiringItem | null = null;
    let gap = REACH;
    for (const item of this.picture?.items ?? []) {
      const at = this.screenOf(item.at, item.z);
      const d = at ? Math.hypot(at[0] - point[0], at[1] - point[1]) : Infinity;
      if (d >= gap) continue;
      [best, gap] = [item, d];
    }
    if (this.isQuiet && best === null) return false;
    this.dispatchEvent(new CustomEvent<WiringItem | null>("wiring-tap", { detail: best }));
    return true;
  }

  override render(): TemplateResult | typeof nothing {
    const { picture, box } = this;
    if (!picture) return nothing;
    const { strong, circuit, tab } = picture;
    const isWeak = (id: string | null): boolean =>
      tab === "power" && strong !== null && id !== circuit;
    const groups = this.groups();
    return html`<svg aria-hidden="true">
      ${groups.map((id) => svg`<path class=${isWeak(id) ? "casing dim" : "casing"} data-cable=${id ?? ""} />`)}
      ${groups.map(
        (id) => svg`<path class=${isWeak(id) ? "cable dim" : "cable"} data-cable=${id ?? ""}
          stroke=${picture.colorOf(id) ?? "var(--ph-accent)"} />`,
      )}
      ${
        tab === "switches"
          ? picture.map.links.map(
              ({ from }, i) =>
                svg`<path class=${strong && !strong.has(from.id) ? "wire-link dim" : "wire-link"} data-link=${i} />`,
            )
          : nothing
      }
      ${
        box
          ? svg`<g class="wire-box"><rect x="-13" y="-13" width="26" height="26" rx="6" />
              <path transform="translate(-9 -9) scale(0.75)" d=${!box.here ? mdiSwapVertical : tab === "power" ? mdiFuse : mdiLan} /></g>`
          : nothing
      }
      ${repeat(
        picture.items,
        (i) => i.id,
        (i) =>
          wiringMark(i, [0, 0], {
            color: tab === "data" ? "var(--ph-accent)" : picture.colorOf(i.circuitId),
            number: tab === "data" ? "" : picture.numberOf(i.circuitId),
            look: strong && !strong.has(i.id) ? "dim" : "",
          }),
      )}
    </svg>`;
  }

  static override styles = [
    planColors,
    markStyles,
    css`
      :host {
        position: absolute;
        inset: 0;
        z-index: 2;
        overflow: hidden;
        pointer-events: none;
      }
      svg {
        position: absolute;
        width: 100%;
        height: 100%;
      }
      .cable,
      .casing {
        fill: none;
        stroke-width: 2.6;
        stroke-linecap: round;
      }
      .casing {
        stroke: var(--ph-surface);
        stroke-width: 6;
        stroke-opacity: 0.85;
      }
      .cable.dim {
        stroke-opacity: 0.18;
      }
      .casing.dim {
        stroke-opacity: 0.3;
      }
      .wire-box rect {
        fill: var(--ph-text);
      }
      .wire-box path {
        fill: var(--ph-surface);
      }
      :host([small]) .number,
      :host([small]) .count {
        display: none;
      }
    `,
  ];
}
