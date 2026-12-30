/** Shows a plan in 2D or 3D, and remembers the choice on this device. For card and page. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import { weatherEntity } from "../core/weather.ts";
import { showMoreInfo } from "../data/actions.ts";
import { problemName, stateText } from "../data/names.ts";
import { iconPath } from "../ui/icons.ts";
import { weatherIcon } from "../ui/weather-icons.ts";
import { classMap } from "lit/directives/class-map.js";
import { styleMap } from "lit/directives/style-map.js";
import type { CameraAngles } from "../core/camera.ts";
import { alarmOf } from "../core/alarm.ts";
import type { EnergyOption } from "../core/energy.ts";
import type { HeatOption } from "../core/heat.ts";
import type { PeopleOption } from "../core/people-option.ts";
import type { PresetOption } from "../core/presets.ts";
import { findPlace } from "../core/floor-geometry.ts";
import { domainOf, isActive, problemOf, watchedEntities } from "../core/device-state.ts";
import { chooseView, type ViewKind, type ViewOption } from "../core/view-choice.ts";
import { isDark as showsNight } from "../core/sun.ts";
import { paintOf, themeNow, type Paint } from "../core/themes.ts";
import {
  DAYTIMES,
  type Daytime,
  type Floor,
  type Plan,
  type Point,
  type ThemeId,
} from "../core/types.ts";
import type { QuarterTurn } from "../core/view.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";
import type { HomeAssistant } from "../data/hass.ts";
import type { Access } from "../data/plan-client.ts";
import { withRights } from "../data/rights.ts";
import { climateEntities } from "../data/room-climate.ts";
import { roomEntities } from "../data/room-entities.ts";
import type { PlanRoom } from "../heat/rooms.ts";
import { t } from "../i18n/index.ts";
import { fixedMenus, menuLook, onMenus } from "../ui/menus.ts";
import { AlarmView } from "./alarm-view.ts";
import { EnergyView } from "./energy-view.ts";
import { mdiHistory, mdiMagnify } from "@mdi/js";
import type { ExoFind } from "../find/index.ts";
import type { ExoNews } from "../news/index.ts";
import { FindView, type FindHost } from "./find-view.ts";
import { HeatView } from "./heat-view.ts";
import type { LayerHost, LayerView } from "./layer-view.ts";
import { MediaView } from "./media-view.ts";
import { PeopleView } from "./people-view.ts";
import { PresetView } from "./preset-view.ts";
import { SecurityView } from "./security-view.ts";
import { WarningView } from "./warning-view.ts";
import { WiringView } from "./wiring-view.ts";
import { readHardware } from "./hardware.ts";
import { stageVars, type ExoPlanView } from "./plan-view.ts";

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
  /** Instead of the light of the plan, for this card only. */
  readonly daytime: Daytime | null;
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
  readonly energy: EnergyOption;
  readonly heatmap: HeatOption;
  readonly people: PeopleOption;
  /** The button for the electrical installation, if the plan has one. */
  readonly showWiring: boolean;
  /** The button for cameras, doors, the alarm and smoke. */
  readonly showSecurity: boolean;
  /** The button for "Where is…?". */
  readonly showSearch: boolean;
  /** The button for "What happened", low batteries and devices that are gone. */
  readonly showNews: boolean;
  /** The weather, with the temperature outside. */
  readonly showWeather: boolean;
  /** What plays has a card on the plan, with its buttons. */
  readonly showPlayerCards: boolean;
  /** The button for presets, the one that this card starts with, or none of them. */
  readonly preset: PresetOption;
  /** A tablet on the wall. What somebody chooses there is not remembered. */
  readonly isKiosk: boolean;
  /** From the preset: instead of the view that somebody at this screen likes. */
  readonly fixedView?: ViewOption | null;
  readonly fixedDaytime?: Daytime | null;
  /** From the preset: a layer that stays on the plan without its window. */
  readonly pinned?: "security" | "wiring" | null;
  /** Rooms and areas that do not open, because somebody may not see what is there. */
  readonly hiddenPlaces?: readonly string[];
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
  private readonly daytimes = new Map<string, Daytime>();
  /** Somebody pressed the button, so the camera flies from above to the side. */
  private pressed = false;

  /** What was drawn the last time. */
  showing: ViewKind = "2d";
  private readonly alarm: AlarmView;
  private readonly energy: EnergyView;
  private readonly heat: HeatView;
  private readonly people: PeopleView;
  private readonly wiring: WiringView;
  private readonly security: SecurityView;
  private readonly warnings: WarningView;
  private readonly media: MediaView;
  private readonly presets: PresetView;
  private readonly find: FindView;
  private readonly news: FindView;
  private newsPeople = true;
  private events: PlanEvents | null = null;
  private stopMenus: (() => void) | null = null;
  private floorId = "";

  /** There is another theme, or another sky, for the night. */
  private followsSun = false;
  /** Day and night do not look the same. */
  private hasDaytimes = false;

  private box: HTMLElement | null = null;
  private readonly sizes = new ResizeObserver(([entry]) => {
    // The panel of a room is beside the plan, or below it on a phone.
    this.box?.classList.toggle("wide", entry!.contentRect.width >= 620);
  });

  constructor(host: ReactiveControllerHost & LitElement) {
    this.host = host;
    const onProblem = (): void => this.say(t("view.reload"));
    this.alarm = new AlarmView(host, onProblem);
    // There is space for one window.
    const makeSpace = (): void => this.events?.onRoom(null);
    this.energy = new EnergyView(host, {
      onFloor: (id) => this.events?.onFloor(id),
      onOpen: () => {
        this.closeAllBut(this.energy);
        makeSpace();
      },
      onProblem,
    });
    this.heat = new HeatView(host, {
      onRoom: (room) => void this.showRoom(room),
      onOpen: () => {
        this.closeAllBut(this.heat);
        makeSpace();
      },
      onProblem,
    });
    this.people = new PeopleView(host, {
      onRoom: (room) => void this.showRoom(room),
      onOpen: () => {
        this.closeAllBut(this.people);
        makeSpace();
      },
      onProblem,
    });
    const layer = (view: () => LayerView): LayerHost => ({
      onPlace: (floorId, at) =>
        void this.showPlaces(floorId, at === null ? null : isPoint(at) ? [at] : at),
      onOpen: () => {
        // The people stay for later: another layer is only drawn instead of them.
        this.people.closeWindow();
        this.closeAllBut(view(), this.people);
        makeSpace();
      },
      onProblem,
    });
    this.wiring = new WiringView(
      host,
      layer(() => this.wiring),
    );
    this.security = new SecurityView(
      host,
      layer(() => this.security),
    );
    this.warnings = new WarningView(host);
    this.media = new MediaView(host);
    this.presets = new PresetView(host, {
      onOpen: () => {
        this.closeAllBut(this.presets);
        makeSpace();
      },
      onProblem,
    });
    const list = (view: () => FindView): FindHost => ({
      onOpen: () => {
        this.closeAllBut(view());
        makeSpace();
      },
      onProblem,
      onPlace: ({ floorId, area }) => void this.showPlaces(floorId, area),
    });
    this.find = new FindView(
      host,
      list(() => this.find),
      {
        id: "find",
        icon: mdiMagnify,
        label: () => t("find.open"),
        load: async () => {
          const { FIND_WINDOW } = await import("../find/index.ts");
          return document.createElement(FIND_WINDOW) as ExoFind;
        },
      },
    );
    this.news = new FindView(
      host,
      list(() => this.news),
      {
        id: "news",
        icon: mdiHistory,
        label: () => t("news.open"),
        load: async () => {
          const { NEWS_WINDOW } = await import("../news/index.ts");
          const window = document.createElement(NEWS_WINDOW) as ExoNews;
          window.withPeople = this.newsPeople;
          return window;
        },
      },
    );
    host.addController(this);
  }

  /** Has to be called first in every rendering: everything else gets what it returns. */
  /** With the preset that counts now, and without what is not for this person. */
  dress(shown: ShownPlan, access: Access): ShownPlan {
    // A preset can put something on the plan that has no button here.
    const dressed = withRights(this.presets.dress(withRights(shown, access)), access);
    return { ...dressed, hiddenPlaces: access.hidden_places };
  }

  /** A small mark for the button of a floor: what the alarm found there, or what it uses. */
  renderMark(shown: Pick<ShownPlan, "plan" | "hass" | "alarm">, floorId: string): unknown {
    const mark = this.alarm.marks(shown.plan, shown.hass, shown.alarm).get(floorId);
    if (mark) return html`<i class="floor-mark">${mark}</i>`;
    if (this.layerView) {
      const count = this.layerView.count(floorId);
      return count > 0 ? html`<i class="floor-mark quiet">${count}</i>` : nothing;
    }
    const watts = this.heat.isActive ? null : this.energy.mark(floorId);
    if (watts) return html`<i class="floor-mark quiet">${watts}</i>`;
    const names = this.energy.isOpen ? [] : this.people.names(floorId);
    return names.length > 0
      ? html`<i class="floor-mark quiet" title=${names.join(", ")}>${names.length}</i>`
      : nothing;
  }

  /** Back to the start, for a tablet that nobody uses. */
  closeWindows(): void {
    this.closeAllBut();
    this.presets.reset();
    this.daytimes.clear();
  }

  private closeAllBut(...open: readonly { close(): void }[]): void {
    const { alarm, energy, heat, people, wiring, security, media, presets, find, news } = this;
    const all = [alarm, energy, heat, people, wiring, security, media, presets, find, news];
    for (const window of all) {
      if (!open.includes(window)) window.close();
    }
  }

  /** The installation or the security view: they have the plan for themselves. */
  private get layerView(): LayerView | null {
    const views = [this.wiring, this.security];
    const open = views.find((v) => v.isWindowOpen);
    if (open) return open;
    // What a preset put there waits while somebody looks at something else.
    const { energy, heat, people } = this;
    if (energy.isOpen || heat.hidesDevices || people.isWindowOpen) return null;
    return views.find((v) => v.isOpen) ?? null;
  }

  /** All lamps of a room off, or on when none is. Returns false without lamps. */
  private turnLights(hass: HomeAssistant, floor: Floor, roomId: string): boolean {
    const room = findPlace(floor, roomId);
    if (!room) return false;
    const lamps = roomEntities(hass, floor, room)
      .map((id) => hass.states[id])
      .filter((e) => e && domainOf(e.entity_id) === "light" && !problemOf(e));
    if (lamps.length === 0) return false;
    const on = lamps.filter((e) => isActive(e));
    const [service, which] = on.length > 0 ? ["turn_off", on] : ["turn_on", lamps];
    hass
      .callService(
        "light",
        service as string,
        {},
        {
          entity_id: (which as typeof lamps).map((e) => e!.entity_id),
        },
      )
      .catch(() => {
        // Home Assistant already shows a message when an action fails.
      });
    this.say(
      t(on.length > 0 ? "room.lights_now_off" : "room.lights_now_on", {
        name: room.name || t("room.no_name"),
      }),
      2500,
    );
    return true;
  }

  private showRoom({ floorId, roomId }: PlanRoom): Promise<void> {
    return this.showPlaces(
      floorId,
      (floor) => floor.rooms.find((r) => r.id === roomId)?.points ?? [],
    );
  }

  /** Without places, only the floor. */
  private async showPlaces(
    floorId: string,
    places: readonly Point[] | ((floor: Floor) => readonly Point[]) | null,
  ): Promise<void> {
    if (floorId !== this.floorId) this.events?.onFloor(floorId);
    // Another floor has to be there before the plan can move to a place on it.
    await this.host.updateComplete;
    const view = this.host.renderRoot.querySelector<ExoPlanView>(
      "exo-floor-planner-view-2d, exo-floor-planner-view-3d",
    );
    await view?.updateComplete;
    if (!places || !view?.floor) return;
    const points = typeof places === "function" ? places(view.floor) : places;
    view.showPlaces(points.map((at) => ({ at })));
  }

  /** Every new state. Numbers that change every second do not draw the plan again. */
  follow(hass: HomeAssistant | undefined): void {
    this.energy.follow(hass);
    this.heat.follow(hass);
    this.people.follow(hass);
    this.wiring.follow(hass);
    this.security.follow(hass);
    this.warnings.follow(hass);
    this.media.follow(hass);
    this.presets.follow(hass);
    this.find.follow(hass);
    this.news.follow(hass);
  }

  hostConnected(): void {
    this.stopMenus = onMenus(() => this.host.requestUpdate());
  }

  private get isModern(): boolean {
    return (fixedMenus(this.host) ?? menuLook()) === "modern";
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
    const weather = weatherEntity(plan?.weather ?? "off", hass?.states ?? null);
    if (weather) groups.push(new Set([weather]));
    const room = findPlace(floor, roomId);
    if (!room || !hass) return groups;
    const ids = roomEntities(hass, floor, room);
    return [...groups, new Set([...ids, ...climateEntities(hass, room, ids)])];
  }

  /** Something is wrong at home, and everybody should see it. */
  isUrgent(plan: Plan | null, hass: HomeAssistant | undefined): boolean {
    const phase = plan?.alarm_entity && hass ? alarmOf(plan.alarm_entity, hass.states).phase : null;
    return phase === "pending" || phase === "triggered" || this.warnings.isDanger;
  }

  hostDisconnected(): void {
    this.stopMenus?.();
    this.sizes.disconnect();
    this.box = null;
    clearTimeout(this.timer);
    this.message = null;
    // The next time it can work again, for example after an update of the browser.
    this.failed = false;
  }

  private wanted({ planId, option, canSwitch, fixedView }: ShownPlan): ViewKind {
    if (this.failed) return "2d";
    if (fixedView) return chooseView(fixedView, null, readHardware);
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
      this.failed = true;
      this.say(t("view.reload"));
    }
  }

  private readonly fail = (): void => {
    this.failed = true;
    this.say(t("view.no_3d"));
  };

  /** A message over the plan that goes away by itself. */
  private say(message: string, ms = 6000 + message.length * 30): void {
    this.message = message;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.message = null;
      this.host.requestUpdate();
    }, ms);
    this.host.requestUpdate();
  }

  private choose(shown: ShownPlan, view: ViewKind): void {
    this.failed = false;
    this.pressed = true;
    if (!this.presets.turn(view)) {
      this.chosen.set(shown.planId, view);
      writeSettings({ view: { ...readSettings().view, [shown.planId]: view } });
    }
    this.host.requestUpdate();
  }

  /** What somebody at this screen chose, or the preset, the card or the plan. */
  private daytime({ planId, plan, daytime, fixedDaytime }: ShownPlan): Daytime {
    if (fixedDaytime) return fixedDaytime;
    const saved = daytime ?? readSettings().daytime?.[planId];
    return this.daytimes.get(planId) ?? DAYTIMES.find((d) => d === saved) ?? plan.daytime;
  }

  private chooseDaytime({ planId, daytime, isKiosk }: ShownPlan, next: Daytime): void {
    if (!this.presets.turnLight(next)) {
      this.daytimes.set(planId, next);
      if (daytime === null && !isKiosk) {
        writeSettings({ daytime: { ...readSettings().daytime, [planId]: next } });
      }
    }
    this.host.requestUpdate();
  }

  /** The theme that is shown now. */
  paint(shown: ShownPlan): Paint {
    const { plan, hass, dark, theme, themeNight } = shown;
    const [day, night] = theme ? [theme, themeNight] : [plan.theme, plan.theme_night];
    const daytime = this.daytime(shown);
    const now = themeNow(day, night, showsNight(daytime, hass?.states));
    const paint = paintOf(now, plan.accent, dark, daytime);
    const before = this.followsSun;
    this.followsSun =
      daytime === "auto" &&
      (night !== null ||
        paint.stage?.nightBack !== undefined ||
        (plan.sunlight && paint.light === "real"));
    // Nobody followed the sun until now, so what is known about it can be hours old.
    if (this.followsSun && !before) queueMicrotask(() => this.host.requestUpdate());
    this.hasDaytimes = night !== null || paint.light !== "even";
    return paint;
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
    const daytime = this.daytime(shown);
    const { alarm, energy, heat, people, wiring, security, warnings, media, presets, find, news } =
      this;
    this.floorId = floor.id;
    this.events = { onRoom, onFloor };
    const vars = stageVars(this.paint(shown));
    const colors = styleMap(vars);
    energy.prepare(hass, {
      plan,
      floor,
      dark: isDark,
      option: shown.energy,
      vars,
    });
    heat.prepare(hass, { plan, floor, dark: isDark, option: shown.heatmap, vars });
    people.prepare(hass, { plan, floor, dark: isDark, option: shown.people, vars });
    wiring.prepare(hass, {
      plan,
      floor,
      dark: isDark,
      isOn: shown.showWiring,
      isPinned: shown.pinned === "wiring",
      vars,
    });
    security.prepare(hass, {
      plan,
      floor,
      dark: isDark,
      isOn: shown.showSecurity,
      isPinned: shown.pinned === "security",
      vars,
    });
    warnings.prepare(hass, plan, shown.alarm);
    find.prepare(hass, plan, shown.showSearch);
    news.prepare(hass, plan, shown.showNews);
    this.newsPeople = shown.people !== "hidden";
    const { layerView } = this;
    const isLayer = layerView !== null;
    const showDevices = shown.showDevices && !energy.hidesDevices && !heat.hidesDevices && !isLayer;
    // The rooms have one colour and one value: the energy waits until the heat map is closed.
    const isHeat = heat.isActive;
    const overlay = layerView?.overlay ?? (isHeat ? null : energy.overlay) ?? people.overlay;
    const roomNotes = isHeat ? heat.roomNotes : isLayer ? null : energy.roomNotes;
    // While somebody looks at something else, the titles next to the buttons are enough.
    const hasCards =
      shown.showPlayerCards && showDevices && !energy.isOpen && !isHeat && !media.isOpen;
    const players = hasCards ? media.cards(hass, floor, isDark) : null;
    const alsoShow = isHeat || isLayer ? null : energy.alsoShow;
    const showNames = shown.showNames || isHeat;
    const select = (event: CustomEvent<{ roomId: string | null }>): void => {
      event.stopPropagation();
      if (shown.hiddenPlaces?.includes(event.detail.roomId ?? "")) return;
      if (event.detail.roomId) {
        alarm.close();
        energy.close();
        heat.closeList();
        people.closeWindow();
        layerView?.close();
        media.close();
        presets.close();
        find.close();
        news.close();
      }
      onRoom(event.detail.roomId);
    };
    const around = {
      onFloor,
      closeOthers: (): void => {
        this.closeAllBut(alarm);
        onRoom(null);
      },
    };
    const openAlarm = (event: CustomEvent<{ entityId: string }>): void => {
      event.stopPropagation();
      around.closeOthers();
      void alarm.open(event.detail.entityId);
    };
    // The colours of the rooms can stay, as when somebody looks at the devices of a room.
    const openMedia = (event: CustomEvent<{ entityId: string }>): void => {
      event.stopPropagation();
      alarm.close();
      energy.close();
      heat.closeList();
      people.closeWindow();
      layerView?.close();
      presets.close();
      find.close();
      news.close();
      onRoom(null);
      media.open(event.detail.entityId);
    };
    // Only where one sees the lamps, or at least the usual plan.
    const lights = (event: CustomEvent<{ roomId: string }>): void => {
      if (hass && showDevices && this.turnLights(hass, floor, event.detail.roomId)) {
        event.preventDefault();
      }
    };
    const pins = [
      ...alarm.pins(plan, hass, shown.alarm),
      ...warnings.pins,
      ...find.pins,
      ...news.pins,
    ];
    const phase = hass && shown.alarm ? alarmOf(shown.alarm, hass.states).phase : null;
    const before = this.showing;
    this.showing = this.kind(shown);
    if (this.showing !== before) {
      // 3D follows more, for example the sun. What it did not follow until now can be hours old.
      queueMicrotask(() => this.host.requestUpdate());
    }
    return html`<div
      class=${classMap({ "plan-view": true, modern: this.isModern, warns: phase === "triggered" || warnings.isDanger })}
      @alarm-opened=${openAlarm}
      @media-opened=${openMedia}
    >
      <div class="plan-and-legend">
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
                .daytime=${daytime}
                .selectedRoom=${roomId}
                .rotation=${rotation}
                .flyIn=${this.pressed}
                .showRoomNames=${showNames}
                .showDevices=${showDevices}
                .wholeGarden=${shown.wholeGarden}
                .pins=${pins}
                .overlay=${overlay}
                .players=${players}
                .roomNotes=${roomNotes}
                .tints=${heat.tints}
                .alsoShow=${alsoShow}
                .startAngles=${shown.camera}
                .solarWatts=${shown.energy === "hidden" ? null : energy.solarWatts}
                .withOptions=${shown.viewOptions}
                .withDaytime=${this.hasDaytimes}
                @daytime-chosen=${(event: CustomEvent<Daytime>) =>
                  this.chooseDaytime(shown, event.detail)}
                @room-selected=${select}
                @room-double-tapped=${lights}
                @floor-wanted=${({ detail }: CustomEvent<string>) => onFloor(detail)}
                @view-failed=${this.fail}
              ></exo-floor-planner-view-3d>`
            : html`<exo-floor-planner-view-2d
                .scrollPage=${scrollPage}
                .hass=${hass}
                .plan=${plan}
                .floor=${floor}
                .dark=${isDark}
                .theme=${theme}
                .accent=${plan.accent}
                .daytime=${daytime}
                .selectedRoom=${roomId}
                .rotation=${rotation}
                .showRoomNames=${showNames}
                .showDevices=${showDevices}
                .wholeGarden=${shown.wholeGarden}
                .pins=${pins}
                .overlay=${overlay}
                .players=${players}
                .roomNotes=${roomNotes}
                .tints=${heat.tints}
                .alsoShow=${alsoShow}
                @room-selected=${select}
                @room-double-tapped=${lights}
              ></exo-floor-planner-view-2d>`
        }${heat.renderLegend()}
        <div class="above" style=${colors}>
          <div class="chips">
            ${hass && shown.alarm ? alarm.renderChip(plan, floor.id, hass, shown.alarm, around) : nothing}
            ${energy.renderChip()} ${heat.renderChip()} ${people.renderChip()}
            ${wiring.renderChip()} ${security.renderChip()} ${presets.renderChip()}
            ${find.renderChip()} ${news.renderChip()}
            ${shown.showWeather && hass ? weatherChip(this.host, hass, plan.weather) : nothing}
          </div>
          ${warnings.render(floor.id, (id, places) => void this.showPlaces(id, places))}
        </div>
      </div>
      ${hass ? alarm.renderPanel(plan, floor.id, hass, isDark, colors, around) : nothing}
      ${energy.renderPanel()} ${heat.renderPanel()} ${people.renderPanel()}
      ${layerView?.renderPanel() ?? nothing} ${presets.renderPanel(isDark, colors)}
      ${find.renderPanel(isDark, colors)} ${news.renderPanel(isDark, colors)}
      ${media.renderPanel(isDark, colors, shown.showPlayerCards && shown.showDevices ? floor : null)}
      ${
        shown.roomPanel &&
        !alarm.isOpen &&
        !energy.isOpen &&
        !heat.isListOpen &&
        !people.isWindowOpen &&
        !layerView?.isWindowOpen &&
        !media.isOpen &&
        !presets.isOpen &&
        !find.isOpen &&
        !news.isOpen &&
        findPlace(floor, roomId)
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

/** One look is enough. A tap opens the forecast of Home Assistant. */
function weatherChip(
  host: HTMLElement,
  hass: HomeAssistant,
  choice: string,
): TemplateResult | typeof nothing {
  const id = weatherEntity(choice, hass.states);
  const state = id ? hass.states[id] : undefined;
  if (!id || !state) return nothing;
  const { temperature, temperature_unit: unit } = state.attributes;
  const degrees =
    typeof temperature === "number"
      ? `${Math.round(temperature)} ${typeof unit === "string" ? unit : "°"}`
      : null;
  const problem = problemOf(state);
  const words = [problem ? problemName(problem) : stateText(hass, state), degrees];
  const label = `${t("weather.title")}: ${words.filter((w) => w !== null).join(", ")}`;
  return html`<button
    type="button"
    class="heat-chip people-chip weather-chip"
    title=${label}
    aria-label=${label}
    @click=${() => showMoreInfo(host, id)}
  >
    ${iconPath(weatherIcon(state.state))}${degrees ? html`<span>${degrees}</span>` : nothing}
  </button>`;
}

const isPoint = (at: Point | readonly Point[]): at is Point => typeof at[0] === "number";
