/** The alarm on top of a plan: a shield with its state, a warning, and the window behind it. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import { mdiShieldAlert, mdiShieldHome, mdiShieldLock, mdiShieldSync } from "@mdi/js";
import type { Way } from "../alarm/alarm-panel.ts";
import { alarmOf, type AlarmPhase } from "../core/alarm.ts";
import { locate, placedEntities } from "../core/locate.ts";
import type { Plan } from "../core/types.ts";
import { areaOf } from "../data/entities.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName, problemName } from "../data/names.ts";
import { t } from "../i18n/index.ts";
import { iconPath } from "../ui/icons.ts";
import type { ExoPlanView, Pin } from "./plan-view.ts";

const ICON: Readonly<Record<AlarmPhase, string>> = {
  disarmed: mdiShieldHome,
  arming: mdiShieldSync,
  armed: mdiShieldLock,
  pending: mdiShieldAlert,
  triggered: mdiShieldAlert,
};

export interface AlarmHost {
  /** Goes to a floor, and closes the list of a room. */
  readonly onFloor: (floorId: string) => void;
  /** There is space for one window. */
  readonly closeOthers: () => void;
}

export class AlarmView implements ReactiveController {
  /** The alarm whose window is open. */
  private opened: string | null = null;
  private ready = false;
  private way: Way | null = null;
  private watches: readonly string[] = [];
  private readonly host: ReactiveControllerHost & LitElement;
  private readonly onProblem: () => void;

  /** `onProblem` is called when the window could not be loaded. */
  constructor(host: ReactiveControllerHost & LitElement, onProblem: () => void) {
    this.host = host;
    this.onProblem = onProblem;
    host.addController(this);
  }

  hostDisconnected(): void {
    this.close();
  }

  get isOpen(): boolean {
    return this.opened !== null && this.ready;
  }

  /** What has to be followed, next to the plan. */
  watched(entityId: string | null): ReadonlySet<string> {
    const ids = [entityId, this.opened].filter((id): id is string => id !== null);
    return new Set(this.opened ? [...ids, ...this.watches] : ids);
  }

  close(): void {
    this.opened = null;
    this.way = null;
    this.watches = [];
    this.host.requestUpdate();
  }

  async open(entityId: string): Promise<void> {
    this.opened = entityId;
    this.way = null;
    this.host.requestUpdate();
    if (this.ready) return;
    try {
      await import("../alarm/index.ts");
      this.ready = true;
      this.host.requestUpdate();
    } catch (error) {
      console.warn("Exo Floor Planner: the alarm window could not be loaded.", error);
      this.close();
      this.onProblem();
    }
  }

  // -------------------------------------------------------------------------------------
  // On the plan

  /** Rings around what set off the alarm, and the numbers of the way. */
  pins(plan: Plan, hass: HomeAssistant | undefined, entityId: string | null): readonly Pin[] {
    if (!hass) return [];
    const pinOf = (id: string, text: string): Pin[] => {
      const spot = locate(plan, id, areaOf(hass, id));
      return spot ? [{ id: `${id}${text}`, ...spot, text, label: entityName(hass, id) }] : [];
    };
    if (this.way) return this.way.places.flatMap((p) => pinOf(p.entityId, p.text));
    const alarm = entityId && alarmOf(entityId, hass.states);
    if (!alarm || (alarm.phase !== "pending" && alarm.phase !== "triggered")) return [];
    return alarm.sensors.flatMap((id) => pinOf(id, ""));
  }

  /** What is on a floor, for its button: the numbers of the way, or that something is there. */
  marks(plan: Plan, hass: HomeAssistant | undefined, entityId: string | null): Map<string, string> {
    const marks = new Map<string, string>();
    for (const { floorId, text } of this.pins(plan, hass, entityId)) {
      const known = marks.get(floorId);
      marks.set(floorId, known === undefined ? text || "!" : text ? `${known}, ${text}` : known);
    }
    return marks;
  }

  private get view(): ExoPlanView | null {
    return this.host.renderRoot.querySelector(
      "exo-floor-planner-view-2d, exo-floor-planner-view-3d",
    );
  }

