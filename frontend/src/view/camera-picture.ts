import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/index.ts";
import { ICONS, iconPath } from "../ui/icons.ts";

/** The same as the picture cards of Home Assistant. */
export const CAMERA_EVERY_MS = 10_000;

/** Pictures only come from Home Assistant itself. Nothing is loaded from the internet. */
export function ownPicture(hass: HomeAssistant, picture: unknown): string | null {
  if (typeof picture !== "string") return null;
  if (/^data:image\/(png|jpeg|webp);/.test(picture)) return picture;
  return /^\/(?!\/)/.test(picture) ? (hass.hassUrl?.(picture) ?? picture) : null;
}

/** The newest picture of a camera, about as large as it is needed. */
export function cameraAddress(hass: HomeAssistant, entity: string, pixels: number): string | null {
  const url = ownPicture(hass, hass.states[entity]?.attributes["entity_picture"]);
  if (!url || url.startsWith("data:")) return url;
  const join = url.includes("?") ? "&" : "?";
  return `${url}${join}width=${pixels}&height=${Math.round((pixels * 9) / 16)}&time=${Date.now()}`;
}

/** The newest picture of a camera. It gets a new one now and then, while somebody sees it. */
export class ExoCameraPicture extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) entityId = "";
  /** Pixels that are needed. Smaller pictures are faster. */
  @property({ attribute: false }) pixels = 480;

  @state() private image: HTMLImageElement | null = null;
  @state() private failed = false;

  private onScreen = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Counts up, so that a slow picture does not replace a newer one. */
  private turn = 0;
  private failures = 0;
  private readonly observer = new IntersectionObserver(([entry]) => {
    this.onScreen = entry!.isIntersecting;
    this.check();
  });

  override connectedCallback(): void {
    super.connectedCallback();
    this.observer.observe(this);
    document.addEventListener("visibilitychange", this.check);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.observer.disconnect();
    document.removeEventListener("visibilitychange", this.check);
    this.stop();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    const before = changed.get("entityId");
    if (before === undefined || before === "") return;
    // Another camera must never show the picture of the one before.
    this.image = null;
    this.stop();
    this.check();
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.turn++;
  }

  private readonly check = (): void => {
    if (!this.onScreen || document.hidden) this.stop();
    else if (this.timer === undefined) void this.load();
  };

  private get url(): string | null {
    const { hass, entityId, pixels } = this;
    return hass ? cameraAddress(hass, entityId, pixels) : null;
  }

  private async load(): Promise<void> {
    const turn = ++this.turn;
    // Before the first wait, so that nobody starts a second one.
    this.timer = setTimeout(() => undefined, 0);
    const { url } = this;
    try {
      if (!url) throw new Error("no picture");
      const image = new Image();
      image.alt = "";
      image.draggable = false;
      image.src = url;
      await image.decode();
      if (turn !== this.turn) return;
      this.image = image;
      this.failures = 0;
      this.failed = false;
    } catch {
      if (turn !== this.turn) return;
      // One lost picture is normal. Then the last one stays for a while.
      this.failed = ++this.failures >= 3 || !this.image;
    }
    this.timer = setTimeout(() => void this.load(), CAMERA_EVERY_MS);
  }

  override render(): TemplateResult | typeof nothing {
    if (this.image && !this.failed) return html`${this.image}`;
    return this.failed
      ? html`<span class="none">${iconPath(ICONS.camera)}<b>${t("camera.no_picture")}</b></span>`
      : html`<span class="none"></span>`;
  }

  static override styles = css`
    :host {
      display: block;
      overflow: hidden;
      background: #23272e;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .none {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 100%;
      color: #aeb6c2;
      font-size: 12px;
    }
    .none svg {
      width: 24px;
      height: 24px;
      fill: currentColor;
    }
    .none b {
      font-weight: 400;
    }
  `;
}
