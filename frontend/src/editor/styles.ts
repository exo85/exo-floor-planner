import { css, type CSSResultGroup } from "lit";
import { iconButtons, planColors } from "../ui/theme.ts";
import { buttonFieldStyles } from "./button-fields.ts";
import { fieldStyles } from "./fields.ts";
import { finishStyles } from "./finish-fields.ts";
import { heatFieldStyles } from "./heat-fields.ts";
import { inspectorStyles } from "./inspector.ts";
import { modernEditor, toggleStyles } from "./modern.ts";
import { presetStyles } from "./preset-fields.ts";
import { sectionStyles } from "./section.ts";
import { reviewStyles } from "./review.ts";

const layout = css`
  :host {
    position: relative;
    display: block;
    height: 100%;
    color: var(--ph-text);
    background: var(--ph-surface);
    font-size: 14px;
  }
  [hidden] {
    display: none;
  }
  .editor {
    display: grid;
    grid-template: 56px minmax(0, 1fr) / 76px minmax(0, 1fr) 320px;
    grid-template-areas: "header header header" "tools main panel";
    height: 100%;
  }
  .editor.compact {
    grid-template: 56px minmax(0, 1fr) auto 60px / minmax(0, 1fr);
    grid-template-areas: "header" "main" "panel" "tools";
  }

  header {
    grid-area: header;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 0 8px;
    border-bottom: 1px solid var(--ph-line);
  }
  h1 {
    flex: 1;
    min-width: 0;
    margin: 0 8px;
    overflow: hidden;
    font-size: 18px;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  header .button {
    margin-inline-start: 8px;
  }
  header .icon-button[aria-pressed="true"] {
    color: var(--ph-accent);
  }
  .compact header .icon-button {
    width: 40px;
  }
  header .options {
    gap: 6px;
    padding: 0 8px 0 12px;
  }
  header .options[aria-expanded="true"] {
    border-color: var(--ph-accent);
    color: var(--ph-accent);
  }
  header .options svg:last-child {
    width: 20px;
  }
  .compact header .options {
    gap: 0;
    margin-inline-start: 4px;
    padding: 0 4px 0 8px;
  }
  .compact header .options span {
    display: none;
  }

  .tools {
    grid-area: tools;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px;
    border-inline-end: 1px solid var(--ph-line);
    overflow: auto;
    scrollbar-width: none;
  }
  .compact .tools {
    flex-direction: row;
    padding: 2px 4px;
    border: none;
    border-top: 1px solid var(--ph-line);
  }
  .tools button {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-width: 56px;
    height: 56px;
    padding: 0 2px;
    border: none;
    border-radius: 14px;
    background: none;
    color: var(--ph-text-2);
    font: inherit;
    font-size: 11px;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .compact .tools button {
    flex: 1 0 auto;
    min-width: 50px;
    padding: 0 4px;
  }
  .tools svg {
    width: 24px;
    height: 24px;
    fill: currentColor;
  }
  @media (hover: hover) {
    .tools button:hover {
      background: var(--ph-line);
    }
  }
  .tools button[aria-pressed="true"] {
    color: var(--ph-accent);
    box-shadow: inset 0 0 0 1.5px var(--ph-accent);
  }

  main {
    grid-area: main;
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }
  exo-floor-planner-editor-canvas {
    position: absolute;
    inset: 0;
  }
  /* Lies over the whole editor until the user has chosen what to import. */
  exo-floor-planner-import {
    position: absolute;
    inset: 0;
    z-index: 20;
    background: var(--ph-surface);
  }
  /* The live 3D view: beside the plan, or above it on a phone. */
  main.split exo-floor-planner-editor-canvas {
    right: 50%;
  }
  main.split exo-floor-planner-view-3d {
    position: absolute;
    inset: 0 0 0 50%;
    border-inline-start: 1px solid var(--ph-line);
  }
  .compact main.split exo-floor-planner-editor-canvas {
    top: 42%;
    right: 0;
  }
  .compact main.split exo-floor-planner-view-3d {
    inset: 0 0 58% 0;
    border: none;
    border-bottom: 1px solid var(--ph-line);
  }
  main.split .hint,
  main.split .floors {
    left: 25%;
    max-width: calc(50% - 16px);
  }
  .compact main.split .floors {
    left: 50%;
    max-width: calc(100% - 16px);
  }
  .compact main.split .hint {
    display: none;
  }
  .icon-button.letters {
    font: inherit;
    font-size: 15px;
    font-weight: 700;
  }
  .hint,
  .busy,
  .message {
    position: absolute;
    left: 50%;
    max-width: calc(100% - 32px);
    box-sizing: border-box;
    width: max-content;
    margin: 0;
    padding: 8px 16px;
    border-radius: 18px;
    transform: translateX(-50%);
    line-height: 1.4;
    pointer-events: none;
  }
  .hint {
    top: 8px;
    border: 1px solid var(--ph-line);
    background: var(--ph-surface);
    color: var(--ph-text-2);
    font-size: 13px;
    text-align: center;
  }
  .hint button {
    margin: -4px -8px -4px 8px;
    padding: 5px 12px;
    border: 1px solid var(--ph-accent);
    border-radius: 14px;
    background: none;
    color: var(--ph-accent);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
    pointer-events: auto;
  }
  .compact .hint {
    padding: 4px 12px;
    font-size: 12px;
  }
  .busy {
    top: 40%;
    display: flex;
    align-items: center;
    gap: 12px;
    background: var(--ph-surface);
    box-shadow: 0 2px 16px rgba(0, 0, 0, 0.3);
  }
  .busy .button {
    pointer-events: auto;
  }
  .message {
    bottom: 64px;
    background: #323232;
    color: #fff;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.3);
  }
  .message button {
    margin: -8px -10px -8px 6px;
    min-height: 44px;
    padding: 0 10px;
    border: none;
    background: none;
    color: #8fd8f0;
    font: inherit;
    font-weight: 600;
    pointer-events: auto;
    cursor: pointer;
  }
  .message.bad {
    background: var(--ph-error);
  }
  .spinner {
    width: 18px;
    height: 18px;
    border: 3px solid var(--ph-line);
    border-top-color: var(--ph-accent);
    border-radius: 50%;
    animation: spin 0.9s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .floors {
    position: absolute;
    left: 50%;
    bottom: 8px;
    display: flex;
    max-width: calc(100% - 16px);
    box-sizing: border-box;
    overflow-x: auto;
    border: 1px solid var(--ph-line);
    border-radius: 23px;
    background: var(--ph-surface);
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.12);
    transform: translateX(-50%);
    scrollbar-width: none;
  }
  .floor {
    flex: none;
    max-width: 180px;
    min-height: 44px;
    padding: 0 14px;
    overflow: hidden;
    border: none;
    border-radius: 22px;
    background: none;
    color: var(--ph-text-2);
    font: inherit;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }
  .floor[aria-pressed="true"] {
    color: var(--ph-accent);
    box-shadow: inset 0 0 0 1.5px var(--ph-accent);
  }

  aside {
    grid-area: panel;
    position: relative;
    overflow: auto;
    border-inline-start: 1px solid var(--ph-line);
    overscroll-behavior: contain;
  }
  .panel {
    padding: 12px 16px 24px;
  }
  .compact aside {
    max-height: 42vh;
    border: none;
    border-top: 1px solid var(--ph-line);
    border-radius: 16px 16px 0 0;
    box-shadow: 0 -2px 12px rgba(0, 0, 0, 0.15);
  }
  .hide {
    position: sticky;
    top: 0;
    z-index: 2;
    float: inline-end;
    background: var(--ph-surface);
  }
  /* The search field of a list is next to the button. */
  .compact .with-list .hide {
    top: 8px;
    margin: 12px 0 0 4px;
  }

  .menu-anchor {
    position: relative;
  }
  /* On a phone, there is only space for it from side to side of the window. */
  .compact header {
    position: relative;
  }
  .compact .menu-anchor {
    position: static;
  }
  .compact .menu {
    top: 52px;
    inset-inline-end: 8px;
    max-width: calc(100% - 16px);
  }
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 9;
  }
  .menu {
    position: absolute;
    top: 48px;
    inset-inline-end: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    width: max-content;
    max-height: calc(100vh - 124px);
    max-height: calc(100dvh - 124px);
    padding: 8px 0;
    overflow-y: auto;
    border-radius: 16px;
    background: var(--ph-surface);
    box-shadow: 0 4px 24px rgba(0, 0, 0, 0.3);
  }
  .menu hr {
    width: 100%;
    margin: 6px 0;
    border: none;
    border-top: 1px solid var(--ph-line);
  }
  .menu button,
  .menu .pick {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 44px;
    padding: 0 20px 0 16px;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  .menu svg {
    flex: none;
    width: 24px;
    height: 24px;
    fill: currentColor;
    color: var(--ph-text-2);
  }
  .menu .pick {
    cursor: default;
  }
  .menu .pick > span {
    flex: 1;
  }
  .menu .accent {
    width: 0;
    min-width: calc(100% - 32px);
    margin: 4px 16px 8px;
  }
  .menu select {
    height: 36px;
    padding: 0 8px;
    border: 1px solid var(--ph-line);
    border-radius: 10px;
    background: var(--ph-surface);
    color: inherit;
    font: inherit;
  }
  .menu .danger svg {
    color: inherit;
  }
  .menu button:hover {
    background: var(--ph-line);
  }
  .menu .danger,
  .bad {
    color: var(--ph-error);
  }

  .types {
    display: grid;
    gap: 4px;
    margin-bottom: 16px;
  }
  .compact .types {
    display: flex;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .types button {
    flex: none;
    min-height: 44px;
    padding: 0 14px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  .types button[aria-checked="true"] {
    border-color: var(--ph-accent);
    box-shadow: inset 0 0 0 1px var(--ph-accent);
    color: var(--ph-accent);
  }

  .wiring-kinds {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
    gap: 6px;
    margin-bottom: 16px;
  }
  .compact .wiring-kinds {
    display: flex;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .wiring-kinds button {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 84px;
    min-height: 44px;
    padding: 8px 4px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }
  .wiring-kinds button[aria-checked="true"] {
    border-color: var(--ph-accent);
    box-shadow: inset 0 0 0 1px var(--ph-accent);
  }
  .wiring-kinds svg {
    width: 24px;
    height: 24px;
    fill: currentColor;
  }
  .breakers {
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
  }
  .breaker {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 44px;
    padding: 4px 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  .breaker i {
    flex: none;
    width: 14px;
    height: 14px;
    border-radius: 4px;
  }
  .breaker span,
  .wired span {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .breaker small {
    color: var(--ph-text-2);
  }
  .breaker[aria-expanded="true"] span {
    font-weight: 600;
  }
  .breaker-fields {
    margin: 0 0 12px;
    padding: 8px 0 0 12px;
    border-inline-start: 2px solid var(--ph-line);
  }
  .wired {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .fences {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 6px;
    margin-bottom: 16px;
  }
  .fences button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    min-width: 0;
    padding: 8px 4px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 12px;
    text-align: center;
    overflow-wrap: anywhere;
    cursor: pointer;
  }
  .fences button[aria-checked="true"] {
    border-color: var(--ph-accent);
    box-shadow: inset 0 0 0 1px var(--ph-accent);
  }
  .fences svg {
    width: 56px;
    height: 56px;
    stroke-width: 0.5;
    stroke-linejoin: round;
  }
  .fences path {
    vector-effect: non-scaling-stroke;
  }

  .dialog {
    padding-top: 8px;
  }
  .buttons.end {
    justify-content: flex-end;
    margin-bottom: 0;
  }
  .pages {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 12px;
  }
  .pages button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 120px;
    padding: 8px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .pages button:hover {
    border-color: var(--ph-accent);
  }
  .pages img {
    max-width: 100%;
    max-height: 180px;
    background: #fff;
  }
  .versions button {
    display: flex;
    gap: 16px;
    align-items: baseline;
    width: 100%;
    min-height: 48px;
    padding: 0 12px;
    border: none;
    border-radius: 12px;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  .versions button:hover {
    background: var(--ph-line);
  }
  .versions span {
    color: var(--ph-text-2);
  }
  .problems {
    padding-inline-start: 20px;
    line-height: 1.6;
  }
  .keys {
    margin: 0;
  }
  .keys div {
    display: flex;
    gap: 16px;
    padding: 6px 0;
  }
  .keys dt {
    flex: 0 0 130px;
    font-weight: 500;
  }
  .keys dd {
    margin: 0;
    color: var(--ph-text-2);
  }
`;

export const editorStyles: CSSResultGroup = [
  planColors,
  iconButtons,
  fieldStyles,
  buttonFieldStyles,
  finishStyles,
  heatFieldStyles,
  inspectorStyles,
  sectionStyles,
  presetStyles,
  reviewStyles,
  layout,
  toggleStyles,
  modernEditor,
];
