import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import {
  mdiAlertOctagon,
  mdiBackspaceOutline,
  mdiCloseOctagonOutline,
  mdiHomeImportOutline,
  mdiShieldCheck,
  mdiShieldOffOutline,
  mdiStopCircleOutline,
} from "@mdi/js";
import {
  alarmEvents,
  alarmOf,
  armService,
  couldNotArm,
  isSameTime,
  stepsOf,
  timeOfWay,
  type Alarm,
  type AlarmEvent,
  type AlarmEventKind,
  type AlarmMode,
  type PastState,
  type Step,
  withLive,
} from "../core/alarm.ts";
import { isActive, problemOf } from "../core/device-state.ts";
import { callAlarm } from "../data/actions.ts";
import {
  isAlarmo,
  loadAlarmo,
  loadPast,
  loadWho,
  sensorsAmong,
  type Alarmo,
  type Watched,
} from "../data/alarm.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName, problemName } from "../data/names.ts";
import { toApiError } from "../data/plan-client.ts";
import { t } from "../i18n/alarm.ts";
import { t as text } from "../i18n/index.ts";
import { icon, iconPath } from "../ui/icons.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";

const DAY = 24 * 60 * 60 * 1000;
/** Home Assistant keeps ten days, if nobody changed that. */
const FIRST_DAYS = 7;
/** Home Assistant writes the history to the disk every five seconds. */
const RECORDED_MS = 7000;

const ICON: Readonly<Record<AlarmEventKind, string>> = {
  armed: mdiShieldCheck,
  disarmed: mdiShieldOffOutline,
  failed: mdiCloseOctagonOutline,
  stopped: mdiStopCircleOutline,
  entered: mdiHomeImportOutline,
  alarm: mdiAlertOctagon,
};

/** What somebody is about to do, while the code is asked for. */
interface Wish {
  readonly mode: AlarmMode | null;
  /** What is open does not matter. Only Alarmo can do that. */
  readonly force: boolean;
}

/** Places to show on the plan. With numbers, they are the way through the home. */
export interface Way {
  readonly places: readonly { readonly entityId: string; readonly text: string }[];
  /** False when only a step was added. Then nobody wants to go back to the first floor. */
  readonly isNew: boolean;
}

/**
 * Everything about an alarm: arm, disarm, what is open, and what happened.
 *
 * @fires alarm-closed
 * @fires alarm-way with a `Way`, or null to take it away
 * @fires alarm-watches with `string[]`: entities that change what is shown here
 */
