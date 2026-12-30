import { css } from "lit";

/** Colours with a meaning, in the window and on the plan. */
export const securityColors = css`
  :host {
    --camera: #1f77d0;
    --motion: #c2410c;
    --twice: #6b1fa8;
    --good: #2e8b57;
    --warn: var(--ph-open);
    --bad: var(--ph-error);
    --quiet: var(--ph-text-2);
  }
  :host([dark]) {
    --camera: #4f9df0;
    --motion: #f0743a;
    --twice: #d6409f;
    --good: #4fb87f;
  }
`;

export const toneColor = (tone: string): string => `var(--${tone})`;
