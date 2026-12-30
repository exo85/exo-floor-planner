/** What is installed, and where to find help. */
import { css, html, nothing, type TemplateResult } from "lit";
import { SCHEMA_VERSION, type Plan } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t, type EditorTextKey } from "../i18n/editor.ts";

const PROJECT = "https://github.com/exo85/exo-floor-planner";
const LINKS: readonly (readonly [EditorTextKey, string])[] = [
  ["about.help", "#readme"],
  ["about.news", "/blob/main/CHANGELOG.md"],
  ["about.problem", "/issues"],
  ["about.licences", "/blob/main/THIRD_PARTY_NOTICES.md"],
];

/** The three letters of the exo logo. */
const MARK =
  "M213.1 278.3A147 147 0 1 1 213.1 15.7L179.64 55.66A97 97 0 0 0 52.77 124L218.52 124L218.52 170L52.77 170A97 97 0 0 0 179.64 238.34ZM344 114.39L440.37 33.67L472.48 72L382.93 147L472.48 222L440.37 260.33L344 179.61L247.63 260.33L215.52 222L305.07 147L215.52 72L247.63 33.67ZM474.9 278.3A147 147 0 1 0 474.9 15.7L508.36 55.66A97 97 0 1 1 508.36 238.34Z";

/** The installed version. The page can still be an older one. Null when nobody knows. */
export async function installedVersion(hass: HomeAssistant): Promise<string | null> {
  try {
    const { version } = await hass.connection.sendMessagePromise<{ version?: unknown }>({
      type: "manifest/get",
      integration: "exo_floor_planner",
    });
    return typeof version === "string" ? version : null;
  } catch {
    return null;
  }
}

export function renderAbout(
  { config, language }: HomeAssistant,
  plan: Plan,
  installed: string | null,
): TemplateResult {
  const sum = (count: (floor: Plan["floors"][number]) => number): string =>
    plan.floors.reduce((n, floor) => n + count(floor), 0).toLocaleString(language);
  const row = (key: EditorTextKey, value: string): TemplateResult =>
    html`<div>
      <dt>${t(key)}</dt>
      <dd>${value}</dd>
    </div>`;
  return html`<div class="about">
    <svg viewBox="0 0 688 294" aria-hidden="true"><path d=${MARK} /></svg>
    <p class="product">Exo Floor Planner <b>${installed ?? EXO_VERSION}</b></p>
    ${
      installed !== null && installed !== EXO_VERSION
        ? html`<p class="help" role="status">
              ${t("about.old_page", { page: EXO_VERSION, installed })}
            </p>
            <div class="buttons">
              <button type="button" class="button main" @click=${() => location.reload()}>
                ${t("about.reload")}
              </button>
            </div>`
        : nothing
    }
    <dl>
      ${config?.version ? row("about.home_assistant", config.version) : nothing}
      ${row("about.format", String(SCHEMA_VERSION))}
      ${row(
        "about.plan",
        t("about.plan_size", {
          floors: plan.floors.length,
          rooms: sum((f) => f.rooms.length),
          devices: sum((f) => f.devices.length),
          furniture: sum((f) => f.furniture.length),
        }),
      )}
    </dl>
    <nav>
      ${LINKS.map(
        ([key, path]) =>
          html`<a href=${PROJECT + path} target="_blank" rel="noopener noreferrer">${t(key)}</a>`,
      )}
    </nav>
    <p class="help">${t("about.licence")}</p>
  </div>`;
}

export const aboutStyles = css`
  .about svg {
    display: block;
    height: 44px;
    fill: currentColor;
  }
  .about .product {
    margin: 12px 0 16px;
    font-size: 18px;
  }
  .about dl {
    margin: 0 0 16px;
  }
  .about dl div {
    display: flex;
    justify-content: space-between;
    gap: 24px;
    padding: 8px 0;
    border-bottom: 1px solid var(--ph-line);
  }
  .about dt {
    white-space: nowrap;
    color: var(--ph-text-2);
  }
  .about dd {
    margin: 0;
    text-align: end;
    user-select: text;
  }
  .about nav {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 20px;
  }
  .about nav a {
    padding: 10px 0;
    color: var(--ph-accent);
  }
`;
