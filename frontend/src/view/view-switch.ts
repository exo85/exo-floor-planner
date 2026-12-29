/** Shows a plan in 2D or 3D, and remembers the choice on this device. For card and page. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import { classMap } from "lit/directives/class-map.js";
import { styleMap } from "lit/directives/style-map.js";
import type { CameraAngles } from "../core/camera.ts";
import { alarmOf } from "../core/alarm.ts";
import { findPlace } from "../core/floor-geometry.ts";
import { watchedEntities } from "../core/device-state.ts";
import { chooseView, type ViewKind, type ViewOption } from "../core/view-choice.ts";
import { sunIsDown } from "../core/sun.ts";
import { paintOf, themeNow, type Paint } from "../core/themes.ts";
import type { Floor, Plan, ThemeId } from "../core/types.ts";
import type { QuarterTurn } from "../core/view.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { roomEntities } from "../data/room-entities.ts";
import { t } from "../i18n/index.ts";
import { AlarmView } from "./alarm-view.ts";
import { readHardware } from "./hardware.ts";
import { stageVars } from "./plan-view.ts";

export interface ShownPlan {
  readonly planId: string;
  readonly plan: Plan;
  readonly floor: Floor;
  readonly hass: HomeAssistant | undefined;
  /** Home Assistant is dark. */
  readonly dark: boolean;
  /** Start with the whole garden, not only with the house. */
  readonly wholeGarden: boolean;
  /** Instead of the themes of the plan, for this card only. */
  readonly theme: ThemeId | null;
  readonly themeNight: ThemeId | null;
  readonly roomId: string | null;
  readonly rotation: QuarterTurn;
  /** On a dashboard, one finger also scrolls the page. */
  readonly scrollPage: boolean;
  /** From the settings of the card. */
  readonly option: ViewOption;
  /** Whether people may change it. Then their choice is remembered. */
  readonly canSwitch: boolean;
  readonly showNames: boolean;
  readonly showDevices: boolean;
  /** Opens the devices of a room when it is tapped. */
  readonly roomPanel: boolean;
  /** Where one looks from first in 3D. */
  readonly camera: CameraAngles | null;
  /** The button in 3D to choose walls and floors. */
  readonly viewOptions: boolean;
  /** The alarm of this home, or null to show none. */
  readonly alarm: string | null;
}

/** What happens to the card or page around the plan. */
export interface PlanEvents {
  readonly onRoom: (roomId: string | null) => void;
  readonly onFloor: (floorId: string) => void;
}

