/** Sliders in the look of the plan. `--part` is how much is filled, `--on` its colour. */
import { css } from "lit";

export const sliders = css`
  .slider {
    display: flex;
    flex: 1 0 100%;
    align-items: center;
    gap: 12px;
    min-width: 0;
    margin: -6px 0 4px;
    box-sizing: border-box;
    padding-inline: 48px 8px;
  }
  .slider span {
    flex: none;
    width: 38px;
    font-size: 12px;
    color: var(--ph-text-2);
    text-align: end;
  }
  .slider input {
    flex: 1;
    min-width: 0;
    height: 36px;
    margin: 0;
    background: none;
    appearance: none;
    cursor: pointer;
  }
  .slider input::-webkit-slider-runnable-track {
    height: 8px;
    border-radius: 4px;
    background: linear-gradient(to right, var(--on) var(--part), var(--ph-line) var(--part));
  }
  .slider input::-moz-range-track {
    height: 8px;
    border-radius: 4px;
    background: linear-gradient(to right, var(--on) var(--part), var(--ph-line) var(--part));
  }
  .slider input::-webkit-slider-thumb {
    width: 22px;
    height: 22px;
    margin-top: -7px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
    appearance: none;
  }
  .slider input::-moz-range-thumb {
    width: 22px;
    height: 22px;
    border: none;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
  }
`;
