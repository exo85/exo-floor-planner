/** Shows a plan in 2D or 3D, and remembers the choice on this device. For card and page. */
import {
  html,
  nothing,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import { chooseView, type ViewKind, type ViewOption } from "../core/view-choice.ts";
import type { Floor, Plan } from "../core/types.ts";
import type { QuarterTurn } from "../core/view.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/index.ts";
import { readHardware } from "./hardware.ts";

export interface ShownPlan {
  readonly planId: string;
  readonly plan: Plan;
  readonly floor: Floor;
  readonly hass: HomeAssistant | undefined;
  readonly dark: boolean;
  readonly roomId: string | null;
  readonly rotation: QuarterTurn;
  /** On a dashboard, one finger also scrolls the page. */
  readonly scrollPage: boolean;
  /** From the settings of the card. */
  readonly option: ViewOption;
  /** Whether people may change it. Then their choice is remembered. */
  readonly canSwitch: boolean;
}

export class ViewSwitch implements ReactiveController {
  private readonly host: ReactiveControllerHost;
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

  constructor(host: ReactiveControllerHost) {
    this.host = host;
    host.addController(this);
  }

  hostDisconnected(): void {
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
      console.warn("Planhaus: 3D could not be loaded.", error);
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

  render(shown: ShownPlan, onRoom: (roomId: string | null) => void): TemplateResult {
    const { plan, floor, hass, dark, roomId, rotation, scrollPage } = shown;
    const select = (event: CustomEvent<{ roomId: string | null }>): void => {
      event.stopPropagation();
      onRoom(event.detail.roomId);
    };
    this.showing = this.kind(shown);
    return html`<div class="plan-view">
      ${
        this.showing === "3d"
          ? html`<planhaus-view-3d
              .scrollPage=${scrollPage}
              .hass=${hass}
              .plan=${plan}
              .floor=${floor}
              .dark=${dark}
              .selectedRoom=${roomId}
              .rotation=${rotation}
              .flyIn=${this.pressed}
              @room-selected=${select}
              @view-failed=${this.fail}
            ></planhaus-view-3d>`
          : html`<planhaus-view-2d
              .scrollPage=${scrollPage}
              .hass=${hass}
              .floor=${floor}
              .dark=${dark}
              .selectedRoom=${roomId}
              .rotation=${rotation}
              @room-selected=${select}
            ></planhaus-view-2d>`
      }
      ${this.message ? html`<p class="view-message" role="status">${this.message}</p>` : nothing}
    </div>`;
  }
}
