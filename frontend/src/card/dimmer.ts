/** Makes the card darker at night, while nobody touches it. */
import { html, nothing, type ReactiveController, type ReactiveControllerHost } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { styleMap } from "lit/directives/style-map.js";
import type { TemplateResult } from "lit";
import { isNight } from "../core/night.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { minutesAtHome } from "../data/home-time.ts";
import type { ExoCardConfig } from "./config.ts";

/** Bright for so long after a touch. */
const AWAKE_MS = 60_000;
/** How often it looks at the clock. */
const LOOK_MS = 5_000;
/** The touch that makes it bright must not also press what is below the finger. */
const AFTER_TOUCH_MS = 350;

export class Dimmer implements ReactiveController {
  private readonly host: ReactiveControllerHost;
  /** The newest states, whether something is wrong at home, and the settings. */
  private readonly now: () => {
    readonly hass: HomeAssistant | undefined;
    readonly config: ExoCardConfig | undefined;
    readonly isUrgent: boolean;
  };
  private touched = Date.now();
  private isDark = false;
  private isWaking = false;
  private clock: ReturnType<typeof setInterval> | undefined;
  private waking: ReturnType<typeof setTimeout> | undefined;

  constructor(host: ReactiveControllerHost, now: Dimmer["now"]) {
    this.host = host;
    this.now = now;
    host.addController(this);
  }

  hostConnected(): void {
    this.touched = Date.now();
    this.look();
  }

  hostDisconnected(): void {
    clearInterval(this.clock);
    clearTimeout(this.waking);
    this.clock = undefined;
    this.isWaking = false;
  }

  hostUpdated(): void {
    // An alarm must not wait for the clock.
    this.look();
  }

  touch(): void {
    this.touched = Date.now();
    this.look();
  }

  private get strength(): number {
    const { config } = this.now();
    return config?.kiosk ? (config.night_dimming ?? 0) : 0;
  }

  private look(): void {
    const { hass, config, isUrgent } = this.now();
    const isUsed = this.strength > 0;
    if (isUsed) this.clock ??= setInterval(() => this.look(), LOOK_MS);
    else {
      clearInterval(this.clock);
      this.clock = undefined;
    }
    const isDark =
      isUsed &&
      hass !== undefined &&
      !isUrgent &&
      Date.now() - this.touched >= AWAKE_MS &&
      isNight({ from: config?.night_from, to: config?.night_to }, minutesAtHome(hass), hass.states);
    if (isDark === this.isDark) return;
    this.isDark = isDark;
    this.host.requestUpdate();
  }

  private readonly wake = (): void => {
    clearTimeout(this.waking);
    this.isWaking = true;
    this.touch();
    this.host.requestUpdate();
  };

  private readonly awake = (): void => {
    clearTimeout(this.waking);
    this.waking = setTimeout(() => {
      this.isWaking = false;
      this.host.requestUpdate();
    }, AFTER_TOUCH_MS);
  };

  render(): TemplateResult | typeof nothing {
    if (this.strength === 0) return nothing;
    const { isDark, isWaking } = this;
    return html`<div
      class=${classMap({ night: true, dark: isDark, waking: isWaking })}
      style=${styleMap({ "--night": String(this.strength / 100) })}
      @pointerdown=${this.wake}
      @pointerup=${this.awake}
      @pointercancel=${this.awake}
    ></div>`;
  }
}
