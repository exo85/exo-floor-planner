/** People on a plan: a button, who is in which room, and the window with all rooms. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import { mdiAccountGroup } from "@mdi/js";
import type { PeopleOption } from "../core/people-option.ts";
import type { Floor, Plan } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/index.ts";
import type { PeopleDesk } from "../people/index.ts";
import { iconPath } from "../ui/icons.ts";
import type { HeatHost } from "./heat-view.ts";
import type { PlanOverlay } from "./plan-view.ts";

const TELL_AGAIN_MS = 500;

interface Shown {
  readonly plan: Plan;
  readonly floor: Floor;
  readonly dark: boolean;
  readonly option: PeopleOption;
  readonly vars: Readonly<Record<string, string>>;
}

/** People at home, without those who are hidden. */
const atHome = (hass: HomeAssistant, plan: Plan): number =>
  Object.keys(hass.states).filter(
    (id) =>
      id.startsWith("person.") &&
      hass.states[id]!.state === "home" &&
      !plan.people.some((p) => p.entity === id && p.hidden),
  ).length;

export class PeopleView implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private readonly around: HeatHost;
  private hass?: HomeAssistant;
  private shown?: Shown;
  /** Somebody pressed the button. */
  private opened = false;
  private windowOpen = false;
  private desk: PeopleDesk | null = null;
  private loading = false;
  private told = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private count = 0;
  /** What the buttons of the floors say. */
  private marks = "";

  constructor(host: ReactiveControllerHost & LitElement, around: HeatHost) {
    this.host = host;
    this.around = around;
    host.addController(this);
  }

  hostDisconnected(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.desk?.stop();
    this.desk = null;
    this.opened = false;
    this.windowOpen = false;
  }

  get isActive(): boolean {
    return this.desk !== null && (this.opened || this.shown?.option === "always");
  }

  get isWindowOpen(): boolean {
    return this.isActive && this.windowOpen;
  }

  private open(): void {
    this.around.onOpen();
    this.opened = true;
    this.windowOpen = true;
    if (this.desk) this.tell();
    else void this.load();
    this.host.requestUpdate();
  }

  close(): void {
    if (!this.opened && !this.windowOpen) return;
    this.opened = false;
    this.closeWindow();
  }

  /** People stay on the plan, for example while somebody looks at the devices of a room. */
  closeWindow(): void {
    this.windowOpen = false;
    this.host.requestUpdate();
  }

  /** Every new state of the home comes here. The plan itself is not drawn again. */
  follow(hass: HomeAssistant | undefined): void {
    const before = this.hass;
    this.hass = hass;
    if (!hass || !before || before === hass || !this.shown) return;
    if (this.shown.option !== "hidden" && atHome(hass, this.shown.plan) !== this.count) {
      this.host.requestUpdate();
    }
    if (!this.isActive || this.timer) return;
    if (!this.desk!.watched.some((id) => before.states[id] !== hass.states[id])) return;
    this.timer = setTimeout(
      () => {
        this.timer = undefined;
        this.tell();
      },
      Math.max(0, this.told + TELL_AGAIN_MS - Date.now()),
    );
  }

  private async load(): Promise<void> {
    if (this.desk || this.loading || !this.hass) return;
    this.loading = true;
    try {
      const { PeopleDesk } = await import("../people/index.ts");
      if (!this.host.isConnected) return;
      this.desk = new PeopleDesk({
        onClose: () => this.close(),
        onOpen: () => this.open(),
        onRoom: this.around.onRoom,
      });
      this.tell();
      this.host.requestUpdate();
    } catch (error) {
      console.warn("Exo Floor Planner: people could not be loaded.", error);
      if (this.opened) this.around.onProblem();
      this.close();
    } finally {
      this.loading = false;
    }
  }

  private tell(): void {
    const { hass, desk, shown } = this;
    if (!hass || !shown || !desk || !this.isActive) return;
    this.told = Date.now();
    desk.show(hass, shown.plan, shown.floor, shown.dark);
    const marks = shown.plan.floors.map((f) => desk.names(f.id).join()).join("|");
    if (marks === this.marks) return;
    this.marks = marks;
    this.host.requestUpdate();
  }

  /** Has to be called first in every rendering of the plan. */
  prepare(hass: HomeAssistant | undefined, shown: Shown): void {
    const before = this.shown;
    this.shown = shown;
    this.hass ??= hass;
    if (shown.option === "hidden") this.opened = false;
    if (!hass || shown.option === "hidden") return;
    // The card keeps the states that it has drawn. The newest ones come through `follow`.
    this.count = atHome(this.hass ?? hass, shown.plan);
    if (shown.option === "always") void this.load();
    if (!this.desk) return;
    const style = Object.entries(shown.vars)
      .map(([name, value]) => `${name}:${value}`)
      .join(";");
    this.desk.layer.setAttribute("style", style);
    this.desk.window.setAttribute("style", style);
    if (
      before?.plan !== shown.plan ||
      before.floor !== shown.floor ||
      before.dark !== shown.dark ||
      before.option !== shown.option
    ) {
      this.tell();
    }
  }

  get overlay(): PlanOverlay | null {
    return this.isActive ? this.desk!.layer : null;
  }

  /** Who is on a floor, for its button. */
  names(floorId: string): readonly string[] {
    return this.isActive ? this.desk!.names(floorId) : [];
  }

  renderChip(): TemplateResult | typeof nothing {
    const { shown, hass, count } = this;
    if (!shown || shown.option === "hidden" || !hass) return nothing;
    if (!shown.plan.floors.some((f) => f.rooms.length > 0)) return nothing;
    const label = t("people.open");
    return html`<button
      type="button"
      class="heat-chip people-chip"
      title=${`${label}: ${t("people.home", { count })}`}
      aria-label=${`${label}: ${t("people.home", { count })}`}
      aria-pressed=${this.isWindowOpen}
      @click=${() => (this.isWindowOpen ? this.close() : this.open())}
    >
      ${iconPath(mdiAccountGroup)}${count || nothing}
    </button>`;
  }

  renderPanel(): TemplateResult | typeof nothing {
    return this.isWindowOpen ? html`<div class="side">${this.desk!.window}</div>` : nothing;
  }
}
