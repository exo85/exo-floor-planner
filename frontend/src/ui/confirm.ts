/** A question before something risky, like opening a lock. */
import { t } from "../i18n/index.ts";

export interface ConfirmOptions {
  readonly title: string;
  readonly text: string;
  readonly confirm: string;
  readonly danger?: boolean;
  /** A second tap that comes right away must not answer: for locks, gates and alarms. */
  readonly careful?: boolean;
}

/** People tap twice when they are in a hurry. */
const CAREFUL_MS = 500;

const STYLE = `
  dialog {
    max-width: min(400px, calc(100vw - 48px));
    padding: 24px;
    border: none;
    border-radius: 24px;
    background: var(--card-background-color, #fff);
    color: var(--primary-text-color, #212121);
    font: 14px/1.5 var(--ha-font-family-body, Roboto, system-ui, sans-serif);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
  }
  dialog::backdrop { background: rgba(0, 0, 0, 0.5); }
  h2 { margin: 0 0 8px; font-size: 20px; font-weight: 500; }
  p { margin: 0 0 24px; color: var(--secondary-text-color, #727272); white-space: pre-line; }
  div { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  button {
    min-height: 44px;
    padding: 0 20px;
    border: none;
    border-radius: 22px;
    background: none;
    color: var(--ph-own-accent, var(--primary-color, #009ac7));
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }
  button:focus-visible { outline: 2px solid var(--ph-own-accent, var(--primary-color, #009ac7)); outline-offset: 2px; }
  button.main { background: var(--ph-own-accent, var(--primary-color, #009ac7)); color: var(--ph-own-on-accent, var(--text-primary-color, #fff)); }
  button.danger { background: var(--error-color, #db4437); color: #fff; }
`;

/** Shows the question and returns the answer. Escape means no. */
export function confirm(options: ConfirmOptions): Promise<boolean> {
  return choose({
    title: options.title,
    text: options.text,
    choices: [{ value: "yes", label: options.confirm, style: options.danger ? "danger" : "main" }],
    careful: options.careful ?? false,
  }).then((answer) => answer === "yes");
}

export interface Choice<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly style?: "main" | "danger" | "plain";
}

/** Shows a question with several answers. Returns null when it was cancelled. */
export function choose<T extends string>(options: {
  readonly title: string;
  readonly text: string;
  readonly choices: readonly Choice<T>[];
  readonly careful?: boolean;
}): Promise<T | null> {
  // An own element with a shadow root, so the page's styles and ours do not mix.
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLE;
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby", "title");
  const title = document.createElement("h2");
  title.id = "title";
  title.textContent = options.title;
  const text = document.createElement("p");
  text.textContent = options.text;
  const buttons = document.createElement("div");
  dialog.append(title, text, buttons);
  root.append(style, dialog);

  return new Promise((resolve) => {
    let answer: T | null = null;
    const opened = performance.now();
    // The keyboard has no `detail`. Nobody presses Enter by accident on another button.
    const tooEarly = (event: MouseEvent): boolean =>
      options.careful === true && event.detail > 0 && performance.now() - opened < CAREFUL_MS;
    const add = (label: string, value: T | null, look: string): void => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.className = look;
      button.addEventListener("click", (event) => {
        if (value !== null && tooEarly(event)) return;
        answer = value;
        dialog.close();
      });
      buttons.append(button);
    };
    add(t("confirm.no"), null, "plain");
    for (const choice of options.choices) add(choice.label, choice.value, choice.style ?? "plain");
    dialog.addEventListener("close", () => {
      host.remove();
      resolve(answer);
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog && !tooEarly(event)) dialog.close();
    });
    document.body.append(host);
    dialog.showModal();
  });
}