export class ExoAlarmPanel extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) entityId = "";
  @property({ type: Boolean, reflect: true }) dark = false;
  /** The floor of an entity. Empty when there is only one, and null when it is not on the plan. */
  @property({ attribute: false }) floorOf: (entityId: string) => string | null = () => "";
  /** All entities on the plan. */
  @property({ attribute: false }) placed: () => readonly string[] = () => [];

  /** The zone that is shown. At first the one that was opened. */
  @state() private zone = "";
  @state() private alarmo: Alarmo | null = null;
  /** Null until it is known. */
  @state() private watched: Watched | null = null;
  @state() private wish: Wish | null = null;
  @state() private code = "";
  @state() private sending = false;
  @state() private message: string | null = null;
  @state() private events: readonly AlarmEvent[] | null = null;
  @state() private problem: string | null = null;
  @state() private days = FIRST_DAYS;
  /** The alarm whose way is shown, by its time. */
  @state() private openEvent: number | null = null;
  @state() private steps: readonly Step[] | null = null;

  private past: readonly PastState[] = [];
  /** What sensors noticed around the alarm whose way is shown. */
  private noticed: Readonly<Record<string, readonly PastState[]>> = {};
  /** What changed while this window is open. The history on the disk is a few seconds late. */
  private live = new Map<string, PastState[]>();
  private reload: ReturnType<typeof setTimeout> | undefined;
  private who: (at: number) => string | null = () => null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Something is wrong now. That is more important than the old events below. */
  private toTop = false;
  /** Counts up, so that an old answer does not replace a new one. */
  private turn = 0;

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.timer);
    clearTimeout(this.reload);
    // A code must not stay anywhere.
    this.code = "";
    this.wish = null;
    this.turn++;
  }

  private get alarm(): Alarm {
    return alarmOf(this.zone, this.hass.states);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("entityId")) {
      this.showZone(this.entityId);
      return;
    }
    if (!changed.has("hass")) return;
    const { states } = this.hass;
    const old = changed.get("hass")?.states;
    const sensors = this.follow(this.watched?.sensors ?? [], old);
    const before = old?.[this.zone];
    if (states[this.zone] && this.follow([this.zone], old)) {
      this.tellEvents();
      // Only the logbook knows who it was, when nobody typed a code.
      clearTimeout(this.reload);
      this.reload = setTimeout(() => void this.loadHistory(this.days), RECORDED_MS);
      this.message = null;
      if (before && before.state !== states[this.zone]!.state) {
        this.stopAsking();
        if (goesOff(this.alarm)) this.toTop = true;
      }
      this.tellSteps();
    } else if (sensors) this.tellSteps();
  }

  /** Remembers what changed. Returns whether something did. */
  private follow(ids: readonly string[], old: HomeAssistant["states"] | undefined): boolean {
    let isNew = false;
    for (const id of ids) {
      const now = this.hass.states[id];
      if (!now || now === old?.[id]) continue;
      isNew = true;
      // An alarm tells news in its attributes. For a sensor, a new battery level is none.
      const time = id === this.zone ? now.last_updated : now.last_changed;
      const { state, attributes } = now;
      const at = Date.parse(time ?? "") || Date.now();
      this.live.set(id, [...(this.live.get(id) ?? []), { state, attributes, at }]);
    }
    return isNew;
  }

  protected override updated(): void {
    if (!this.toTop) return;
    this.toTop = false;
    this.scrollTop = 0;
  }

  private showZone(entityId: string): void {
    this.turn++;
    this.zone = entityId;
    this.stopAsking();
    this.message = null;
    this.events = null;
    this.watched = null;
    this.live.clear();
    clearTimeout(this.reload);
    this.hideWay();
    void this.loadSensors();
    void this.loadHistory(FIRST_DAYS);
  }

  private async loadSensors(): Promise<void> {
    const { hass, turn, zone } = this;
    const alarmo = await loadAlarmo(hass, zone);
    if (turn !== this.turn) return;
    this.alarmo = alarmo;
    const watched = alarmo?.watched ?? sensorsAmong(hass, this.placed());
    this.watched = watched;
    this.follow(watched.sensors, undefined);
    const zones = alarmo?.zones.map((z) => z.entityId) ?? [];
    const detail = [zone, ...zones, ...watched.sensors];
    this.dispatchEvent(new CustomEvent("alarm-watches", { detail }));
  }

  // -------------------------------------------------------------------------------------
  // History

  private async loadHistory(days: number): Promise<void> {
    const { turn, zone } = this;
    const from = Date.now() - days * DAY;
    this.problem = null;
    try {
      const [past, who] = await Promise.all([
        loadPast(this.hass, [zone], from, null, true),
        loadWho(this.hass, zone, from),
      ]);
      if (turn !== this.turn) return;
      this.days = days;
      this.past = past[zone] ?? [];
      this.who = who;
      this.tellEvents();
    } catch (error) {
      if (turn !== this.turn) return;
      this.events = [];
      this.problem = t("history_failed", { message: toApiError(error).message });
    }
  }

  private tellEvents(): void {
    this.events = alarmEvents(withLive(this.past, this.live.get(this.zone)), this.who);
    // The history knew an earlier start, or something else than what one saw here.
    if (this.openEvent !== null && !this.shownEvent) this.hideWay();
  }

  private get shownEvent(): AlarmEvent | undefined {
    return this.events?.find((e) => this.isOpen(e));
  }

  private isOpen({ at }: AlarmEvent): boolean {
    return this.openEvent !== null && isSameTime(at, this.openEvent);
  }

  private hideWay(): void {
    this.openEvent = null;
    this.steps = null;
    this.dispatchEvent(new CustomEvent("alarm-way", { detail: null }));
  }

  private toggleWay(event: AlarmEvent): void {
    if (this.isOpen(event)) {
      this.hideWay();
      return;
    }
    this.openEvent = event.at;
    this.steps = null;
    this.noticed = {};
    void this.loadSteps();
  }

  private sensorsOf(event: AlarmEvent): string[] {
    return [...new Set([...event.sensors, ...(this.watched?.sensors ?? [])])];
  }

  /** What all sensors of the alarm noticed at that time. */
  private async loadSteps(): Promise<void> {
    clearTimeout(this.timer);
    const { openEvent, shownEvent: event, turn } = this;
    if (!event) return;
    const now = Date.now();
    const { from, to } = timeOfWay(event, this.events!, now);
    let noticed: ExoAlarmPanel["noticed"] = {};
    try {
      noticed = await loadPast(this.hass, this.sensorsOf(event), from, to, false);
    } catch {
      // Without a history, there still is the sensor that the alarm named itself.
    }
    if (openEvent !== this.openEvent || turn !== this.turn) return;
    this.noticed = noticed;
    this.steps ??= [];
    this.tellSteps(true);
    // It still goes on. Something can be so short that only the history knows it.
    if (event.end === null && to === now) {
      this.timer = setTimeout(() => void this.loadSteps(), RECORDED_MS);
    }
  }

  /** Follows the way of an alarm that still goes on. */
  private tellSteps(isFirst = false): void {
    const { shownEvent: event, steps: before } = this;
    if (!event || !before) return;
    const { from, to } = timeOfWay(event, this.events!, Date.now());
    const all = this.sensorsOf(event).map(
      (id) => [id, withLive(this.noticed[id] ?? [], this.live.get(id), from)] as const,
    );
    let steps: readonly Step[] = stepsOf(Object.fromEntries(all), from, to);
    if (steps.length === 0) {
      steps = event.sensors.map((entityId, i) => ({ entityId, at: event.at, number: i + 1 }));
    }
    this.steps = steps;
    const isNew =
      steps.length !== before.length || steps.some((s, i) => s.entityId !== before[i]!.entityId);
    if (isFirst && before.length === 0) this.showWay(steps, true);
    else if (isNew) this.showWay(steps, false);
  }

  private showWay(steps: readonly Step[], isNew: boolean): void {
    const seen = new Set<string>();
    const places = steps.flatMap(({ entityId, number }) => {
      if (seen.has(entityId)) return [];
      seen.add(entityId);
      return [{ entityId, text: String(number) }];
    });
    this.dispatchEvent(new CustomEvent<Way>("alarm-way", { detail: { places, isNew } }));
  }

  private showPlaces(ids: readonly string[]): void {
    this.dispatchEvent(
      new CustomEvent<Way>("alarm-way", {
        detail: { places: ids.map((entityId) => ({ entityId, text: "" })), isNew: true },
      }),
    );
  }

  // -------------------------------------------------------------------------------------
  // Arm and disarm

  private stopAsking(): void {
    this.wish = null;
    this.code = "";
  }

  private want(wish: Wish): void {
    const { alarm } = this;
    this.message = null;
    this.code = "";
    // Alarmo only says that it wants a code when it wants one right now.
    if (alarm.code && (wish.mode === null || alarm.codeToArm)) {
      this.wish = wish;
      void this.updateComplete.then(() =>
        this.renderRoot.querySelector<HTMLElement>("[data-first]")?.focus(),
      );
    } else void this.send(wish, null);
  }

  private async send({ mode, force }: Wish, code: string | null): Promise<void> {
    const { hass, zone } = this;
    const name = entityName(hass, zone);
    const question = code
      ? null
      : mode
        ? {
            title: t("confirm_arm"),
            text: t("confirm_arm_text", { name, mode: text(`alarm.${mode}`) }),
            confirm: t("arm"),
          }
        : {
            title: t("confirm_disarm"),
            text: t("confirm_disarm_text", { name }),
            confirm: t("disarm"),
          };
    const withCode = code ? { code } : {};
    const what =
      force && mode
        ? { domain: "alarmo", service: "arm", data: { mode, force: true, ...withCode } }
        : {
            domain: "alarm_control_panel",
            service: mode ? armService(mode) : "alarm_disarm",
            data: withCode,
          };
    const before = hass.states[zone];
    this.stopAsking();
    this.sending = true;
    try {
      if (!(await callAlarm(hass, zone, what, question))) return;
      // Alarmo does not say so when a code is wrong. But then nothing changes.
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (this.isConnected && this.hass.states[zone] === before) {
        this.message = t("nothing_changed");
      }
    } catch (error) {
      this.message = t("failed", { message: toApiError(error).message });
    } finally {
      this.sending = false;
    }
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  private time(at: number, withDay = false): string {
    return new Date(at).toLocaleString(this.hass.language, {
      hour: "2-digit",
      minute: "2-digit",
      ...(withDay ? { weekday: "short", day: "numeric", month: "short" } : {}),
    });
  }

  private readonly placeOf = (id: string): string => this.floorOf(id) ?? t("way_unknown");
  private readonly nameOf = (id: string): string => entityName(this.hass, id);

  override render(): TemplateResult {
    const { alarm, hass } = this;
    const name = this.nameOf(this.zone);
    return html`<section aria-label=${t("title")}>
      <header>
        <h2>${name}</h2>
        <button
          type="button"
          class="icon-button"
          title=${t("close")}
          aria-label=${t("close")}
          @click=${() => this.dispatchEvent(new CustomEvent("alarm-closed"))}
        >
          ${icon("close")}
        </button>
      </header>
      ${
        // The keypad needs all the space of a phone.
        this.wish
          ? this.renderCode(alarm, this.wish)
          : html`${this.renderNow(alarm)} ${this.renderMore(alarm, hass)}`
      }
    </section>`;
  }

  private renderNow(alarm: Alarm): TemplateResult {
    const zones = this.renderZones();
    const state = this.renderState(alarm);
    const message = this.message ? html`<p class="bad" role="alert">${this.message}</p>` : nothing;
    const buttons = alarm.phase ? this.renderButtons(alarm) : nothing;
    // Whoever set it off by mistake needs the button at once, also on a small card.
    return goesOff(alarm)
      ? html`${message} ${buttons} ${state} ${zones}`
      : html`${zones} ${state} ${message} ${buttons}`;
  }

  private renderMore(alarm: Alarm, hass: HomeAssistant): TemplateResult {
    return html`${alarm.phase === "disarmed" ? this.renderOpen(alarm) : nothing}
    ${
      alarm.bypassed.length > 0
        ? html`<p class="quiet">${t("left_out")}: ${alarm.bypassed.map(this.nameOf).join(", ")}</p>`
        : nothing
    }
    ${this.renderHistory(hass)}`;
  }

  /** Alarmo has a panel for each of its areas. */
  private renderZones(): TemplateResult | typeof nothing {
    const zones = this.alarmo?.zones ?? [];
    if (zones.length < 2) return nothing;
    return html`<div class="zones" role="group" aria-label=${t("zones")}>
      ${zones.map(({ entityId, whole }) => {
        const { phase } = alarmOf(entityId, this.hass.states);
        return html`<button
          type="button"
          aria-pressed=${entityId === this.zone}
          @click=${() => entityId !== this.zone && this.showZone(entityId)}
        >
          <i class=${phase ?? "unknown"}></i>${whole ? t("whole") : this.nameOf(entityId)}
        </button>`;
      })}
    </div>`;
  }

  private renderState(alarm: Alarm): TemplateResult {
    const { phase, mode, sensors, until, since, changedBy } = alarm;
    if (phase === null) {
      return html`<p class="bad">
        ${t("problem", { problem: problemName(alarm.problem ?? "unknown") })}
      </p>`;
    }
    const words =
      phase === "armed" && mode
        ? `${text("alarm.phase.armed")}: ${text(`alarm.${mode}`)}`
        : text(`alarm.phase.${phase}`);
    const when = this.time(since, Date.now() - since > DAY / 2);
    return html`<div class=${`state ${phase}`} role="status">
      <strong>${words}</strong>
      <small>
        ${
          until
            ? html`${t(phase === "arming" ? "leave" : "enter")}:
                <exo-floor-planner-countdown .until=${until}></exo-floor-planner-countdown>`
            : changedBy && !goesOff(alarm)
              ? t("since_by", { time: when, name: changedBy })
              : t("since", { time: when })
        }
      </small>
      ${
        goesOff(alarm) && sensors.length > 0
          ? html`<p>${sensors.map(this.nameOf).join(", ")}</p>
              <button type="button" class="on-color" @click=${() => this.showPlaces(sensors)}>
                ${t("show")}
              </button>`
          : nothing
      }
    </div>`;
  }

  private renderButtons({ phase, modes, mode }: Alarm): TemplateResult {
    const { sending } = this;
    const armButton = (m: AlarmMode, look: string): TemplateResult =>
      html`<button
        type="button"
        class=${look}
        aria-label=${t("arm_now", { mode: text(`alarm.${m}`) })}
        ?disabled=${sending}
        @click=${() => this.want({ mode: m, force: false })}
      >
        ${text(`alarm.${m}`)}
      </button>`;
    if (phase === "disarmed") {
      return html`<h3>${t("arm")}</h3>
        <div class="modes">${modes.map((m) => armButton(m, "mode"))}</div>`;
    }
    const others = phase === "armed" ? modes.filter((m) => m !== mode) : [];
    return html`<button
        type="button"
        class=${phase === "armed" || phase === "arming" ? "main" : "main danger"}
        ?disabled=${sending}
        @click=${() => this.want({ mode: null, force: false })}
      >
        ${t(sending ? "sending" : phase === "armed" || phase === "arming" ? "disarm" : "disarm_now")}
      </button>
      ${
        others.length > 0
          ? html`<details class="others">
              <summary>${t("other_mode")}</summary>
              <div class="modes">${others.map((m) => armButton(m, "mode"))}</div>
            </details>`
          : nothing
      }`;
  }

  private renderCode(alarm: Alarm, wish: Wish): TemplateResult {
    const send = (): void => {
      if (this.code) void this.send(wish, this.code);
    };
    const type = (digit: string): void => {
      this.code += digit;
    };
    const label = t("code_for", {
      what: wish.mode ? `${t("code_arm")}: ${text(`alarm.${wish.mode}`)}` : t("code_disarm"),
    });
    return html`<form
      class="code"
      autocomplete="off"
      @submit=${(event: SubmitEvent) => {
        event.preventDefault();
        send();
      }}
    >
      <label>
        <span>${label}</span>
        <input
          data-first
          type="password"
          inputmode=${alarm.code === "number" ? "none" : "text"}
          autocomplete="one-time-code"
          .value=${live(this.code)}
          @input=${(event: InputEvent) => {
            this.code = (event.target as HTMLInputElement).value;
          }}
        />
      </label>
      ${
        alarm.code === "number"
          ? html`<div class="pad">
              ${["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(
                (d) => html`<button type="button" @click=${() => type(d)}>${d}</button>`,
              )}
              <button
                type="button"
                aria-label=${t("code_delete")}
                title=${t("code_delete")}
                @click=${() => {
                  this.code = this.code.slice(0, -1);
                }}
              >
                ${iconPath(mdiBackspaceOutline)}
              </button>
              <button type="button" @click=${() => type("0")}>0</button>
              <button type="submit" class="ok" ?disabled=${!this.code}>${t("send")}</button>
            </div>`
          : html`<button type="submit" class="main" ?disabled=${!this.code}>${t("send")}</button>`
      }
      <button type="button" class="text" @click=${() => this.stopAsking()}>${t("cancel")}</button>
    </form>`;
  }

  /** What would stop the arming, before somebody tries. And what did stop it. */
  private renderOpen(alarm: Alarm): TemplateResult | typeof nothing {
    const failed = couldNotArm(alarm);
    const { states } = this.hass;
    const doors = this.watched?.doors ?? [];
    const open = failed
      ? alarm.sensors.filter((id) => states[id])
      : doors.filter((id) => isActive(states[id]));
    const silent = doors.filter((id) => problemOf(states[id]) && !open.includes(id));
    const noAnswer =
      silent.length > 0
        ? html`<p class="bad">
            ${t("open_unknown", { names: silent.map(this.nameOf).join(", ") })}
          </p>`
        : nothing;
    if (open.length === 0) {
      if (doors.length === 0 || silent.length > 0) return noAnswer;
      return html`<p class="quiet">${t("open_none")}</p>`;
    }
    const again = failed && isAlarmo(this.hass, this.zone) ? this.lastWanted : null;
    return html`<div class=${failed ? "open failed" : "open"}>
      <h3>${t(failed ? "not_armed" : "open_now")}</h3>
      <ul>
        ${open.map((id) => html`<li>${this.nameOf(id)}</li>`)}
      </ul>
      <div class="row">
        <button type="button" class="text" @click=${() => this.showPlaces(open)}>
          ${t("show")}
        </button>
        ${
          again
            ? html`<button
                type="button"
                class="text"
                title=${t("arm_anyway_help")}
                ?disabled=${this.sending}
                @click=${() => this.want({ mode: again, force: true })}
              >
                ${t("arm_anyway")}: ${text(`alarm.${again}`)}
              </button>`
            : nothing
        }
      </div>
      ${again ? html`<p class="quiet">${t("arm_anyway_help")}</p>` : nothing} ${noAnswer}
    </div>`;
  }

  /** The mode of the last try, from Alarmo itself. */
  private get lastWanted(): AlarmMode | null {
    const { alarm } = this;
    const failed = this.events?.find((e) => e.kind === "failed");
    const mode = alarm.mode ?? failed?.mode ?? null;
    return mode && alarm.modes.includes(mode) ? mode : (alarm.modes[0] ?? null);
  }

  private renderHistory(hass: HomeAssistant): TemplateResult {
    const { events } = this;
    const days = new Map<string, AlarmEvent[]>();
    for (const event of events ?? []) {
      const day = dayName(event.at, hass.language);
      const list = days.get(day);
      if (list) list.push(event);
      else days.set(day, [event]);
    }
    return html`<h3>${t("history")}</h3>
      ${
        events === null
          ? html`<p class="quiet">${t("history_loading")}</p>`
          : this.problem
            ? html`<p class="bad">${this.problem}</p>`
            : events.length === 0
              ? html`<p class="quiet">${t("history_none", { days: this.days })}</p>`
              : nothing
      }
      ${[...days].map(
        ([day, list]) =>
          html`<h4>${day}</h4>
            <ol class="events">
              ${list.map((event) => this.renderEvent(event))}
            </ol>`,
      )}
      ${
        events && !this.problem && this.days < 60
          ? html`<button
              type="button"
              class="text"
              @click=${() => void this.loadHistory(this.days * 3)}
            >
              ${t("history_more")}
            </button>`
          : nothing
      }`;
  }

  private renderEvent(event: AlarmEvent): TemplateResult {
    const { kind, at, end, mode, sensors, by } = event;
    const hasWay = kind === "alarm" || kind === "entered";
    const isOpen = hasWay && this.isOpen(event);
    const names = sensors.map(this.nameOf).join(", ");
    const title =
      kind === "armed" && mode
        ? t("event.armed", { mode: text(`alarm.${mode}`) })
        : kind === "alarm" && names
          ? `${t("event.alarm")}: ${names}`
          : kind === "entered" && end === null
            ? t("event.entering")
            : t(kind === "armed" ? "arm" : `event.${kind}`);
    const more = [
      kind === "failed" && names ? t("event.open", { names }) : null,
      kind === "armed" && names ? t("event.left_out", { names }) : null,
      kind === "entered" && names ? names : null,
      hasWay
        ? end === null
          ? t("event.still")
          : t("event.took", { time: duration(end - at) })
        : null,
      by ? t("event.by", { name: by }) : null,
    ].filter(Boolean);
    return html`<li class=${kind}>
      <i>${iconPath(ICON[kind])}</i>
      <div>
        <span
          ><b>${title}</b><time datetime=${new Date(at).toISOString()}>${this.time(at)}</time></span
        >
        ${more.length > 0 ? html`<small>${more.join(" · ")}</small>` : nothing}
        ${
          hasWay
            ? html`<button
                type="button"
                class="text"
                aria-expanded=${isOpen}
                @click=${() => this.toggleWay(event)}
              >
                ${t(isOpen ? "way_hide" : "way")}
              </button>`
            : nothing
        }
        ${isOpen && this.steps ? this.renderSteps(this.steps) : nothing}
      </div>
    </li>`;
  }

  private renderSteps(steps: readonly Step[]): TemplateResult {
    if (steps.length === 0) return html`<small>${t("way_none")}</small>`;
    return html`<small>${t("way_help")}</small>
      <ol class="steps">
        ${steps.map(
          ({ entityId, at, number }) =>
            html`<li>
              <button type="button" @click=${() => this.focusStep(entityId, number)}>
                <i>${number}</i>
                <span>${this.nameOf(entityId)}<small>${this.placeOf(entityId)}</small></span>
                <time datetime=${new Date(at).toISOString()}>
                  ${new Date(at).toLocaleTimeString(this.hass.language)}
                </time>
              </button>
            </li>`,
        )}
      </ol>`;
  }

  /** The whole way stays there, and the plan goes to this place. */
  private focusStep(entityId: string, number: number): void {
    this.dispatchEvent(
      new CustomEvent("alarm-focus", { detail: { entityId, text: String(number) } }),
    );
  }

  static override styles = [
    planColors,
    iconButtons,
    css`
      :host {
        display: block;
        color: var(--ph-text);
        background: var(--ph-surface);
        font-size: 14px;
        --safe: #2e8b57;
        --wait: #c96f12;
      }
      :host([dark]) {
        --safe: #57c08a;
        --wait: #ffb066;
      }
      section {
        padding: 0 16px 16px;
      }
      header {
        position: sticky;
        top: 0;
        z-index: 1;
        display: flex;
        align-items: center;
        min-height: 52px;
        margin-right: -12px;
        background: var(--ph-surface);
      }
      h2 {
        flex: 1;
        min-width: 0;
        margin: 0;
        overflow: hidden;
        font-size: 18px;
        font-weight: 500;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      h3 {
        margin: 20px 0 8px;
        font-size: 14px;
        font-weight: 500;
      }
      h4 {
        margin: 12px 0 2px;
        font-size: 12px;
        font-weight: 500;
        color: var(--ph-text-2);
      }
      p {
        margin: 8px 0;
        line-height: 1.45;
      }
      button {
        font: inherit;
        color: inherit;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      button[disabled] {
        opacity: 0.5;
        cursor: default;
      }
      .quiet {
        color: var(--ph-text-2);
      }
      .bad {
        color: var(--ph-error);
      }
      .zones {
        display: flex;
        gap: 6px;
        margin-bottom: 8px;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .zones button {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 8px;
        min-height: 44px;
        padding: 0 14px;
        border: 1px solid var(--ph-line);
        border-radius: 22px;
        background: none;
      }
      .zones button[aria-pressed="true"] {
        border-color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-accent);
      }
      .zones i {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: var(--ph-text-2);
      }
      .zones .armed {
        background: var(--safe);
      }
      .zones .arming,
      .zones .pending {
        background: var(--wait);
      }
      .zones .triggered {
        background: var(--ph-error);
      }
      .state {
        padding: 12px 14px;
        border: 1px solid var(--ph-line);
        border-radius: 14px;
      }
      .state strong {
        display: block;
        font-size: 18px;
        font-weight: 500;
      }
      .state small {
        font-size: 13px;
        color: var(--ph-text-2);
      }
      .state p {
        margin: 6px 0 8px;
        font-weight: 500;
      }
      .state.armed {
        border-color: var(--safe);
        box-shadow: inset 0 0 0 1px var(--safe);
      }
      .state.armed strong {
        color: var(--safe);
      }
      .state.arming,
      .state.pending {
        border-color: var(--wait);
        box-shadow: inset 0 0 0 1px var(--wait);
      }
      .state.arming strong,
      .state.pending strong {
        color: var(--wait);
      }
      .state.triggered {
        border-color: var(--ph-error);
        background: var(--ph-error);
        color: #fff;
      }
      .state.triggered small {
        color: #fff;
      }
      .on-color {
        min-height: 44px;
        padding: 0 16px;
        border: 1px solid currentColor;
        border-radius: 22px;
        background: none;
        font-weight: 500;
      }
      .modes {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
        gap: 8px;
      }
      .mode {
        min-height: 48px;
        padding: 0 8px;
        border: 1px solid var(--ph-line);
        border-radius: 12px;
        background: none;
        font-weight: 500;
      }
      header + .main {
        margin-top: 0;
      }
      .main + .state,
      .state + .zones {
        margin-top: 12px;
      }
      .main {
        width: 100%;
        min-height: 48px;
        margin-top: 12px;
        border: none;
        border-radius: 24px;
        background: var(--ph-accent);
        color: var(--ph-own-on-accent, var(--text-primary-color, #fff));
        font-weight: 500;
      }
      .main.danger {
        background: var(--ph-error);
        color: #fff;
      }
      .others {
        margin-top: 8px;
      }
      .others summary {
        display: flex;
        align-items: center;
        min-height: 44px;
        color: var(--ph-accent);
        font-weight: 500;
        cursor: pointer;
      }
      .text {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        margin-inline-start: -10px;
        padding: 0 10px;
        border: none;
        border-radius: 22px;
        background: none;
        color: var(--ph-accent);
        font-weight: 500;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
      }
      .code {
        max-width: 320px;
        margin: 0 auto;
      }
      .code label span {
        display: block;
        margin-bottom: 4px;
        font-size: 13px;
        color: var(--ph-text-2);
      }
      .code input {
        width: 100%;
        height: 48px;
        box-sizing: border-box;
        padding: 0 14px;
        border: 1px solid var(--ph-line);
        border-radius: 12px;
        background: none;
        color: inherit;
        font: inherit;
        font-size: 22px;
        letter-spacing: 0.2em;
      }
      .pad {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        margin: 10px 0;
      }
      .pad button {
        min-height: 48px;
        border: 1px solid var(--ph-line);
        border-radius: 14px;
        background: none;
        font-size: 20px;
      }
      .pad button svg {
        width: 22px;
        height: 22px;
        fill: currentColor;
      }
      .pad .ok {
        border-color: var(--ph-accent);
        background: var(--ph-accent);
        color: var(--ph-own-on-accent, var(--text-primary-color, #fff));
        font-size: 16px;
        font-weight: 500;
      }
      .open ul {
        margin: 0;
        padding-inline-start: 20px;
        line-height: 1.7;
      }
      .open.failed {
        margin-top: 16px;
        padding: 0 14px 6px;
        border: 1px solid var(--wait);
        border-radius: 14px;
      }
      .open.failed h3 {
        margin-top: 12px;
      }
      .events,
      .steps {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .events > li {
        display: flex;
        gap: 12px;
        padding: 8px 0;
        border-bottom: 1px solid var(--ph-line);
      }
      .events > li > i {
        flex: none;
        color: var(--ph-text-2);
      }
      .events > li > i svg {
        width: 22px;
        height: 22px;
        fill: currentColor;
      }
      .events .armed > i {
        color: var(--safe);
      }
      .events .failed > i,
      .events .entered > i {
        color: var(--wait);
      }
      .events .alarm > i,
      .events .alarm b {
        color: var(--ph-error);
      }
      .events > li > div {
        flex: 1;
        min-width: 0;
      }
      .events span {
        display: flex;
        gap: 8px;
        align-items: baseline;
      }
      .events b {
        flex: 1;
        min-width: 0;
        font-weight: 500;
        overflow-wrap: anywhere;
      }
      .events time {
        flex: none;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        color: var(--ph-text-2);
      }
      .events small {
        display: block;
        margin-top: 2px;
        font-size: 12px;
        line-height: 1.45;
        color: var(--ph-text-2);
      }
      .steps {
        margin-top: 6px;
      }
      .steps button {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        min-height: 44px;
        padding: 0;
        border: none;
        background: none;
        text-align: start;
      }
      .steps i {
        display: grid;
        flex: none;
        place-items: center;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: var(--ph-error);
        color: #fff;
        font-size: 13px;
        font-style: normal;
        font-weight: 700;
      }
      .steps span {
        display: block;
        flex: 1;
        min-width: 0;
      }
      .steps small:empty {
        display: none;
      }
      button:focus-visible,
      summary:focus-visible,
      input:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
    `,
    modernMenus,
  ];
}

const goesOff = ({ phase }: Alarm): boolean => phase === "pending" || phase === "triggered";

function dayName(at: number, language: string | undefined): string {
  const start = (time: number): number => new Date(time).setHours(0, 0, 0, 0);
  const days = Math.round((start(Date.now()) - start(at)) / DAY);
  if (days === 0) return t("today");
  if (days === 1) return t("yesterday");
  return new Date(at).toLocaleDateString(language, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/** "45 s", "3 min", "2 h 5 min" */
export function duration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 90) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 90) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
