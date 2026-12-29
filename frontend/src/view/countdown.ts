import { LitElement, html, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";

/** The seconds until a time. Only this small text is drawn every second, not the plan. */
export class ExoCountdown extends LitElement {
  /** Milliseconds, like `Date.now()`. */
  @property({ attribute: false }) until = 0;

  private timer: ReturnType<typeof setTimeout> | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.timer);
  }

  protected override updated(): void {
    clearTimeout(this.timer);
    const left = this.until - Date.now();
    // At the next full second, so that two of them always show the same.
    if (left > 0) this.timer = setTimeout(() => this.requestUpdate(), (left % 1000) + 5);
  }

  override render(): TemplateResult {
    // A clock that is a little wrong must not show "-3 s".
    const seconds = Math.max(0, Math.ceil((this.until - Date.now()) / 1000));
    return html`${seconds} s`;
  }
}
