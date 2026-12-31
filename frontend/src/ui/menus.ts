/**
 * The look of the menus beside the plan. The usual one has the colours of Home Assistant and of the
 * theme. The modern one is a dark (or bright) panel of its own. Every device remembers its choice.
 */
import { css, type LitElement, type ReactiveController } from "lit";
import { readSettings, writeSettings } from "../data/device-settings.ts";

export const MENU_LOOKS = ["classic", "modern"] as const;
export type MenuLook = (typeof MENU_LOOKS)[number];

const isLook = (value: unknown): value is MenuLook => MENU_LOOKS.some((look) => look === value);

let chosen: MenuLook | null = null;
const listeners = new Set<() => void>();

export function menuLook(): MenuLook {
  if (!chosen) {
    const saved: unknown = readSettings().menus;
    chosen = isLook(saved) ? saved : "classic";
  }
  return chosen;
}

export function chooseMenus(look: MenuLook): void {
  chosen = look;
  writeSettings({ menus: look });
  menusChanged();
}

/** Also when a card gets another setting. */
export function menusChanged(): void {
  for (const tell of listeners) tell();
}

/** Returns how to stop it. */
export function onMenus(tell: () => void): () => void {
  listeners.add(tell);
  return () => listeners.delete(tell);
}

/** What the card around it says, in its attribute `data-menus`. */
export function fixedMenus(element: Element): MenuLook | null {
  let node: Element | null = element;
  while (node) {
    const look = node.closest("[data-menus]")?.getAttribute("data-menus");
    if (look) return isLook(look) ? look : null;
    const root: Node = node.getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return null;
}

/** Gives a window the attribute `modern` when it should look like that. */
export class Menus implements ReactiveController {
  private readonly host: LitElement;
  private stop: (() => void) | null = null;

  constructor(host: LitElement) {
    this.host = host;
    host.addController(this);
  }

  get isModern(): boolean {
    return this.host.hasAttribute("modern");
  }

  hostConnected(): void {
    this.stop = onMenus(this.apply);
    this.apply();
  }

  hostDisconnected(): void {
    this.stop?.();
    this.stop = null;
  }

  private readonly apply = (): void => {
    const isModern = (fixedMenus(this.host) ?? menuLook()) === "modern";
    if (isModern === this.isModern) return;
    this.host.toggleAttribute("modern", isModern);
    this.host.requestUpdate();
  };
}

/** The colours. The theme writes its own ones on the element itself, so they need a stronger word. */
export const modernColors = css`
  :host([modern]) {
    --ph-surface: #ffffff !important;
    --ph-text: #131c31 !important;
    --ph-text-2: #55617a !important;
    --ph-line: #dde4ee !important;
    --ph-accent: var(--ph-menu-accent, #0a7490) !important;
    --ph-on-accent: var(--ph-on-menu-accent, #ffffff) !important;
    --ph-on: #ffb547 !important;
    --ph-error: #c62f35 !important;
    --menu-button: #eef3f9;
    --menu-edge: #d3dce9;
    --menu-track: #d7deea;
    --menu-slider: var(--ph-menu-accent, #12a5c8);
    --menu-chosen: var(--ph-menu-accent, #0a7490);
    --menu-on-chosen: var(--ph-on-menu-accent, #ffffff);
    --menu-glow: rgba(255, 170, 50, 0.45);
  }
  :host([modern][dark]) {
    --ph-surface: #0f172a !important;
    --ph-text: #f1f5fc !important;
    --ph-text-2: #97a5bd !important;
    --ph-line: #223049 !important;
    --ph-accent: var(--ph-menu-accent, #46d9f7) !important;
    --ph-on-accent: var(--ph-on-menu-accent, #06202b) !important;
    --ph-error: #ff8a84 !important;
    color-scheme: dark;
    --menu-button: #15293a;
    --menu-edge: #26415a;
    --menu-track: #333c4d;
    --menu-slider: var(--ph-menu-accent, #3bdcfb);
    --menu-chosen: var(--ph-menu-accent, #3bdcfb);
    --menu-on-chosen: var(--ph-on-menu-accent, #06202b);
    --menu-glow: rgba(255, 181, 71, 0.5);
  }
`;

/** For what is inside of another modern part, and would bring the usual colours again. */
export const inheritMenus = css`
  :host([modern]) {
    --ph-surface: inherit !important;
    --ph-text: inherit !important;
    --ph-text-2: inherit !important;
    --ph-line: inherit !important;
    --ph-accent: inherit !important;
    --ph-on-accent: inherit !important;
    --ph-on: inherit !important;
    --ph-error: inherit !important;
  }
`;

/** For the windows beside the plan: they are all built alike. Has to be the last of the styles. */
export const modernMenus = css`
  ${modernColors}
  :host([modern]) {
    color: var(--ph-text) !important;
    font-size: 15px;
    scrollbar-width: thin;
    scrollbar-color: var(--menu-edge) transparent;
  }
  :host([modern]) section {
    padding: 0 20px 24px;
  }
  :host([modern]) header {
    gap: 8px;
    min-height: 44px;
    margin: 0 -20px 16px;
    padding: 16px 16px 14px 20px;
    border-bottom: 1px solid var(--ph-line);
  }
  :host([modern]) h2 {
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.01em;
    line-height: 1.25;
  }
  :host([modern]) h3 {
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ph-text-2);
  }
  :host([modern]) header .icon-button {
    background: var(--menu-button);
    color: var(--ph-text);
  }
  :host([modern]) .tabs {
    overflow: visible;
    border: none;
  }
  :host([modern]) .choice,
  :host([modern]) .tabs {
    gap: 6px;
    padding: 0;
    border-radius: 0;
    background: none;
  }
  :host([modern]) .choice button,
  :host([modern]) .tabs button {
    min-height: 40px;
    border-radius: 20px;
    border: 1px solid var(--menu-edge);
    background: none;
    color: var(--ph-text);
  }
  :host([modern]) .choice button[aria-pressed="true"],
  :host([modern]) .tabs button[aria-pressed="true"] {
    border-color: transparent;
    background: var(--menu-chosen);
    color: var(--menu-on-chosen);
    box-shadow: none;
    font-weight: 600;
  }
  :host([modern]) .text {
    margin-inline-start: 0;
    padding: 0 16px;
    border: 1px solid var(--menu-edge);
    border-radius: 14px;
    background: var(--menu-button);
    color: var(--ph-text);
    font-weight: 600;
  }
`;
