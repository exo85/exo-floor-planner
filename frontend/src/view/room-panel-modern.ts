/** The modern look of the devices of a room. The rows themselves are in `room-panel.ts`. */
import { css } from "lit";

export const modernRoom = css`
  :host([modern]) header {
    flex-wrap: wrap;
  }
  :host([modern]) header > div {
    flex: 1;
    min-width: 0;
  }
  :host([modern]) p {
    margin: 0;
    padding: 0;
  }
  :host([modern]) .air {
    margin-top: 2px;
  }
  :host([modern]) .all-off,
  :host([modern]) .small,
  :host([modern]) .modes button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    padding: 0 14px;
    border: 1px solid var(--menu-edge);
    border-radius: 14px;
    background: var(--menu-button);
    color: var(--ph-text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  :host([modern]) .head-end {
    flex: 1 0 100%;
  }
  :host([modern]) .all-off {
    min-height: 44px;
    border-radius: 22px;
  }
  :host([modern]) .all-off svg {
    width: 18px;
    height: 18px;
    fill: currentColor;
  }
  @media (pointer: coarse) {
    :host([modern]) .small,
    :host([modern]) .modes button {
      min-height: 44px;
    }
  }
  :host([modern]) .small[disabled] {
    opacity: 0.45;
    cursor: default;
  }
  @media (hover: hover) {
    :host([modern]) .all-off:hover,
    :host([modern]) .small:hover:not([disabled]),
    :host([modern]) .text:hover,
    :host([modern]) .icon-button:hover:not([disabled]) {
      border-color: var(--ph-accent);
      background: var(--menu-button);
    }
  }
  :host([modern]) .part + .part {
    margin-top: 26px;
  }
  :host([modern]) .part-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
  }
  :host([modern]) h3 {
    margin: 0;
  }
  :host([modern]) ul {
    padding: 0;
  }
  :host([modern]) .row {
    gap: 0 10px;
    padding: 8px 0;
  }
  :host([modern]) .row + .row {
    border-top: 1px solid var(--ph-line);
  }
  :host([modern]) .name {
    flex: 1 1 96px;
    gap: 14px;
  }
  :host([modern]) .name i {
    width: 42px;
    height: 42px;
    background: var(--menu-button);
  }
  :host([modern]) .on .name i {
    background: var(--ph-on);
    color: #1d1405;
    box-shadow: 0 0 14px var(--menu-glow);
  }
  /* Somebody chose this colour for the device. */
  :host([modern]) .tinted .name i {
    background: var(--on);
    color: var(--on-text, #1d1d1d);
    box-shadow: none;
  }
  :host([modern]) .name b {
    font-size: 16px;
    font-weight: 600;
  }
  :host([modern]) .end {
    flex: none;
    max-width: 50%;
    color: var(--ph-text-2);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    text-align: end;
  }
  :host([modern]) .end:empty {
    display: none;
  }
  :host([modern]) .end em {
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-inline-end: 6px;
    border-radius: 50%;
  }
  :host([modern]) .problem .end {
    color: var(--ph-error);
  }
  :host([modern]) .slider,
  :host([modern]) .colors,
  :host([modern]) .buttons,
  :host([modern]) .modes,
  :host([modern]) .playing {
    flex: 1 0 100%;
    box-sizing: border-box;
    margin: 0;
    padding-inline: 56px 0;
  }
  :host([modern]) .slider span {
    flex: 0 0 48%;
    width: auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
    text-align: start;
  }
  :host([modern]) .slider input {
    height: 40px;
  }
  :host([modern]) .slider input::-webkit-slider-runnable-track {
    height: 9px;
    background: linear-gradient(
      to right,
      var(--fill, var(--menu-slider)) var(--part),
      var(--menu-track) var(--part)
    );
  }
  :host([modern]) .slider input::-moz-range-track {
    height: 9px;
    background: linear-gradient(
      to right,
      var(--fill, var(--menu-slider)) var(--part),
      var(--menu-track) var(--part)
    );
  }
  :host([modern]) .slider input::-webkit-slider-thumb {
    margin-top: -6.5px;
    background: var(--fill, var(--menu-slider));
  }
  :host([modern]) .slider input::-moz-range-thumb {
    background: var(--fill, var(--menu-slider));
  }
  :host([modern]) .warmth {
    --fill: var(--ph-on);
  }
  :host([modern]) .colors,
  :host([modern]) .buttons,
  :host([modern]) .modes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding-block: 4px 6px;
  }
  /* The dot is small, and what one can hit is large enough for a finger. */
  :host([modern]) .colors {
    gap: 0;
    margin-inline-start: -4px;
  }
  :host([modern]) .colors button {
    width: 40px;
    height: 44px;
    padding: 6px 4px;
    border: none;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  :host([modern]) .colors button::before {
    display: block;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--dot);
    box-shadow:
      inset 0 0 0 1px rgba(0, 0, 0, 0.12),
      0 0 10px var(--dot);
    content: "";
  }
  :host([modern]) .buttons:empty {
    display: none;
  }
  :host([modern]) .buttons .icon-button {
    width: 52px;
    height: 44px;
    border: 1px solid var(--menu-edge);
    border-radius: 14px;
    background: var(--menu-button);
    color: var(--ph-text);
  }
  :host([modern]) .target small {
    margin-inline-start: 6px;
    color: var(--ph-text-2);
    font-size: 14px;
  }
  :host([modern]) .target output {
    margin-inline-end: 6px;
    font-size: 19px;
    font-weight: 700;
  }
  :host([modern]) .modes button {
    border-radius: 22px;
    background: none;
    font-weight: 500;
  }
  :host([modern]) .modes button[aria-pressed="true"] {
    border-color: transparent;
    background: var(--menu-chosen);
    color: var(--menu-on-chosen);
    font-weight: 600;
  }
  :host([modern]) .playing {
    color: var(--ph-text-2);
    overflow-wrap: anywhere;
  }
  :host([modern]) .switch {
    width: 64px;
  }
  :host([modern]) .switch::before {
    inset: 5px 2px;
    border-radius: 17px;
    background: var(--menu-track);
    opacity: 1;
  }
  :host([modern]) .switch::after {
    top: 9px;
    left: 6px;
    width: 26px;
    height: 26px;
  }
  :host([modern]) .switch[aria-checked="true"]::before {
    background: var(--ph-on);
  }
  :host([modern]) .switch[aria-checked="true"]::after {
    transform: translateX(26px);
  }
  :host([modern]) .picture {
    margin: 4px 0 8px;
    border-radius: 16px;
  }
`;
