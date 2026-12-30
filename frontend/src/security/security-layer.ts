import { LitElement, css, html, nothing, svg, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import type { Box } from "../core/labels.ts";
import type { Point } from "../core/types.ts";
import type { Size } from "../core/view.ts";
import { planColors } from "../ui/theme.ts";
import { securityColors, toneColor } from "./colors.ts";
import type { Entry, Ground } from "./pages.ts";

type ScreenOf = (p: Point, z: number) => Point | null;

/** A tap this close still counts. */
const REACH = 24;
const MARK = 13;
/** On a small plan, in pixels for each metre. */
const COMPACT = 26;
const SMALL = 0.75;
/** A little above the floor. */
const LOW = 0.02;

export interface SecurityPicture {
  /** On this floor. */
  readonly entries: readonly Entry[];
  readonly ground: Ground;
  readonly chosen: string | null;
}

/**
 * What cameras and sensors see, blind spots, and signs for doors, sensors and detectors.
 *
 * @fires security-tap with the id of an entry, or null for an empty place
 */
export class ExoSecurityLayer extends LitElement {
  @property({ attribute: false }) picture: SecurityPicture | null = null;
  @property({ type: Boolean, reflect: true }) dark = false;

  onLayout: () => void = () => undefined;

  private size: Size = { width: 0, height: 0 };
  private screenOf: ScreenOf = () => null;
  private scale = 1;

  protected override updated(): void {
    this.arrange();
    this.onLayout();
  }

  /** The plan has moved, or is another one. Only attributes change, so it is quick. */
  place(size: Size, screenOf: ScreenOf, pixelsPerMetre: number): void {
    this.size = size;
    this.screenOf = screenOf;
    this.scale = pixelsPerMetre < COMPACT ? SMALL : 1;
    this.arrange();
  }

  /** As a path. In 3D, what is behind the camera is left out. */
  private pathOf(points: readonly Point[]): string {
    const line = points.flatMap((p) => {
      const at = this.screenOf(p, LOW);
      return at ? [`${at[0].toFixed(1)} ${at[1].toFixed(1)}`] : [];
    });
    return line.length > 2 ? `M${line.join("L")}Z` : "";
  }

  private arrange(): void {
    const { picture, size } = this;
    if (!picture || size.width === 0) return;
    const { seen, blind, notBlind, rooms } = picture.ground;
    const join = (list: readonly (readonly Point[])[]): string =>
      list.map((points) => this.pathOf(points)).join("");
    const areas = seen.map((s) => this.pathOf(s.area));
    const paths: Record<string, string> = {
      blind: join(blind),
      not: join(notBlind),
      seen: areas.join(""),
    };
    areas.forEach((path, i) => {
      paths[`area-${i}`] = path;
      // Both of two are only drawn once.
      paths[`others-${i}`] = areas.slice(i + 1).join("");
    });
    rooms.forEach((room, i) => (paths[`room-${i}`] = this.pathOf(room.points)));
    for (const path of this.renderRoot.querySelectorAll<SVGPathElement>("[data-path]")) {
      path.setAttribute("d", paths[path.dataset["path"]!] ?? "");
    }
    const entries = new Map(picture.entries.map((e) => [e.id, e]));
    for (const mark of this.renderRoot.querySelectorAll<SVGElement>("[data-entry]")) {
      const entry = entries.get(mark.dataset["entry"]!);
      const at = entry && this.screenOf(entry.at, entry.z);
      mark.style.display = at ? "" : "none";
      if (!at) continue;
      mark.setAttribute(
        "transform",
        `translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) scale(${this.scale})`,
      );
    }
  }

  /** Names of rooms leave them free. */
  boxes(): Box[] {
    const r = (MARK + 3) * this.scale;
    return (this.picture?.entries ?? []).flatMap((entry): Box[] => {
      const at = this.screenOf(entry.at, entry.z);
      return at ? [{ x: at[0] - r, y: at[1] - r, w: 2 * r, h: 2 * r }] : [];
    });
  }

  /** A preset keeps it on the plan. Then only a tap on something in it is for it. */
  isQuiet = false;

  /** As long as this is open, a tap never switches anything. */
  tap(point: Point): boolean {
    let best: string | null = null;
    let gap = REACH;
    for (const entry of this.picture?.entries ?? []) {
      const at = this.screenOf(entry.at, entry.z);
      const d = at ? Math.hypot(at[0] - point[0], at[1] - point[1]) : Infinity;
      if (d >= gap) continue;
      [best, gap] = [entry.id, d];
    }
    if (this.isQuiet && best === null) return false;
    this.dispatchEvent(new CustomEvent<string | null>("security-tap", { detail: best }));
    return true;
  }

  override render(): TemplateResult | typeof nothing {
    const { picture } = this;
    if (!picture) return nothing;
    const { entries, ground, chosen } = picture;
    const { seen, rooms, blind } = ground;
    // One that was chosen stands out, and everything else steps back.
    const one = seen.some((s) => s.id === chosen) ? chosen : null;
    const isWeak = (id: string): boolean => one !== null && id !== one;
    return html`<svg aria-hidden="true">
      <defs>
        <pattern
          id="stripes"
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="3" height="9" class="stripe" />
        </pattern>
        <mask id="unseen">
          <path data-path="blind" fill="#fff" />
          <path data-path="not" fill="#000" />
          <path data-path="seen" fill="#000" />
        </mask>
        ${seen.map((_, i) => svg`<clipPath id=${`clip-${i}`}><path data-path=${`area-${i}`} /></clipPath>`)}
      </defs>
      ${rooms.map(
        ({ tone }, i) =>
          svg`<path class="room" data-path=${`room-${i}`} style=${`fill:${toneColor(tone)}`} />`,
      )}
      ${
        blind.length > 0
          ? svg`<rect class="blind" width="100%" height="100%" fill="url(#stripes)" mask="url(#unseen)" />`
          : nothing
      }
      ${seen.map(
        ({ id, kind, planned }, i) =>
          svg`<path class=${`area ${planned ? "planned" : ""} ${isWeak(id) ? "dim" : ""} ${id === one ? "strong" : ""}`}
            data-area=${id} data-path=${`area-${i}`}
            style=${`fill:${toneColor(kind)};stroke:${toneColor(kind)}`} />`,
      )}
      ${
        one
          ? nothing
          : seen.map(
              (_, i) =>
                svg`<g clip-path=${`url(#clip-${i})`}><path class="twice" data-path=${`others-${i}`} /></g>`,
            )
      }
      ${repeat(
        entries,
        (e) => e.id,
        (e) =>
          svg`<g class=${`mark ${e.planned ? "planned" : ""} ${e.id === chosen ? "chosen" : ""} ${isWeak(e.id) ? "dim" : ""}`}
            data-entry=${e.id} data-tone=${e.tone}>
            <circle r=${MARK} style=${`stroke:${toneColor(e.tone)}`} />
            <path transform="translate(-8.5 -8.5) scale(0.7083)" d=${e.icon} style=${`fill:${toneColor(e.tone)}`} />
          </g>`,
      )}
    </svg>`;
  }

  static override styles = [
    planColors,
    securityColors,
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
      .stripe {
        fill: var(--ph-text);
      }
      .blind {
        opacity: 0.32;
      }
      .room {
        opacity: 0.3;
      }
      .area {
        fill-opacity: 0.24;
        stroke-width: 1.5;
        stroke-opacity: 0.85;
        stroke-linejoin: round;
      }
      .area.planned {
        stroke-dasharray: 6 4;
      }
      .area.dim {
        fill-opacity: 0.06;
        stroke-opacity: 0.25;
      }
      .area.strong {
        fill-opacity: 0.4;
      }
      .twice {
        fill: var(--twice);
        fill-opacity: 0.5;
      }
      .mark circle {
        fill: var(--ph-surface);
        stroke-width: 2.5;
      }
      .mark.planned circle {
        stroke-dasharray: 4 3;
      }
      .mark.chosen circle {
        stroke-width: 5;
      }
      .mark.dim {
        opacity: 0.4;
      }
    `,
  ];
}
