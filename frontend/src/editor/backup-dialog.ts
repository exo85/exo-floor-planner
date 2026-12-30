import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import {
  checkBackup,
  downloadBackup,
  restoreBackup,
  type FoundBackup,
  type PlanInBackup,
} from "../data/backup.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { toApiError } from "../data/plan-client.ts";
import { t } from "../i18n/editor.ts";
import { Menus, inheritMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { button, fieldStyles } from "./fields.ts";

type Step =
  | { readonly kind: "start" }
  | { readonly kind: "busy"; readonly text: string }
  | { readonly kind: "found"; readonly file: File; readonly backup: FoundBackup };

/**
 * Everything in one file, and back. Shows what is in a file before anything changes.
 * @fires dialog-closed when the user closes it
 * @fires backup-restored with `{ ids: string[], missingPictures: number }`
 */
export class ExoBackup extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  /** How many plans there are now. */
  @property({ attribute: false }) count = 0;
  /** Opens this file right away. */
  @property({ attribute: false }) file: File | null = null;
  /** Asked before anything changes, for example about unsaved work. */
  @property({ attribute: false }) mayRestore: () => Promise<boolean> = () => Promise.resolve(true);

  @state() private step: Step = { kind: "start" };
  @state() private problem: string | null = null;
  @state() private chosen: ReadonlySet<string> = new Set();

  protected override firstUpdated(): void {
    if (this.file) void this.look(this.file);
  }

  protected override updated(changed: PropertyValues): void {
    if (changed.has("step" as keyof this)) {
      this.renderRoot.querySelector<HTMLElement>("[data-focus]")?.focus();
    }
  }

  private async download(): Promise<void> {
    this.problem = null;
    try {
      await downloadBackup(this.hass);
    } catch (error) {
      this.problem = t("error.general", { message: toApiError(error).message });
    }
  }

  private async look(file: File): Promise<void> {
    this.problem = null;
    this.step = { kind: "busy", text: t("backup.checking") };
    try {
      const backup = await checkBackup(this.hass, file);
      this.step = { kind: "found", file, backup };
      // What is the same as now does not need a new version.
      this.chosen = new Set(
        backup.plans.filter((p) => !p.problem && !p.existing?.same).map((p) => p.id),
      );
    } catch (error) {
      this.fail(error);
    }
  }

  private fail(error: unknown): void {
    this.step = { kind: "start" };
    this.problem = error instanceof Error ? error.message : toApiError(error).message;
  }

  private async restore(file: File, backup: FoundBackup): Promise<void> {
    const ids = backup.plans.map((p) => p.id).filter((id) => this.chosen.has(id));
    if (!(await this.mayRestore())) return;
    this.step = { kind: "busy", text: t("backup.restoring") };
    try {
      const result = await restoreBackup(this.hass, file, ids);
      this.dispatchEvent(
        new CustomEvent("backup-restored", {
          detail: {
            ids: result.plans.map((p) => p.id),
            missingPictures: result.missing_pictures,
          },
        }),
      );
    } catch (error) {
      this.fail(error);
    }
  }

  private toggle(id: string): void {
    const chosen = new Set(this.chosen);
    if (!chosen.delete(id)) chosen.add(id);
    this.chosen = chosen;
  }

  private time(text: string | null): string {
    const time = new Date(text ?? "");
    if (Number.isNaN(time.getTime())) return "?";
    return time.toLocaleString(this.hass.language, { dateStyle: "medium", timeStyle: "short" });
  }

  override render(): TemplateResult {
    const { step } = this;
    return html`<exo-floor-planner-dialog
      .heading=${t("backup.title")}
      @dialog-closed=${() => this.dispatchEvent(new CustomEvent("dialog-closed"))}
    >
      ${this.problem ? html`<p class="help bad" role="alert">${this.problem}</p>` : nothing}
      ${
        step.kind === "start"
          ? this.renderStart()
          : step.kind === "busy"
            ? html`<p class="busy" role="status">${step.text}</p>`
            : this.renderFound(step.file, step.backup)
      }
    </exo-floor-planner-dialog>`;
  }

  private renderStart(): TemplateResult {
    return html`
      ${
        this.count > 0
          ? html`<p class="help">${t("backup.save_text")}</p>
              <div class="buttons">
                ${button(t("backup.save"), () => void this.download(), { look: "main" })}
              </div>`
          : nothing
      }
      <p class="help">${t("backup.restore_text")}</p>
      <div class="buttons">
        <label class="button">
          ${t("backup.choose")}
          <input
            type="file"
            accept="application/zip,.zip"
            @change=${(event: Event) => {
              const input = event.target as HTMLInputElement;
              const file = input.files?.[0];
              input.value = "";
              if (file) void this.look(file);
            }}
          />
        </label>
      </div>
      <p class="help small">${t("backup.note")}</p>
    `;
  }

  private renderFound(file: File, backup: FoundBackup): TemplateResult {
    return html`
      <p class="help" tabindex="-1" data-focus>
        ${t("backup.from", { time: this.time(backup.created_at) })}
      </p>
      ${backup.plans.length === 0 ? html`<p>${t("backup.empty")}</p>` : nothing}
      <ul>
        ${backup.plans.map((p) => this.renderPlan(p))}
      </ul>
      <div class="buttons end">
        ${button(t("backup.back"), () => {
          this.step = { kind: "start" };
        })}
        ${button(t("backup.restore"), () => void this.restore(file, backup), {
          look: "main",
          disabled: this.chosen.size === 0,
        })}
      </div>
    `;
  }

  private renderPlan(plan: PlanInBackup): TemplateResult {
    const { id, name, existing, problem, floors, rooms, missing_pictures: missing } = plan;
    const what = problem
      ? problem
      : !existing
        ? t("backup.new")
        : existing.same
          ? t("backup.same")
          : t("backup.replaces", { name: existing.name, time: this.time(existing.updated_at) });
    return html`<li>
      <label>
        <input
          type="checkbox"
          .checked=${this.chosen.has(id)}
          ?disabled=${problem !== null}
          @change=${() => this.toggle(id)}
        />
        <span>
          <strong>${name}</strong>
          ${
            problem
              ? nothing
              : html`<small
                  >${t("backup.details", {
                    floors,
                    rooms,
                    time: this.time(plan.updated_at),
                  })}</small
                >`
          }
          <small class=${problem ? "bad" : ""}>${what}</small>
          ${
            missing > 0
              ? html`<small class="bad">${t("backup.missing", { count: missing })}</small>`
              : nothing
          }
        </span>
      </label>
    </li>`;
  }

  static override styles = [
    planColors,
    iconButtons,
    fieldStyles,
    css`
      .busy {
        padding: 32px 0;
        text-align: center;
        color: var(--ph-text-2);
      }
      .bad {
        color: var(--ph-error);
      }
      .buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin: 8px 0 24px;
      }
      .buttons.end {
        justify-content: flex-end;
        margin-bottom: 0;
      }
      .small {
        margin-bottom: 0;
        font-size: 13px;
      }
      label.button {
        position: relative;
        cursor: pointer;
      }
      label.button input {
        position: absolute;
        width: 1px;
        height: 1px;
        opacity: 0;
      }
      label.button:focus-within {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
      [data-focus] {
        outline: none;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li label {
        display: flex;
        gap: 14px;
        padding: 12px 0;
        border-bottom: 1px solid var(--ph-line);
        cursor: pointer;
      }
      li input {
        flex: none;
        width: 20px;
        height: 20px;
        margin: 2px;
        accent-color: var(--ph-accent);
      }
      li strong {
        font-weight: 500;
      }
      li small {
        display: block;
        margin-top: 2px;
        font-size: 13px;
        line-height: 1.4;
        overflow-wrap: anywhere;
        color: var(--ph-text-2);
      }
      li small.bad {
        color: var(--ph-error);
      }
    `,
    inheritMenus,
  ];
}
