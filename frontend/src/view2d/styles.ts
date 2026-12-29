/** Looks of the 2D plan. The editor uses the same, so drawing shows the real result. */
import { css } from "lit";

export const stageStyles = css`
  :host {
    display: block;
    position: relative;
    overflow: hidden;
    contain: strict;
  }
  .stage {
    position: absolute;
    inset: 0;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    cursor: grab;
    outline: none;
  }
  .stage:active {
    cursor: grabbing;
  }
  .stage.scrolls {
    touch-action: pan-x pan-y;
  }
  .stage:focus-visible {
    box-shadow: inset 0 0 0 2px var(--ph-accent);
  }
  .plan {
    position: absolute;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .empty {
    position: absolute;
    inset: 0;
    margin: auto;
    height: 1.5em;
    text-align: center;
    color: var(--ph-text-2);
  }
`;

export const planStyles = css`
  /* Lines keep their width on the screen, whatever the zoom is. */
  path,
  rect,
  ellipse {
    vector-effect: non-scaling-stroke;
  }
  /* Inside a pattern, the browser would use this width in metres. */
  .joint {
    vector-effect: none;
    fill: none;
    stroke-width: 0.012;
  }
  .far .joint {
    stroke-opacity: 0.4;
  }
  .furniture {
    stroke-width: 0.75;
  }
  .stair-arrow {
    fill: none;
    stroke: rgba(0, 0, 0, 0.45);
    stroke-width: 1.5;
  }
  .walls {
    fill: var(--ph-wall);
    stroke: var(--ph-wall);
    stroke-width: 0.5;
    stroke-linejoin: round;
  }
  .glows {
    mix-blend-mode: normal;
  }
  .glows.dark {
    mix-blend-mode: screen;
  }
  .selected-room {
    fill: var(--ph-accent);
    fill-opacity: 0.1;
    stroke: var(--ph-accent);
    stroke-width: 2;
  }

  .threshold {
    fill: var(--ph-frame);
    fill-opacity: 0.55;
  }
  .swing {
    fill: none;
    stroke: var(--ph-wall);
    stroke-width: 1;
    stroke-opacity: 0.45;
  }
  .leaf {
    fill: none;
    stroke: var(--ph-wall);
    stroke-width: 3;
    stroke-linecap: round;
  }
  .open .leaf,
  .open .swing {
    stroke: var(--ph-open);
    stroke-opacity: 1;
  }
  .frame {
    fill: var(--ph-frame);
    stroke: var(--ph-wall);
    stroke-width: 1;
  }
  .pane {
    fill: var(--ph-glass);
    stroke: var(--ph-wall);
    stroke-width: 0.5;
  }
  .open .pane.moving,
  .open.window .pane {
    fill: var(--ph-open);
  }
  .panel {
    fill: var(--ph-frame);
    stroke: var(--ph-wall);
    stroke-width: 1;
  }
  .open .panel {
    fill: var(--ph-open);
  }
  .track {
    fill: none;
    stroke: var(--ph-wall);
    stroke-width: 1;
    stroke-dasharray: 3 3;
  }
  .blind-case {
    fill: none;
    stroke: var(--ph-wall);
    stroke-width: 1;
  }
  .blind {
    fill: #7d6ea8;
  }
  .problem-outline {
    fill: var(--ph-error);
    fill-opacity: 0.25;
    stroke: var(--ph-error);
    stroke-width: 2;
    stroke-dasharray: 4 3;
  }
  .lock circle {
    fill: var(--ph-surface);
    stroke: var(--ph-line);
  }
  .lock path {
    fill: #43a047;
  }
  .lock.unlocked path {
    fill: var(--ph-open);
  }
`;

export const markerStyles = css`
  button {
    position: absolute;
    top: 0;
    left: 0;
    margin: 0;
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    color: inherit;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  button:focus {
    outline: none;
  }
  button:focus-visible {
    outline: 3px solid var(--ph-accent);
    outline-offset: 2px;
  }
  .room-name {
    width: max-content;
    height: 18px;
    padding: 0 4px;
    border-radius: 6px;
    font-size: 12px;
    line-height: 18px;
    font-weight: 500;
    color: var(--ph-text);
    opacity: 0.72;
    text-shadow:
      0 0 3px var(--ph-surface),
      0 0 3px var(--ph-surface);
  }
  .room-name.selected {
    opacity: 1;
    color: var(--ph-accent);
  }
  .room-name[hidden] {
    display: none;
  }
  .opening-button {
    border-radius: 8px;
    pointer-events: none;
  }

  .device {
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--marker);
    height: var(--marker);
    border-radius: calc(var(--marker) / 2);
    background: var(--ph-surface);
    color: var(--ph-text-2);
    box-shadow:
      0 1px 3px rgba(0, 0, 0, 0.28),
      0 0 0 0.5px rgba(0, 0, 0, 0.12);
    --mdc-icon-size: calc(var(--marker) * 0.58);
  }
  .device svg {
    width: calc(var(--marker) * 0.58);
    height: calc(var(--marker) * 0.58);
    fill: currentColor;
  }
  .device ha-state-icon {
    display: flex;
    color: inherit;
  }
  .device.on {
    background: var(--on);
    color: var(--on-text, #fff);
  }
  .device.value {
    width: max-content;
    min-width: var(--marker);
    padding: 0 calc(var(--marker) * 0.28);
    box-sizing: border-box;
    font-size: calc(var(--marker) * 0.2 + 6px);
    font-weight: 500;
    white-space: nowrap;
    color: var(--ph-text);
  }
  .device.value.on {
    background: var(--ph-surface);
    color: var(--ph-text);
    box-shadow:
      0 1px 3px rgba(0, 0, 0, 0.28),
      0 0 0 1.5px var(--on);
  }
  .device.problem {
    background: var(--ph-surface);
    color: var(--ph-text-2);
    box-shadow: 0 0 0 1.5px var(--ph-error);
  }
  .device.missing {
    color: var(--ph-error);
  }
  .device .badge {
    position: absolute;
    top: -5px;
    right: -5px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--ph-surface);
    color: var(--ph-error);
  }
  .device .badge svg {
    display: block;
    width: 14px;
    height: 14px;
  }
  .device.alert {
    background: var(--ph-error);
    color: #fff;
    animation: alert 1.2s ease-in-out infinite alternate;
  }
  @keyframes alert {
    to {
      box-shadow: 0 0 0 8px rgba(219, 68, 55, 0.35);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .device.alert {
      animation: none;
      box-shadow: 0 0 0 4px var(--ph-error);
    }
  }
`;