export class ViewSwitch implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private module: "none" | "loading" | "ready" = "none";
  private failed = false;
  private message: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** When the browser does not allow to remember anything. */
  private readonly chosen = new Map<string, ViewKind>();
  /** Somebody pressed the button, so the camera flies from above to the side. */
  private pressed = false;

  /** What was drawn the last time. */
  showing: ViewKind = "2d";
  private readonly alarm: AlarmView;

  /** There is another theme for the night. */
  private followsSun = false;

  private box: HTMLElement | null = null;
  private readonly sizes = new ResizeObserver(([entry]) => {
    // The panel of a room is beside the plan, or below it on a phone.
    this.box?.classList.toggle("wide", entry!.contentRect.width >= 620);
  });

  constructor(host: ReactiveControllerHost & LitElement) {
    this.host = host;
    this.alarm = new AlarmView(host);
    host.addController(this);
  }

  /** A small mark for the button of a floor where the alarm wants to show something. */
  renderMark(shown: Pick<ShownPlan, "plan" | "hass" | "alarm">, floorId: string): unknown {
    const mark = this.alarm.marks(shown.plan, shown.hass, shown.alarm).get(floorId);
    return mark ? html`<i class="floor-mark">${mark}</i>` : nothing;
  }

  /** Back to the start, for a tablet that nobody uses. */
  closeAlarm(): void {
    this.alarm.close();
  }

  hostUpdated(): void {
    const box = this.host.renderRoot.querySelector<HTMLElement>(".plan-view");
    if (box === this.box) return;
    this.sizes.disconnect();
    this.box = box;
    if (box) this.sizes.observe(box);
  }

  /**
   * Groups of entities that change what is on the screen. `hass` changes many times per
   * second, and everything else can be ignored.
   */
  watched(
    plan: Plan | null,
    floor: Floor,
    roomId: string | null,
    hass: HomeAssistant | undefined,
  ): readonly ReadonlySet<string>[] {
    const groups = [
      ...watchedEntities(
        floor,
        this.showing === "3d" ? (plan?.floors ?? []) : null,
        this.followsSun,
      ),
      this.alarm.watched(plan?.alarm_entity ?? null),
    ];
    const room = findPlace(floor, roomId);
    return room && hass ? [...groups, new Set(roomEntities(hass, floor, room))] : groups;
  }

  hostDisconnected(): void {
    this.sizes.disconnect();
    this.box = null;
    clearTimeout(this.timer);
    this.message = null;
    // The next time it can work again, for example after an update of the browser.
    this.failed = false;
  }

  private wanted({ planId, option, canSwitch }: ShownPlan): ViewKind {
    if (this.failed) return "2d";
    const saved = this.chosen.get(planId) ?? readSettings().view?.[planId];
    return chooseView(
      option,
      canSwitch && (saved === "2d" || saved === "3d") ? saved : null,
      readHardware,
    );
  }

  /** What is on the screen right now. 2D stays there while 3D is loading. */
  kind(shown: ShownPlan): ViewKind {
    if (this.wanted(shown) === "2d") return "2d";
    if (this.module === "none") void this.load();
    return this.module === "ready" ? "3d" : "2d";
  }

  private async load(): Promise<void> {
    if (!readHardware().webgl) {
      this.fail();
      return;
    }
    this.module = "loading";
    try {
      await import("../view3d/index.ts");
      this.module = "ready";
      this.host.requestUpdate();
    } catch (error) {
      console.warn("Exo Floor Planner: 3D could not be loaded.", error);
      this.module = "none";
      this.fail();
    }
  }

  private readonly fail = (): void => {
    this.failed = true;
    this.message = t("view.no_3d");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.message = null;
      this.host.requestUpdate();
    }, 6000);
    this.host.requestUpdate();
  };

  private choose(shown: ShownPlan, view: ViewKind): void {
    this.failed = false;
    this.pressed = true;
    this.chosen.set(shown.planId, view);
    writeSettings({ view: { ...readSettings().view, [shown.planId]: view } });
    this.host.requestUpdate();
  }

  /** The theme that is shown now. */
  paint({ plan, hass, dark, theme, themeNight }: ShownPlan): Paint {
    const [day, night] = theme ? [theme, themeNight] : [plan.theme, plan.theme_night];
    this.followsSun = night !== null;
    return paintOf(themeNow(day, night, sunIsDown(hass?.states)), plan.accent, dark);
  }

  renderButton(shown: ShownPlan): TemplateResult | typeof nothing {
    if (!shown.canSwitch) return nothing;
    const loading = this.module === "loading" && this.wanted(shown) === "3d";
    const is3d = loading || this.kind(shown) === "3d";
    const label = t(loading ? "view.loading_3d" : is3d ? "view.show_2d" : "view.show_3d");
    return html`<button
      type="button"
      class="icon-button switch"
      title=${label}
      aria-label=${label}
      aria-busy=${loading}
      @click=${() => this.choose(shown, is3d ? "2d" : "3d")}
    >
      ${is3d ? "2D" : "3D"}
    </button>`;
  }

  render(shown: ShownPlan, { onRoom, onFloor }: PlanEvents): TemplateResult {
    const { plan, floor, hass, roomId, rotation, scrollPage } = shown;
    const { theme, dark: isDark } = this.paint(shown);
    const { alarm } = this;
    const select = (event: CustomEvent<{ roomId: string | null }>): void => {
      event.stopPropagation();
      if (event.detail.roomId) alarm.close();
      onRoom(event.detail.roomId);
    };
    const around = { onFloor, closeRoom: () => onRoom(null) };
    const openAlarm = (event: CustomEvent<{ entityId: string }>): void => {
      event.stopPropagation();
      onRoom(null);
      void alarm.open(event.detail.entityId);
    };
    const pins = alarm.pins(plan, hass, shown.alarm);
    const phase = hass && shown.alarm ? alarmOf(shown.alarm, hass.states).phase : null;
    const colors = styleMap(stageVars(this.paint(shown)));
    const before = this.showing;
    this.showing = this.kind(shown);
    if (this.showing !== before) {
      // 3D follows more, for example the sun. What it did not follow until now can be hours old.
      queueMicrotask(() => this.host.requestUpdate());
    }
    return html`<div
      class=${classMap({ "plan-view": true, warns: phase === "triggered" })}
      @alarm-opened=${openAlarm}
    >
      ${
        this.showing === "3d"
          ? html`<exo-floor-planner-view-3d
              .scrollPage=${scrollPage}
              .hass=${hass}
              .plan=${plan}
              .floor=${floor}
              .dark=${isDark}
              .theme=${theme}
              .accent=${plan.accent}
              .selectedRoom=${roomId}
              .rotation=${rotation}
              .flyIn=${this.pressed}
              .showRoomNames=${shown.showNames}
              .showDevices=${shown.showDevices}
              .wholeGarden=${shown.wholeGarden}
              .pins=${pins}
              .startAngles=${shown.camera}
              .withOptions=${shown.viewOptions}
              @room-selected=${select}
              @view-failed=${this.fail}
            ></exo-floor-planner-view-3d>`
          : html`<exo-floor-planner-view-2d
              .scrollPage=${scrollPage}
              .hass=${hass}
              .floor=${floor}
              .dark=${isDark}
              .theme=${theme}
              .accent=${plan.accent}
              .selectedRoom=${roomId}
              .rotation=${rotation}
              .showRoomNames=${shown.showNames}
              .showDevices=${shown.showDevices}
              .wholeGarden=${shown.wholeGarden}
              .pins=${pins}
              @room-selected=${select}
            ></exo-floor-planner-view-2d>`
      }
      ${hass && shown.alarm ? alarm.renderChip(plan, floor.id, hass, shown.alarm, around) : nothing}
      ${hass ? alarm.renderPanel(plan, floor.id, hass, isDark, colors, around) : nothing}
      ${
        shown.roomPanel && !alarm.isOpen && findPlace(floor, roomId)
          ? html`<exo-floor-planner-room-panel
              .hass=${hass}
              .floor=${floor}
              .roomId=${roomId}
              .dark=${isDark}
              style=${colors}
              @room-closed=${() => onRoom(null)}
            ></exo-floor-planner-room-panel>`
          : nothing
      }
      ${this.message ? html`<p class="view-message" role="status">${this.message}</p>` : nothing}
    </div>`;
  }
}
