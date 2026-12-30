/** The modern look of the furniture list: folding groups with large pictures. */
import { css } from "lit";

export const modernCatalog = css`
  :host([modern]) .search input {
    border-color: var(--menu-edge);
    border-radius: 14px;
  }
  :host([modern]) .pieces {
    display: none;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 12px 0 14px;
  }
  .chips button {
    min-height: 36px;
    padding: 0 14px;
    border: 1px solid var(--menu-edge);
    border-radius: 22px;
    background: var(--menu-button);
    font-size: 14px;
    font-weight: 500;
  }
  .chips button[aria-pressed="true"] {
    border-color: transparent;
    background: var(--menu-chosen);
    color: var(--menu-on-chosen);
    font-weight: 600;
  }
  .fold {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    min-height: 48px;
    padding: 0 4px;
    border: none;
    border-bottom: 1px solid var(--ph-line);
    background: none;
    text-align: start;
  }
  .fold span {
    flex: 1;
    font-size: 15px;
    font-weight: 600;
  }
  .fold small {
    color: var(--ph-text-2);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  .fold::before {
    flex: none;
    width: 7px;
    height: 7px;
    margin-inline: 2px 0;
    border: solid var(--ph-text-2);
    border-width: 0 2px 2px 0;
    transform: rotate(-45deg);
    content: "";
  }
  .fold[aria-expanded="true"]::before {
    transform: translateY(-2px) rotate(45deg);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(124px, 1fr));
    gap: 10px;
    margin: 10px 0 14px;
  }
  .tile {
    position: relative;
    display: flex;
    min-width: 0;
  }
  .pick {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    padding: 10px;
    border: 1px solid var(--menu-edge);
    border-radius: 16px;
    background: radial-gradient(circle at 50% 38%, var(--menu-button), transparent 72%);
    font-size: 14px;
    font-weight: 600;
    text-align: start;
    overflow-wrap: anywhere;
  }
  .pick[aria-pressed="true"] {
    border-color: var(--ph-accent);
    box-shadow: inset 0 0 0 1px var(--ph-accent);
  }
  .pick svg {
    align-self: center;
    width: 84px;
    height: 84px;
    margin-bottom: 8px;
    stroke-width: 0.5;
    stroke-linejoin: round;
  }
  .pick path {
    vector-effect: non-scaling-stroke;
  }
  .pick small {
    margin-top: 2px;
    color: var(--ph-text-2);
    font-size: 12px;
    font-weight: 400;
  }
  @media (hover: hover) {
    .fold:hover {
      background: none;
      color: var(--ph-accent);
    }
    .chips button:hover:not([aria-pressed="true"]),
    .pick:hover {
      border-color: var(--ph-accent);
      background: var(--menu-button);
    }
    .chips button[aria-pressed="true"]:hover {
      background: var(--menu-chosen);
    }
    .star:hover {
      background: none;
    }
  }
  .star {
    position: absolute;
    top: 0;
    inset-inline-end: 0;
    width: 44px;
    height: 44px;
    padding: 0;
    border: none;
    background: none;
    color: var(--ph-text-2);
  }
  .star[aria-pressed="true"] {
    color: var(--ph-on);
  }
  .star svg {
    width: 20px;
    height: 20px;
    fill: currentColor;
  }
  @media (pointer: coarse) {
    .chips button {
      min-height: 44px;
    }
  }
`;
