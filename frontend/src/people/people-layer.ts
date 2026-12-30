import { LitElement, css, html, nothing, svg, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { mdiMotionSensor } from "@mdi/js";
import { floorGeometry } from "../core/floor-geometry.ts";
import { placeLabels, type Box, type LabelRequest } from "../core/labels.ts";
import type { Floor, Point } from "../core/types.ts";
import type { Size } from "../core/view.ts";
import { t } from "../i18n/people.ts";
import { iconPath } from "../ui/icons.ts";
import { planColors } from "../ui/theme.ts";
import { avatar, avatarStyles } from "./avatar.ts";
import type { RoomNow } from "./model.ts";

type ScreenOf = (p: Point, z: number) => Point | null;

/** More people than this in one room become a number. */
const SHOWN = 4;
/** On a small plan, in pixels for each metre, people are smaller. */
const COMPACT = 31;
/** A tap this close still counts. */
const REACH = 6;
const NAME = { size: 0.56 * 12, height: 20 } as const;

export type PeopleTap =
  | { readonly person: string }
  /** The mark of a room where somebody is, and nobody knows who. */
  | { readonly room: string };

/**
 * People in their rooms, on top of a plan, and the rooms that are in use.
 *
 * @fires people-tap with a `PeopleTap`
 */
export class ExoPeopleLayer extends LitElement {
  @property({ attribute: false }) floor?: Floor;
  /** Only the rooms of this floor. */
  @property({ attribute: false }) rooms: readonly RoomNow[] = [];
  @property({ type: Boolean, reflect: true }) dark = false;

  onLayout: () => void = () => undefined;

  private size: Size = { width: 0, height: 0 };
  private screenOf: ScreenOf = () => null;
  private compact = false;
  private devices: () => readonly Box[] = () => [];
  private readonly sizes = new Map<string, readonly [number, number]>();
  /** From the middle of the room to the people in it, in pixels. */
  private moves: ReadonlyMap<string, Point> = new Map();
  private settle: ReturnType<typeof setTimeout> | undefined;

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.settle);
  }

  private get used(): readonly RoomNow[] {
    return this.rooms.filter((r) => r.inUse);
  }

  protected override updated(): void {
    this.measure();
    this.findPlaces();
  }

  private measure(): void {
    this.sizes.clear();
    for (const element of this.groups()) {
      element.hidden = false;
      this.sizes.set(element.dataset["group"]!, [element.offsetWidth, element.offsetHeight]);
    }
  }

  private groups(): NodeListOf<HTMLElement> {
    return this.renderRoot.querySelectorAll<HTMLElement>("[data-group]");
  }

  /** The plan has moved, or is another one. */
  place(size: Size, screenOf: ScreenOf, scale: number, devices: () => readonly Box[]): void {
    const compact = scale < COMPACT;
    if (compact !== this.compact) {
      this.compact = compact;
      this.toggleAttribute("compact", compact);
      this.measure();
    }
    this.size = size;
    this.screenOf = screenOf;
    this.devices = devices;
    this.arrange();
    // While it moves, people keep their places. Then they look for space again.
    clearTimeout(this.settle);
    this.settle = setTimeout(() => this.findPlaces(), 150);
  }

  /** The middle of a room, or where somebody has put its name. */
  private anchor(roomId: string): Point | null {
    const g = this.floor && floorGeometry(this.floor).rooms.find((r) => r.room.id === roomId);
    return g ? this.screenOf(g.room.name_at ?? g.label, 0) : null;
  }

  /** Next to the devices and names, not on top of them. */
  private findPlaces(): void {
    if (!this.floor || this.size.width === 0) return;
    const { rooms } = floorGeometry(this.floor);
    const taken = [...this.devices()];
    for (const { room } of rooms) {
      const at = room.name && room.name_at ? this.screenOf(room.name_at, 0) : null;
      if (!at) continue;
      const w = room.name.length * NAME.size + 8;
      taken.push({ x: at[0] - w / 2, y: at[1] - NAME.height / 2, w, h: NAME.height });
    }
    const requests = this.used.flatMap(({ roomId }): LabelRequest[] => {
      const at = this.anchor(roomId);
      const [w, h] = this.sizes.get(roomId) ?? [0, 0];
      const corners =
        rooms.find((r) => r.room.id === roomId)?.inner.map((p) => this.screenOf(p, 0)) ?? [];
      if (!at || w === 0 || corners.includes(null)) return [];
      const xs = corners.map((p) => p![0]);
      const ys = corners.map((p) => p![1]);
      const [x, y] = [Math.min(...xs), Math.min(...ys)];
      return [
        {
          id: roomId,
          at: [at[0], at[1] + h / 2 + 13],
          fixed: false,
          w,
          h,
          room: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y },
        },
      ];
    });
    const places = placeLabels(requests, taken);
    this.moves = new Map(
      requests.map(({ id }) => {
        const from = this.anchor(id)!;
        // In a small room, people are more important than what is below them.
        const to = places.get(id) ?? from;
        return [id, [to[0] - from[0], to[1] - from[1]] as const];
      }),
    );
    this.arrange();
    this.onLayout();
  }

  private arrange(): void {
    if (!this.floor || this.size.width === 0) return;
    for (const element of this.groups()) {
      const id = element.dataset["group"]!;
      const at = this.anchor(id);
      const move = this.moves.get(id);
      element.hidden = !at || !move;
      if (!at || !move) continue;
      const [x, y] = [at[0] + move[0], at[1] + move[1]];
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
    const { rooms } = floorGeometry(this.floor);
    for (const path of this.renderRoot.querySelectorAll<SVGPathElement>("[data-used]")) {
      const corners = rooms
        .find((r) => r.room.id === path.dataset["used"])
        ?.inner.map((p) => this.screenOf(p, 0));
      const isWhole = corners && corners.length > 2 && !corners.includes(null);
      path.setAttribute(
        "d",
        isWhole
          ? `M${corners.map((p) => `${p![0].toFixed(1)} ${p![1].toFixed(1)}`).join("L")}Z`
          : "",
      );
    }
  }

  boxes(): Box[] {
    return this.used.flatMap(({ roomId }): Box[] => {
      const at = this.anchor(roomId);
      const move = this.moves.get(roomId);
      const [w, h] = this.sizes.get(roomId) ?? [0, 0];
      if (!at || !move || w === 0) return [];
      return [{ x: at[0] + move[0] - w / 2, y: at[1] + move[1] - h / 2, w, h }];
    });
  }

  /** Returns whether there was somebody at this point of the screen. */
  tap([x, y]: Point): boolean {
    const box = this.getBoundingClientRect();
    let best: PeopleTap | undefined;
    let gap = REACH;
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-tap]")) {
      const r = element.getBoundingClientRect();
      if (r.width === 0) continue;
      const d = Math.hypot(
        Math.max(r.left - box.left - x, 0, x + box.left - r.right),
        Math.max(r.top - box.top - y, 0, y + box.top - r.bottom),
      );
      // Where two of them overlap, the later one is on top.
      if (d > gap) continue;
      gap = d;
      const id = element.dataset["tap"]!;
      best = id.includes(".") ? { person: id } : { room: id };
    }
    if (best) this.dispatchEvent(new CustomEvent<PeopleTap>("people-tap", { detail: best }));
    return best !== undefined;
  }

  override render(): TemplateResult {
    return html`<svg class="areas" aria-hidden="true">
        ${repeat(
          this.used,
          (r) => r.roomId,
          (r) => svg`<path data-used=${r.roomId}></path>`,
        )}
      </svg>
      ${repeat(
        this.used,
        (r) => r.roomId,
        (r) => this.renderGroup(r),
      )}`;
  }

  private renderGroup({ roomId, key, name, people }: RoomNow): TemplateResult {
    const room = name || t("room");
    const shown = people.length > SHOWN ? people.slice(0, SHOWN - 1) : people;
    const more = people.length - shown.length;
    return html`<div class="group" data-group=${roomId}>
      ${shown.map(
        (person) =>
          html`<span
            role="img"
            aria-label=${t("person_in", { name: person.name, place: room })}
            data-tap=${person.entity}
            >${avatar(person)}</span
          >`,
      )}
      ${more > 0 ? html`<span class="mark" data-tap=${key}>${t("more", { count: more })}</span>` : nothing}
      ${
        people.length === 0
          ? html`<span
              class="mark"
              role="img"
              aria-label=${t("person_in", { name: room, place: t("somebody") })}
              data-tap=${key}
              >${iconPath(mdiMotionSensor)}</span
            >`
          : nothing
      }
    </div>`;
  }

  static override styles = [
    planColors,
    avatarStyles,
    css`
      :host {
        position: absolute;
        inset: 0;
        z-index: 2;
        overflow: hidden;
        pointer-events: none;
      }
      .areas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      path[data-used] {
        fill: var(--ph-accent);
        fill-opacity: 0.12;
        stroke: var(--ph-accent);
        stroke-opacity: 0.75;
        stroke-width: 2;
        stroke-linejoin: round;
      }
      .group {
        position: absolute;
        top: 0;
        left: 0;
        display: flex;
        width: max-content;
      }
      .group[hidden] {
        display: none;
      }
      .group > span {
        border-radius: 50%;
        box-shadow:
          0 0 0 2px var(--ph-surface),
          0 2px 6px rgba(0, 0, 0, 0.35);
      }
      .group > span + span {
        margin-inline-start: -7px;
      }
      .mark {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        background: var(--ph-surface);
        color: var(--ph-text);
        font-size: 12px;
        font-weight: 600;
      }
      :host([compact]) .avatar,
      :host([compact]) .mark {
        width: 26px;
        height: 26px;
        font-size: 11px;
      }
      .mark svg {
        width: 20px;
        height: 20px;
        fill: var(--ph-accent);
      }
      :host([compact]) svg:not(.areas) {
        width: 17px;
        height: 17px;
      }
    `,
  ];
}
