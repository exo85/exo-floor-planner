import type { LitElement, ReactiveController } from "lit";
import type { HomeAssistant } from "../data/hass.ts";
import { inLanguage, isReady, language, onLanguage, speak } from "../i18n/language.ts";

/** Keeps a card or a page in the language of Home Assistant, or in the chosen one. */
export class Speech implements ReactiveController {
  private readonly host: LitElement;
  /** Looks at Home Assistant again, because the texts are there or another language was chosen. */
  private readonly again: () => void;
  private stop: (() => void) | null = null;
  private asked: string | null | undefined;

  constructor(host: LitElement, again: () => void) {
    this.host = host;
    this.again = again;
    host.addController(this);
  }

  hostConnected(): void {
    this.stop = onLanguage(this.again);
  }

  hostDisconnected(): void {
    this.stop?.();
    this.stop = null;
  }

  /** Nothing until the first texts are there, so that nobody sees English for a moment. */
  follow(hass: HomeAssistant | undefined): HomeAssistant | undefined {
    if (!hass) return undefined;
    const code = hass.language ?? null;
    if (this.asked !== code) {
      this.asked = code;
      void speak(hass.language).then(this.again);
    }
    if (!isReady(hass.language)) return undefined;
    this.host.lang = language();
    return inLanguage(hass);
  }
}
