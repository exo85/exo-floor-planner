import { LitElement, css, html, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { t } from "../i18n/editor.ts";
import { Menus, inheritMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { icon } from "./icons.ts";

/**
 * A window on top of the editor. Open as long as it is in the page. The cursor goes to what has
 * the attribute `autofocus`.
 * @fires dialog-closed when the user closes it
 */
export class ExoDialog extends LitElement {
  protected readonly menus = new Menus(this);
  @property() heading = "";

  protected override firstUpdated(): void {
    this.renderRoot.querySelector("dialog")!.showModal();
    void this.focusFirst();
  }

  /** The browser does this as well, but only for what is drawn already. A list is not. */
  private async focusFirst(): Promise<void> {
    const first = this.querySelector<HTMLElement & Partial<LitElement>>("[autofocus]");
    await first?.updateComplete;
    first?.focus();
  }

  private onClose(): void {
    this.dispatchEvent(new CustomEvent("dialog-closed"));
  }

  private onClick(event: MouseEvent): void {
    const dialog = event.currentTarget as HTMLDialogElement;
    if (event.target === dialog) dialog.close();
  }

  override render(): TemplateResult {
    return html`<dialog aria-labelledby="heading" @close=${this.onClose} @click=${this.onClick}>
      <div class="box">
        <header>
          <h2 id="heading">${this.heading}</h2>
          <button
            type="button"
            class="icon-button"
            aria-label=${t("editor.hide_panel")}
            @click=${() => this.renderRoot.querySelector("dialog")!.close()}
          >
            ${icon("close")}
          </button>
        </header>
        <slot></slot>
      </div>
    </dialog>`;
  }

  static override styles = [
    planColors,
    iconButtons,
    css`
      dialog {
        width: min(560px, calc(100vw - 32px));
        max-height: min(720px, calc(100vh - 32px));
        padding: 0;
        border: none;
        border-radius: 24px;
        background: var(--ph-surface);
        color: var(--ph-text);
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
      }
      dialog::backdrop {
        background: rgba(0, 0, 0, 0.5);
      }
      .box {
        padding: 8px 24px 24px;
      }
      header {
        display: flex;
        align-items: center;
        margin-right: -12px;
      }
      h2 {
        flex: 1;
        margin: 0;
        font-size: 20px;
        font-weight: 500;
      }
    `,
    inheritMenus,
  ];
}
