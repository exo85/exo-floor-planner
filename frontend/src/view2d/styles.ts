/** Looks of the 2D plan. The editor uses the same, so drawing shows the real result. */
import { css } from "lit";

export const planStyles = css`
  .shadows path {
    fill: #0a1526;
  }
  .snow {
    fill: #f7fafd;
    opacity: 0.72;
  }
  /* Lines keep their width on the screen, whatever the zoom is. */
  path,
  rect,
  ellipse {
    vector-effect: non-scaling-stroke;
  }
  /* Inside a pattern, the browser would use this width in metres. */
  .cell,
  .finish {
    vector-effect: none;
  }
  .far .joint {
    stroke-opacity: 0.45;
  }
  .finish {
    fill: none;
    stroke-width: 0.13;
    stroke-linejoin: round;
  }
  .grounds {
    stroke-width: 1;
    stroke-linejoin: round;
  }
  .void {
    fill: var(--ph-wall);
  }
  .deep {
    fill: #000;
    fill-opacity: 0.3;
  }
  /* The edge of the floor. */
  .hole-edge {
    fill: none;
    stroke: var(--ph-wall);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .wall-glow {
    fill: none;
    stroke-linejoin: round;
  }
  .furniture {
    stroke-width: 0.75;
  }
  .away {
    opacity: 0.25;
  }
  .run {
    fill: none;
    stroke-width: 2;
  }
  .gate-swing {
    fill: none;
    stroke: var(--ph-wall);
    stroke-width: 1;
    stroke-opacity: 0.55;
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
  .tints {
    stroke: none;
  }
  /* The colours of the rooms are what one wants to see. */
  .heated .furniture {
    opacity: 0.3;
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
  .sights path {
    stroke: var(--ph-sight, var(--ph-accent));
    stroke-width: 1;
    stroke-opacity: 0.55;
    stroke-linejoin: round;
  }
  .sights stop {
    stop-color: var(--ph-sight, var(--ph-accent));
  }
  .sights .motion path {
    stroke: var(--ph-error);
    stroke-width: 1.5;
    stroke-opacity: 1;
    animation: sees 1.1s ease-in-out infinite alternate;
  }
  .sights .motion stop {
    stop-color: var(--ph-error);
  }
  .sights .blind path {
    fill: none;
    stroke: var(--ph-text-2);
    stroke-dasharray: 3 4;
  }
  @keyframes sees {
    from {
      fill-opacity: 0.55;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .sights .motion path {
      animation: none;
    }
  }
  .piece-doors path {
    fill: var(--ph-open);
    fill-opacity: 0.45;
    stroke: var(--ph-open);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .piece-doors .cloth {
    fill-opacity: 0.5;
    stroke-width: 1;
  }
  .piece-doors .problem {
    fill: var(--ph-error);
    stroke: var(--ph-error);
    stroke-dasharray: 4 3;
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