  /** Goes to a floor, or else to the one of the first place, and shows all places on it. */
  private async show(
    pins: readonly Pin[],
    floorId: string,
    host: AlarmHost,
    goTo = pins[0]?.floorId,
  ): Promise<void> {
    const there = pins.filter((p) => p.floorId === goTo);
    if (!goTo || there.length === 0) return;
    if (goTo !== floorId) host.onFloor(goTo);
    // Another floor has to be there before the plan can move to a place on it.
    await this.host.updateComplete;
    await this.view?.updateComplete;
    this.view?.showPlaces(there);
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  /** The shield. It is always there, also on a wall tablet without any other button. */
  renderChip(
    plan: Plan,
    floorId: string,
    hass: HomeAssistant,
    entityId: string,
    host: AlarmHost,
  ): TemplateResult {
    const alarm = alarmOf(entityId, hass.states);
    const { phase, mode, until, sensors } = alarm;
    const warns = phase === "pending" || phase === "triggered";
    const words = phase
      ? phase === "armed" && mode
        ? `${t("alarm.phase.armed")}: ${t(`alarm.${mode}`)}`
        : t(`alarm.phase.${phase}`)
      : problemName(alarm.problem ?? "unknown");
    const names = warns ? sensors.map((id) => entityName(hass, id)).join(", ") : "";
    return html`<div class=${`alarm-chip ${phase ?? "problem"}`} role=${warns ? "alert" : nothing}>
      <button
        type="button"
        title=${`${entityName(hass, entityId)}: ${words}`}
        aria-label=${`${entityName(hass, entityId)}: ${words}`}
        aria-expanded=${this.opened !== null}
        @click=${() => {
          if (this.opened) this.close();
          else {
            host.closeOthers();
            void this.open(entityId);
          }
        }}
      >
        ${iconPath(phase ? ICON[phase] : mdiShieldAlert)}
        ${
          phase === "disarmed"
            ? nothing
            : html`<span
                >${words}${
                  until
                    ? html` <exo-floor-planner-countdown
                        .until=${until}
                      ></exo-floor-planner-countdown>`
                    : nothing
                }${names ? html`<b>${names}</b>` : nothing}</span
              >`
        }
      </button>
      ${
        warns && sensors.length > 0
          ? html`<button
              type="button"
              class="show"
              @click=${() => {
                this.way = null;
                void this.show(this.pins(plan, hass, entityId), floorId, host);
              }}
            >
              ${t("alarm.show")}
            </button>`
          : nothing
      }
    </div>`;
  }

  renderPanel(
    plan: Plan,
    floorId: string,
    hass: HomeAssistant,
    dark: boolean,
    style: unknown,
    host: AlarmHost,
  ): TemplateResult | typeof nothing {
    if (!this.isOpen) return nothing;
    return html`<exo-floor-planner-alarm
      .hass=${hass}
      .entityId=${this.opened}
      .placed=${() => placedEntities(plan)}
      .floorOf=${(id: string): string | null => {
        const spot = locate(plan, id, areaOf(hass, id));
        if (!spot) return null;
        const name = plan.floors.find((f) => f.id === spot.floorId)?.name ?? "";
        return plan.floors.length > 1 ? name : "";
      }}
      .dark=${dark}
      style=${style}
      @alarm-closed=${() => this.close()}
      @alarm-watches=${(event: CustomEvent<string[]>) => {
        this.watches = event.detail;
        this.host.requestUpdate();
      }}
      @alarm-way=${(event: CustomEvent<Way | null>) => {
        this.way = event.detail;
        this.host.requestUpdate();
        if (!this.way) return;
        const pins = this.pins(plan, hass, this.opened);
        void this.show(pins, floorId, host, this.way.isNew ? undefined : floorId);
      }}
      @alarm-focus=${(event: CustomEvent<{ entityId: string }>) => {
        const spot = locate(plan, event.detail.entityId, areaOf(hass, event.detail.entityId));
        const pins = this.pins(plan, hass, this.opened);
        const pin = pins.find((p) => p.id.startsWith(event.detail.entityId));
        if (spot && pin) void this.show([pin], floorId, host);
      }}
    ></exo-floor-planner-alarm>`;
  }
}
