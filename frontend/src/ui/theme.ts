/** Colours that follow the Home Assistant theme, with a fallback for old browsers. */
import { css } from "lit";

export const planColors = css`
  :host {
    --ph-surface: var(--card-background-color, #ffffff);
    --ph-text: var(--primary-text-color, #212121);
    --ph-text-2: var(--secondary-text-color, #727272);
    --ph-line: var(--divider-color, rgba(0, 0, 0, 0.12));
    --ph-accent: var(--ph-own-accent, var(--primary-color, #009ac7));
    --ph-warn: var(--warning-color, #ffa600);
    --ph-error: var(--error-color, #db4437);
    --ph-wall: #4a525e;
    --ph-wall-dark: #98a2ad;
    --ph-frame: #ffffff;
    --ph-glass: #7fb7d3;
    --ph-open: #f08c2e;
    --ph-on: var(--state-active-color, #ffc107);
  }
  :host([dark]) {
    --ph-wall: var(--ph-wall-dark);
    --ph-frame: #dfe5ea;
    --ph-glass: #5b93b0;
    --ph-open: #ffa04a;
  }
`;

/** Round buttons with an icon, large enough for a finger. */
export const iconButtons = css`
  .icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 44px;
    height: 44px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--ph-text-2);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .icon-button svg {
    width: 22px;
    height: 22px;
    fill: currentColor;
  }
  @media (hover: hover) {
    .icon-button:hover:not([disabled]) {
      background: var(--ph-line);
      color: var(--ph-text);
    }
  }
  .icon-button[disabled] {
    opacity: 0.35;
    cursor: default;
  }
  button:focus-visible {
    outline: 2px solid var(--ph-accent);
    outline-offset: -2px;
  }
`;
