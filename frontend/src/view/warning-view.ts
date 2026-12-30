/** A banner on every plan: smoke, gas and water at once, and open windows when it matters. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import { mdiFire, mdiGasCylinder, mdiWaterAlert, mdiWindowOpenVariant } from "@mdi/js";
import { locate } from "../core/locate.ts";
import type { Danger } from "../core/security.ts";
import type { Plan } from "../core/types.ts";
import { dangersOf, openWays, whyClose, type OpenWay, type WhyClose } from "../core/warnings.ts";
import { areaOf } from "../data/entities.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import { t } from "../i18n/index.ts";
import { icon, iconPath } from "../ui/icons.ts";
import type { Pin } from "./plan-view.ts";

const ICON: Readonly<Record<Danger, string>> = {
  smoke: mdiFire,
  gas: mdiGasCylinder,
  water: mdiWaterAlert,
};
/** A large home changes many times per second. This often is enough to look at all of it. */
const EVERY = 250;
/** So many names fit. */
const NAMES = 2;

interface Banner {
  /** Changes when there is something new to tell. */
  readonly key: string;
  readonly icon: string;
  readonly title: string;
  readonly text: string;
  readonly ids: readonly string[];
  readonly isDanger: boolean;
}

export class WarningView implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private hass?: HomeAssistant;
  private plan: Plan | null = null;
  private withAlarm: string | null = null;
  private banners: readonly Banner[] = [];
  /** Somebody has read them. They come back when there is something new. */
  private readonly read = new Set<string>();
  /** Whose places are on the plan. Danger always is. */
  private shown: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(host: ReactiveControllerHost & LitElement) {
    this.host = host;
    host.addController(this);
  }

  hostDisconnected(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.shown = null;
  }

  /** Every new state of the home comes here. The plan is only drawn when a banner changes. */
  follow(hass: HomeAssistant | undefined): void {
    if (!hass || this.hass?.states === hass.states) return;
    this.hass = hass;
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      const before = this.keys;
      this.find();
      if (this.keys !== before) this.host.requestUpdate();
    }, EVERY);
  }

  /** Has to be called first in every rendering of the plan. */
  prepare(hass: HomeAssistant | undefined, plan: Plan, alarm: string | null): void {
    // The plan is drawn with older states than the ones that came to `follow`.
    this.hass ??= hass;
    if (plan === this.plan && alarm === this.withAlarm) return;
    this.plan = plan;
    this.withAlarm = alarm;
    this.find();
  }

  private get keys(): string {
    return this.banners.map((b) => b.key).join("|");
  }

  private find(): void {
    const { hass, plan } = this;
    this.banners = hass && plan ? [...this.dangers(hass, plan), ...this.windows(hass, plan)] : [];
    const keys = new Set(this.banners.map((b) => b.key));
    for (const key of this.read) if (!keys.has(key)) this.read.delete(key);
    if (this.shown && !keys.has(this.shown)) this.shown = null;
  }

  private dangers(hass: HomeAssistant, plan: Plan): Banner[] {
    const all = dangersOf(plan, hass.states);
    return [...new Set(all.map((d) => d.kind))].map((kind) => {
      const ids = all.filter((d) => d.kind === kind).map((d) => d.entityId);
      return {
        key: `${kind}:${ids.join()}`,
        icon: ICON[kind],
        title: t(`warning.${kind}`),
        text: namesOf(hass, ids),
        ids,
        isDanger: true,
      };
    });
  }

  private windows(hass: HomeAssistant, plan: Plan): Banner[] {
    if (plan.warn_open === "never") return [];
    const why: WhyClose | null =
      whyClose(hass.states, this.withAlarm) ?? (plan.warn_open === "always" ? "always" : null);
    if (!why) return [];
    const ways = openWays(plan, hass.states, why);
    if (ways.length === 0) return [];
    const ids = ways.map((w) => w.entityId);
    return [
      {
        key: `${why}:${ids.join()}`,
        icon: mdiWindowOpenVariant,
        title: t(`warning.${why}`),
        text: [say(hass, ways, true), say(hass, ways, false)].filter(Boolean).join(", "),
        ids,
        isDanger: false,
      },
    ];
  }

  private get visible(): readonly Banner[] {
    return this.banners.filter((b) => !this.read.has(b.key));
  }

  /** The whole plan should warn, so that one sees it from the other side of the room. */
  get isDanger(): boolean {
    return this.visible.some((b) => b.isDanger);
  }

  private pinsOf(banner: Banner): Pin[] {
    const { hass, plan } = this;
    if (!hass || !plan) return [];
    return banner.ids.flatMap((id) => {
      const spot = locate(plan, id, areaOf(hass, id));
      return spot ? [{ id: `warning-${id}`, ...spot, text: "", label: entityName(hass, id) }] : [];
    });
  }

  /** Rings around what is wrong. */
  get pins(): readonly Pin[] {
    return this.visible
      .filter((b) => b.isDanger || b.key === this.shown)
      .flatMap((b) => this.pinsOf(b));
  }

  render(
    floorId: string,
    show: (floorId: string, places: readonly Pin["at"][]) => void,
  ): TemplateResult | typeof nothing {
    const { visible } = this;
    if (visible.length === 0) return nothing;
    return html`<div class="warnings">
      ${visible.map((banner) => {
        const pins = this.pinsOf(banner);
        return html`<div
          class=${banner.isDanger ? "warning danger" : "warning"}
          role=${banner.isDanger ? "alert" : "status"}
        >
          ${iconPath(banner.icon)}
          <span><b>${banner.title}</b> ${banner.text}</span>
          ${
            pins.length > 0
              ? html`<button
                  type="button"
                  class="show"
                  @click=${() => {
                    this.shown = banner.key;
                    this.host.requestUpdate();
                    // This floor first, and then the one of the first place.
                    const floor = pins.some((p) => p.floorId === floorId)
                      ? floorId
                      : pins[0]!.floorId;
                    show(
                      floor,
                      pins.filter((p) => p.floorId === floor).map((p) => p.at),
                    );
                  }}
                >
                  ${t("warning.show")}
                </button>`
              : nothing
          }
          <button
            type="button"
            class="close"
            title=${t("warning.close")}
            aria-label=${t("warning.close")}
            @click=${() => {
              this.read.add(banner.key);
              this.host.requestUpdate();
            }}
          >
            ${icon("close")}
          </button>
        </div>`;
      })}
    </div>`;
  }
}

function namesOf(hass: HomeAssistant, ids: readonly string[]): string {
  const names = ids.slice(0, NAMES).map((id) => entityName(hass, id));
  const count = ids.length - names.length;
  return count > 0 ? t("warning.more", { names: names.join(", "), count }) : names.join(", ");
}

/** "Kitchen window is open" */
function say(hass: HomeAssistant, ways: readonly OpenWay[], isOpen: boolean): string {
  const ids = ways.filter((w) => w.isOpen === isOpen).map((w) => w.entityId);
  if (ids.length === 0) return "";
  const names = namesOf(hass, ids);
  if (ids.length === 1) {
    return t(isOpen ? "warning.is_open" : "warning.is_unlocked", { name: names });
  }
  return t(isOpen ? "warning.are_open" : "warning.are_unlocked", { names });
}
