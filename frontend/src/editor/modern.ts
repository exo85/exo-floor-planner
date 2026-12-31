/** The modern look of the editor: the same colours and shapes as the windows beside the plan. */
import { css } from "lit";
import { modernColors } from "../ui/menus.ts";

export const modernEditor = css`
  ${modernColors}
  :host([modern]) {
    --text-primary-color: var(--ph-on-accent);
    --ph-own-on-accent: var(--ph-on-accent);
    scrollbar-color: var(--menu-edge) transparent;
  }
  :host([modern]) h1 {
    font-size: 20px;
    font-weight: 700;
  }
  :host([modern]) .panel {
    padding: 16px 18px 28px;
  }
  :host([modern]) aside {
    scrollbar-width: thin;
  }
  :host([modern]) .panel h2 {
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }

  /* The tools on the left */
  :host([modern]) .tools button[aria-pressed="true"] {
    background: var(--menu-chosen);
    color: var(--menu-on-chosen);
    box-shadow: none;
    font-weight: 600;
  }

  /* Buttons and fields */
  :host([modern]) .button {
    border-color: var(--menu-edge);
    border-radius: 14px;
    background: var(--menu-button);
    font-weight: 600;
  }
  :host([modern]) .button.main {
    border-color: transparent;
    background: var(--menu-chosen);
    color: var(--menu-on-chosen);
  }
  :host([modern]) .field input,
  :host([modern]) .field select,
  :host([modern]) .chooser,
  :host([modern]) .count > div {
    border-color: var(--menu-edge);
    border-radius: 14px;
  }
  :host([modern]) .field.range input {
    border: none;
    accent-color: var(--menu-slider);
  }
  :host([modern]) .field > span:first-child {
    color: var(--ph-text-2);
  }

  /* A tick is a switch */
  :host([modern]) .check input {
    position: relative;
    flex: none;
    width: 48px;
    height: 28px;
    border-radius: 14px;
    background: var(--menu-track);
    appearance: none;
    cursor: pointer;
  }
  :host([modern]) .check input::before {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
    transition: transform 0.15s;
    content: "";
  }
  :host([modern]) .check input:checked {
    background: var(--ph-on);
  }
  :host([modern]) .check input:checked::before {
    transform: translateX(20px);
  }
  :host([modern]) .check input:focus-visible {
    outline: 2px solid var(--ph-accent);
    outline-offset: 2px;
  }
  @media (prefers-reduced-motion: reduce) {
    :host([modern]) .check input::before {
      transition: none;
    }
  }

  /* The boxes: headings with a thin line instead of a frame */
  :host([modern]) .section,
  :host([modern]) .section[open] {
    margin: 0;
    border: none;
    border-bottom: 1px solid var(--ph-line);
    border-radius: 0;
    box-shadow: none;
  }
  :host([modern]) .section > summary {
    min-height: 56px;
    padding-inline: 2px;
    border-radius: 10px;
  }
  :host([modern]) .section > summary h3 {
    font-weight: 600;
  }
  :host([modern]) .section > summary > svg {
    box-sizing: border-box;
    width: 38px;
    height: 38px;
    padding: 9px;
    border-radius: 50%;
    background: var(--menu-button);
  }
  :host([modern]) .section[open] > summary > svg {
    background: var(--ph-on);
    fill: #1d1405;
    box-shadow: 0 0 12px var(--menu-glow);
  }
  :host([modern]) .section > .content {
    padding: 6px 2px 12px;
  }

  /* Kinds to choose from */
  :host([modern]) .types button,
  :host([modern]) .wiring-kinds button,
  :host([modern]) .fences button {
    border-color: var(--menu-edge);
    border-radius: 14px;
    background: var(--menu-button);
  }
  :host([modern]) .types button[aria-checked="true"] {
    border-color: transparent;
    background: var(--menu-chosen);
    color: var(--menu-on-chosen);
    box-shadow: none;
    font-weight: 600;
  }

  /* What floats over the plan */
  :host([modern]) .menu {
    border: 1px solid var(--menu-edge);
    border-radius: 20px;
  }
  :host([modern]) .floors {
    border-color: var(--menu-edge);
  }
  :host([modern]) .floor[aria-pressed="true"] {
    background: var(--menu-chosen);
    color: var(--menu-on-chosen);
    box-shadow: none;
  }
  @media (hover: hover) {
    :host([modern]) .button:hover:not([disabled]):not(.main) {
      border-color: var(--ph-accent);
      background: var(--menu-button);
    }
    :host([modern]) .tools button[aria-pressed="true"]:hover {
      background: var(--menu-chosen);
    }
  }
`;

/** The small switch in the options. It looks the same in both looks. */
export const toggleStyles = css`
  .menu .toggle > span {
    flex: 1;
  }
  .menu .toggle::after {
    flex: none;
    width: 38px;
    height: 22px;
    border-radius: 11px;
    background:
      radial-gradient(circle at 11px 11px, #fff 8px, transparent 8.5px), var(--menu-track, #9aa3ad);
    content: "";
  }
  .menu .toggle[aria-checked="true"]::after {
    background:
      radial-gradient(circle at 27px 11px, #fff 8px, transparent 8.5px),
      var(--menu-chosen, var(--ph-accent));
  }
`;
