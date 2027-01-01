/** Looks of what both views have: the stage, and the buttons on top of the plan. */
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
  .players {
    position: absolute;
    inset: 0;
    z-index: 1;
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
  /* In themes, names lie on small plates. */
  .plates .room-name {
    height: auto;
    padding: 2px 8px;
    border-radius: 8px;
    background: var(--ph-plate);
    color: var(--ph-on-plate);
    opacity: 0.94;
    text-shadow: none;
  }
  /* Cables do not go through names. */
  .room-name.above {
    z-index: 2;
  }
  .no-notes .room-name small {
    display: none;
  }
  .room-name small {
    display: block;
    margin-top: -2px;
    font-size: 11px;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    line-height: 13px;
  }
  /* On a heat map, names and values have to be readable on every colour. */
  .heated .room-name.measured {
    height: auto;
    padding: 2px 8px 3px;
    border-radius: 8px;
    background: var(--ph-surface);
    color: var(--ph-text-2);
    opacity: 0.94;
    text-shadow: none;
  }
  .heated .room-name.measured small {
    margin-top: 0;
    color: var(--ph-text);
    font-size: 13px;
    font-weight: 600;
    line-height: 15px;
  }
  .room-name.selected {
    opacity: 1;
    color: var(--ph-accent);
  }
  .plates .room-name.selected {
    background: var(--ph-accent);
    color: var(--ph-on-accent);
  }
  button[hidden] {
    display: none;
  }
  .opening-button,
  /* From side to side, one dims a lamp. Otherwise, the browser would take the finger. */
  .device,
  .piece-button i {
    touch-action: pan-y;
  }
  .dimming {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 5;
    display: grid;
    gap: 7px;
    width: 116px;
    padding: 8px 12px 11px;
    border-radius: 16px;
    background: var(--ph-surface);
    color: var(--ph-text);
    font-size: 17px;
    text-align: center;
    box-shadow: 0 3px 14px rgba(0, 0, 0, 0.35);
    pointer-events: none;
  }
  .dimming[hidden] {
    display: none;
  }
  .dimming b {
    font-weight: 600;
  }
  .dimming i {
    height: 8px;
    border-radius: 4px;
    background: linear-gradient(to right, var(--ph-on) var(--part), var(--ph-line) var(--part));
  }
  .piece-button {
    border-radius: 8px;
    pointer-events: none;
  }
  .piece-button {
    display: grid;
    place-items: center;
  }
  .piece-button i {
    position: absolute;
    inset: 0;
    pointer-events: auto;
  }
  @media (hover: hover) {
    .piece-button i:hover {
      background: color-mix(in srgb, var(--ph-accent) 26%, transparent);
    }
  }
  .piece-button b {
    width: 18px;
    height: 18px;
    border-radius: 9px;
    background: var(--ph-surface);
    color: var(--ph-error);
    font-size: 13px;
    line-height: 18px;
    text-align: center;
    box-shadow: 0 0 0 1.5px var(--ph-error);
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
  .device img {
    width: calc(var(--marker) - 4px);
    height: calc(var(--marker) - 4px);
    border-radius: 50%;
    object-fit: cover;
    pointer-events: none;
  }
  .device ha-icon,
  .device ha-state-icon {
    display: flex;
    color: inherit;
  }
  .device.on,
  .device.tinted {
    background: var(--on);
    color: var(--on-text, #fff);
  }
  .device.value {
    width: max-content;
    min-width: var(--marker);
    padding: 0 calc(var(--marker) * 0.28);
    box-sizing: border-box;
    font-size: calc((var(--marker) * 0.2 + 6px) * var(--words, 1));
    font-weight: 500;
    white-space: nowrap;
    color: var(--ph-text);
  }
  .device.value small {
    margin-inline-start: calc(var(--marker) * 0.1 + 2px);
    font-size: 0.82em;
    font-weight: 400;
    opacity: 0.8;
  }
  .device.value.on {
    background: var(--ph-surface);
    color: var(--ph-text);
    box-shadow:
      0 1px 3px rgba(0, 0, 0, 0.28),
      0 0 0 1.5px var(--on);
  }
  /* More values in the same button: next to it, one below the other. */
  .device.rich {
    gap: calc(var(--marker) * 0.18);
    width: max-content;
    max-width: none;
    height: auto;
    min-height: var(--marker);
    padding: 2px calc(var(--marker) * 0.36) 2px 2px;
    box-sizing: border-box;
    text-align: start;
  }
  .device.rich.value,
  .device.rich.bare {
    padding-inline-start: calc(var(--marker) * 0.3);
  }
  .device.rich.on:not(.value):not(.tinted) {
    background: var(--ph-surface);
    color: var(--ph-text);
    box-shadow:
      0 1px 3px rgba(0, 0, 0, 0.28),
      0 0 0 1.5px var(--on);
  }
  .device .core {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: calc(var(--marker) - 4px);
    height: calc(var(--marker) - 4px);
    border-radius: 50%;
  }
  .device.on:not(.tinted) .core {
    background: var(--on);
    color: var(--on-text, #fff);
  }
  .device .extras {
    display: grid;
    flex: none;
    color: var(--ph-text);
    font-size: calc((var(--marker) * 0.2 + 6px) * var(--words, 1));
    font-style: normal;
    line-height: 1.25;
    white-space: nowrap;
  }
  .device.tinted .extras {
    color: inherit;
  }
  .device .extras b {
    font-weight: 500;
  }
  .device .extras span {
    font-size: inherit;
  }
  .device .extras em,
  .device .extras small {
    font-size: 0.82em;
    font-style: normal;
    font-weight: 400;
    opacity: 0.8;
  }
  .device .extras .wrong {
    color: var(--ph-error);
  }
  .device.value.rich:not(.stacked) .extras:not(.caption) {
    padding-inline-start: calc(var(--marker) * 0.18);
    border-inline-start: 1px solid rgba(128, 128, 128, 0.5);
  }
  /* Own words, and an own icon in front of a value. */
  .device .extras u {
    font-weight: 500;
    text-decoration: none;
  }
  /* Lines that somebody has put together. A line never breaks by itself. */
  .device .extras .line {
    display: flex;
    align-items: center;
    gap: 0.4em;
    --mdc-icon-size: 1.25em;
  }
  .device.on.tinted .extras .line b,
  .device .extras .line b {
    font-weight: 700;
  }
  /* What bins, plants and machines tell. */
  .device.notes {
    min-height: calc(var(--marker) * 0.8);
  }
  .device.notes .line {
    line-height: 1.35;
  }
  .device .sign {
    display: flex;
    padding: 0.12em;
    border-radius: 0.35em;
  }
  .device .sign svg {
    width: 1.15em;
    height: 1.15em;
  }
  .device .mark {
    display: flex;
    flex: none;
    --mdc-icon-size: calc(var(--marker) * 0.2 + 9px);
  }
  .device .mark svg {
    width: var(--mdc-icon-size);
    height: var(--mdc-icon-size);
  }
  .device.value .mark {
    margin-inline-end: calc(var(--marker) * 0.12);
  }
  .device.value.rich .mark {
    margin: 0;
  }
  .device.sized.value,
  .device.sized.media {
    height: auto;
    min-height: var(--marker);
    padding-block: 2px;
    line-height: 1.25;
  }
  .device.stacked {
    flex-direction: column;
    gap: 0;
    max-width: none;
    padding: 4px calc(var(--marker) * 0.3) 5px;
    border-radius: calc(var(--marker) * 0.34);
    line-height: 1.25;
    text-align: center;
  }
  .device.stacked .extras {
    justify-items: center;
  }
  .device.stacked.value .level {
    margin: 0 0 2px;
  }
  .device.stacked small {
    margin: 0;
  }
  /* The background has its own box, so that it can be see-through without the text. */
  .device.styled {
    isolation: isolate;
    background: transparent !important;
  }
  .device.styled::before {
    content: "";
    position: absolute;
    z-index: -1;
    inset: 0;
    border-radius: inherit;
    background: var(--fill, var(--ph-surface));
    opacity: var(--fill-opacity, 1);
  }
  .device.styled.tinted::before,
  .device.styled.on:not(.value):not(.rich):not(.media)::before {
    background: var(--fill, var(--on));
  }
  .device.faint:not(.outlined):not(.selected) {
    box-shadow: none;
  }
  .device.faint.on.value:not(.outlined),
  .device.faint.on.rich:not(.outlined),
  .device.faint.on.media:not(.outlined) {
    box-shadow: 0 0 0 1.5px var(--on);
  }
  /* What is behind it can be bright or dark. */
  .device.clear.clear.clear,
  .device.clear.clear.clear .extras {
    color: var(--ph-text);
    text-shadow:
      0 0 3px var(--ph-surface),
      0 0 3px var(--ph-surface),
      0 0 5px var(--ph-surface);
  }
  .device.clear.on:not(.value):not(.rich):not(.media):not(.tinted) {
    color: var(--on);
  }
  .device.clear svg,
  .device.clear ha-icon,
  .device.clear ha-state-icon {
    filter: drop-shadow(0 0 1.5px var(--ph-surface));
  }
  /* From far away, every button says only one thing. */
  .no-notes .device.rich.value .extras,
  .no-notes .device.rich.media .extras,
  .no-notes .device .extras b + b,
  .no-notes .device .extras em,
  .no-notes .device .extras small {
    display: none;
  }
  /* What a player plays: its cover, and the title. From far away, only the cover when it waits. */
  .device.media {
    gap: calc(var(--marker) * 0.16);
    width: max-content;
    max-width: calc((var(--marker) * 2.6 + 46px) * var(--words, 1));
    padding: 0 calc(var(--marker) * 0.3) 0 2px;
    box-sizing: border-box;
    background: var(--ph-surface);
    color: var(--ph-text);
    box-shadow:
      0 1px 3px rgba(0, 0, 0, 0.28),
      0 0 0 1.5px var(--ph-line);
  }
  .device.media.on {
    box-shadow:
      0 1px 3px rgba(0, 0, 0, 0.28),
      0 0 0 2px var(--on);
  }
  /* What somebody has chosen: the background, with a text that one can read on it, and the line. */
  .device.value.tinted,
  .device.media.tinted {
    background: var(--on);
    color: var(--on-text);
  }
  .device.tinted .level {
    box-shadow: 0 0 0 1.5px var(--on-text);
  }
  .device.media .cover {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: calc(var(--marker) - 4px);
    height: calc(var(--marker) - 4px);
  }
  .device.media .cover img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    background: var(--ph-surface);
  }
  .device.media img[hidden] {
    display: none;
  }
  .device.media span {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    font-size: calc((var(--marker) * 0.14 + 7px) * var(--words, 1));
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .no-notes .device.media:not(.playing) {
    width: var(--marker);
    padding: 0 2px;
  }
  .no-notes .device.media:not(.playing) span {
    display: none;
  }
  /* What plays can be read on a small plan as well, and no other device covers it. */
  .stage:not(.edits) .device.playing {
    --marker: var(--player);
    z-index: 1;
  }
  .stage .device.media.carded {
    width: var(--marker);
    padding: 0 2px;
  }
  .stage .device.media.carded span {
    display: none;
  }
  .no-notes.edits .device.playing {
    width: var(--marker);
    padding: 0 2px;
  }
  .no-notes.edits .device.playing span {
    display: none;
  }
  .device .level {
    flex: none;
    width: calc(var(--marker) * 0.16 + 4px);
    height: calc(var(--marker) * 0.16 + 4px);
    margin-inline-end: calc(var(--marker) * 0.08 + 2px);
    border-radius: 50%;
  }
  .device.picture {
    width: calc(var(--marker) * 3.2);
    height: calc(var(--marker) * 1.8);
    padding: 0;
    overflow: hidden;
    border-radius: 8px;
    background: #23272e;
    box-shadow:
      0 0 0 2px var(--ph-surface),
      0 2px 8px rgba(0, 0, 0, 0.4);
  }
  .device.picture.motion {
    box-shadow:
      0 0 0 3px var(--ph-error),
      0 2px 8px rgba(0, 0, 0, 0.4);
  }
  .device.picture exo-floor-planner-camera {
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .device.outlined.outlined.outlined {
    box-shadow:
      0 1px 3px rgba(0, 0, 0, 0.28),
      0 0 0 calc(var(--marker) * 0.04 + 1.5px) var(--line);
  }
  /* A tint can only come from a condition here. */
  .device.problem:not(.tinted) {
    background: var(--ph-surface);
    color: var(--ph-text-2);
  }
  .device.problem {
    box-shadow: 0 0 0 1.5px var(--ph-error);
  }
  /** Only the editor shows it, so that one can select it. */
  .device.unseen:not(.selected) {
    opacity: 0.4;
  }
  .device.planned {
    outline: 2px dashed var(--ph-text-2);
    outline-offset: -2px;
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
  .marks {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .marks g {
    --mark: var(--ph-accent);
  }
  .marks g.on {
    --mark: var(--ph-on);
  }
  .marks g[hidden] {
    display: none;
  }
  .marks path {
    fill: none;
    stroke: var(--mark);
    stroke-width: var(--line);
    stroke-linejoin: round;
  }
  /* The line is visible on every floor. */
  .marks .edge {
    stroke: var(--ph-surface);
    stroke-width: calc(var(--line) + 2.5px);
    opacity: 0.8;
  }
  .marks .on .line {
    fill: color-mix(in srgb, var(--mark) 22%, transparent);
  }
  .marks .glow .line {
    fill: color-mix(in srgb, var(--mark) 35%, transparent);
    stroke-width: calc(var(--line) * 2 + 4px);
    filter: blur(4px);
  }
  .marks circle {
    fill: var(--mark);
    stroke: var(--ph-surface);
    stroke-width: 2.5;
    filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.5));
  }
  .leads {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .leads path {
    fill: var(--ph-surface);
    stroke: var(--ph-surface);
    stroke-width: 1.5;
    filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.7));
  }
  .way {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .way path {
    fill: none;
    stroke: var(--ph-error);
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 2 9;
    animation: way 0.9s linear infinite;
  }
  @keyframes way {
    to {
      stroke-dashoffset: -11;
    }
  }
  .pin {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 2;
    width: 52px;
    height: 52px;
    pointer-events: none;
  }
  .pin::before {
    content: "";
    position: absolute;
    inset: 0;
    border: 4px solid var(--ph-error);
    border-radius: 50%;
    animation: pin 1s ease-out infinite;
  }
  @keyframes pin {
    from {
      transform: scale(0.55);
    }
    to {
      transform: scale(1.25);
      opacity: 0.15;
    }
  }
  .pin.step::before {
    content: none;
  }
  .pin b {
    position: absolute;
    left: 50%;
    top: 50%;
    min-width: 28px;
    height: 28px;
    box-sizing: border-box;
    padding: 0 6px;
    border-radius: 14px;
    background: var(--ph-error);
    box-shadow:
      0 0 0 2px #fff,
      0 2px 8px rgba(0, 0, 0, 0.45);
    color: #fff;
    font-size: 15px;
    line-height: 28px;
    text-align: center;
    transform: translate(-50%, -50%);
  }
  @media (prefers-reduced-motion: reduce) {
    .way path,
    .pin::before {
      animation: none;
    }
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

/** For the elements that contain a view: the card and the page. */
export const switchStyles = css`
  /* A column again: in some dashboards the card only has a least height, and then 100% of it
     would be nothing. */
  .plan-view {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  .floor-mark {
    display: inline-block;
    min-width: 18px;
    height: 18px;
    margin-inline-start: 6px;
    padding: 0 5px;
    box-sizing: border-box;
    border-radius: 9px;
    background: var(--ph-error);
    color: #fff;
    font-size: 11px;
    font-style: normal;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
  }
  .floor-mark.quiet {
    background: var(--ph-line);
    color: var(--ph-text);
    font-weight: 500;
  }
  .above {
    position: absolute;
    top: 10px;
    left: 10px;
    z-index: 3;
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: calc(100% - 20px);
    pointer-events: none;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px;
  }
  .chips > * {
    pointer-events: auto;
  }
  .alarm-chip {
    display: flex;
    max-width: 100%;
    overflow: hidden;
    border-radius: 22px;
    background: var(--ph-surface);
    color: var(--ph-text-2);
    box-shadow:
      0 0 0 1px var(--ph-line),
      0 2px 8px rgba(0, 0, 0, 0.18);
    font-size: 14px;
  }
  .alarm-chip button {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 44px;
    min-height: 44px;
    padding: 0 11px;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 500;
    text-align: start;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .alarm-chip button:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -4px;
    border-radius: 22px;
  }
  .alarm-chip svg {
    flex: none;
    width: 22px;
    height: 22px;
    fill: currentColor;
  }
  .alarm-chip span {
    padding-inline-end: 4px;
  }
  .alarm-chip b {
    display: block;
    font-size: 13px;
    font-weight: 400;
  }
  .alarm-chip.armed {
    color: #2e8b57;
  }
  .alarm-chip.arming {
    background: #b86208;
    color: #fff;
  }
  .alarm-chip.pending,
  .alarm-chip.triggered {
    background: var(--ph-error);
    color: #fff;
  }
  .alarm-chip.triggered svg {
    animation: warn 0.7s ease-in-out infinite alternate;
  }
  .alarm-chip.problem {
    color: var(--ph-error);
  }
  .alarm-chip .show {
    border-inline-start: 1px solid rgba(255, 255, 255, 0.5);
  }
  @keyframes warn {
    to {
      transform: scale(1.18);
    }
  }
  /* The whole plan warns, so that one also sees it from the other side of the room. */
  .plan-view.warns::after {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 2;
    box-shadow: inset 0 0 0 5px var(--ph-error);
    pointer-events: none;
    animation: frame 0.9s ease-in-out infinite alternate;
  }
  @keyframes frame {
    to {
      opacity: 0.25;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .alarm-chip.triggered svg,
    .plan-view.warns::after {
      animation: none;
    }
  }
  .warnings {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    pointer-events: none;
  }
  .warning {
    display: flex;
    align-items: center;
    max-width: 100%;
    min-height: 44px;
    padding-inline-start: 12px;
    box-sizing: border-box;
    overflow: hidden;
    border-radius: 22px;
    background: #b86208;
    color: #fff;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
    font-size: 14px;
    pointer-events: auto;
  }
  .warning.danger {
    background: var(--ph-error);
  }
  .warning svg {
    flex: none;
    width: 22px;
    height: 22px;
    fill: currentColor;
  }
  .warning span {
    min-width: 0;
    padding: 5px 10px;
    overflow-wrap: anywhere;
  }
  .warning b {
    display: block;
    font-weight: 600;
  }
  .warning button {
    flex: none;
    min-width: 44px;
    min-height: 44px;
    padding: 0 11px;
    border: none;
    border-inline-start: 1px solid rgba(255, 255, 255, 0.5);
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }
  .warning button:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -4px;
    border-radius: 22px;
  }
  .heat-chip {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: none;
    border-radius: 22px;
    background: var(--ph-surface);
    color: var(--ph-text-2);
    box-shadow:
      0 0 0 1px var(--ph-line),
      0 2px 8px rgba(0, 0, 0, 0.18);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .heat-chip[aria-pressed="true"] {
    color: var(--ph-accent);
    box-shadow:
      0 0 0 2px var(--ph-accent),
      0 2px 8px rgba(0, 0, 0, 0.18);
  }
  .heat-chip:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -4px;
  }
  .people-chip {
    gap: 6px;
    width: auto;
    min-width: 44px;
    padding: 0 11px;
    font: inherit;
    font-size: 14px;
    font-weight: 500;
  }
  /* All of them next to each other on most phones. */
  @media (max-width: 480px) {
    .chips {
      gap: 4px;
    }
    /* One row that one can push to the side, so that it does not cover the plan. */
    .plan-view:not(.wide) .above {
      top: 0;
      right: 0;
      left: 0;
      gap: 0;
      max-width: none;
    }
    .plan-view:not(.wide) .warnings {
      padding: 0 10px;
    }
    .plan-view:not(.wide) .chips {
      flex-wrap: nowrap;
      gap: 6px;
      padding: 10px 10px 12px;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      pointer-events: auto;
      scrollbar-width: none;
    }
    .plan-view:not(.wide) .chips::-webkit-scrollbar {
      display: none;
    }
    .plan-view:not(.wide) .chips > * {
      flex: none;
    }
    .people-chip {
      gap: 3px;
      padding: 0 7px;
    }
  }
  .heat-chip svg {
    width: 22px;
    height: 22px;
    fill: currentColor;
  }
  /* The plan, and below it the legend of a heat map. */
  .plan-and-legend {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    /* Never smaller than the plan with its legend, or they would reach over what is below. */
    min-height: min-content;
  }
  exo-floor-planner-heat-legend {
    flex: none;
    border-top: 1px solid var(--ph-line);
  }
  exo-floor-planner-view-2d,
  exo-floor-planner-view-3d {
    flex: 1;
    min-width: 0;
    min-height: 200px;
  }
  /* On a phone, the devices of a room come from below. */
  exo-floor-planner-room-panel,
  exo-floor-planner-alarm,
  .side {
    flex: 0 1 auto;
    max-height: 320px;
    overflow: auto;
    overscroll-behavior: contain;
    border-top: 1px solid var(--ph-line);
  }
  .plan-view.wide {
    flex-direction: row;
  }
  exo-floor-planner-alarm,
  .side {
    max-height: 60%;
  }
  .plan-view.wide exo-floor-planner-room-panel,
  .plan-view.wide exo-floor-planner-alarm,
  .plan-view.wide .side {
    flex: 0 0 300px;
    /* The plan decides how high the card is, not a long list. */
    height: 0;
    min-height: 100%;
    max-height: none;
    border-top: none;
    border-inline-start: 1px solid var(--ph-line);
  }
  /* The modern look: a panel with round corners that lies on the plan. */
  .modern exo-floor-planner-room-panel,
  .modern exo-floor-planner-alarm,
  .modern .side {
    box-sizing: border-box;
    border-radius: 22px 22px 0 0;
  }
  .plan-view.wide.modern exo-floor-planner-room-panel,
  .plan-view.wide.modern exo-floor-planner-alarm,
  .plan-view.wide.modern .side {
    flex-basis: 372px;
    min-height: calc(100% - 20px);
    margin: 10px 10px 10px 0;
    border: 1px solid var(--ph-line);
    border-radius: 22px;
    box-shadow: 0 6px 24px rgba(5, 12, 28, 0.28);
  }
  .icon-button.switch {
    font: inherit;
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .icon-button.switch[aria-busy="true"] {
    opacity: 0.45;
  }
  .view-message {
    position: absolute;
    left: 50%;
    bottom: 16px;
    max-width: calc(100% - 32px);
    margin: 0;
    padding: 8px 16px;
    box-sizing: border-box;
    border-radius: 18px;
    background: #323232;
    color: #fff;
    transform: translateX(-50%);
  }
`;
