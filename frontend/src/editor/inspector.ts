/** The properties of what is selected, or of the floor when nothing is. */
import { overlapping } from "../core/hit-test.ts";
import {
  RAILINGS,
  addBalconyDoor,
  addBalconyPosts,
  doorPlace,
  isUpper,
  railingOf,
  setRailing,
} from "../core/balcony.ts";
import { lookSection, type LookHost } from "./look-fields.ts";
import { isRoofWindow } from "../core/leaning.ts";
import { slopeOver } from "../core/roof-windows.ts";
import { resizing } from "./own-models.ts";
import { inProportion } from "../core/model-shape.ts";
import { isCloth } from "../core/furniture/rolled.ts";
import { hasStairsBuild } from "../core/furniture/stairs.ts";
import { OWN_KITCHEN, START_KITCHEN } from "../core/furniture/own-kitchen.ts";
import { LENGTH_SYSTEMS, gridSteps } from "../core/lengths.ts";
import { kitchenFields, stairFields, stairsHint } from "./build-fields.ts";
import { currentUnit, metres, sizeText, surface } from "./lengths.ts";
import { css, html, nothing, type TemplateResult } from "lit";
import {
  commonThickness,
  freeSpot,
  resizeRoom,
  resizeWall,
  roomSize,
  setThickness,
  wallRun,
  type WallSide,
} from "../core/arrange.ts";
import { live } from "lit/directives/live.js";
import { toneColor } from "../core/colors.ts";
import { defaultTap, deviceState, domainOf } from "../core/device-state.ts";
import { givesLight, isLampPiece, pieceButtons } from "../core/piece-buttons.ts";
import { floorGeometry } from "../core/floor-geometry.ts";
import { furnitureParts, rolesOf } from "../core/furniture.ts";
import { FRONTS } from "../core/furniture/fronts.ts";
import { changeFront, doorsOf, frontOf, type PieceDoor } from "../core/piece-doors.ts";
import { area, pointInPolygon } from "../core/geometry/polygon.ts";
import { middle, normalizeDegrees, roundMm } from "../core/geometry/vec.ts";
import { isEmptyFloor, lineUp, moveFloor } from "../core/import/place.ts";
import { entitiesOnPlan } from "../core/locate.ts";
import { plannedKind, type PlannedKind } from "../core/planned.ts";
import { roofFields } from "./roof-fields.ts";
import { seerOf } from "../core/security.ts";
import { MOTION_DEFAULTS, newCamera } from "../core/sights.ts";
import {
  addDevice,
  copyItems,
  deleteItems,
  findItem,
  OPENING_DEFAULTS,
  removeFloor,
  reorderFloor,
  setFloorHeight,
  splitWall,
  updateFloor,
  updateItem,
  type ItemKind,
  type ItemRef,
  type ItemTypes,
} from "../core/ops.ts";
import { roomKey, type EnergySetup } from "../core/energy.ts";
import {
  canGroup,
  groupItems,
  groupOf,
  isMovable,
  turnItems,
  ungroupItems,
} from "../core/groups.ts";
import { freeOf, setLocked } from "../core/locks.ts";
import { isFence, isGate, isRun, sameLook, wholeFence } from "../core/fences.ts";
import { floorAbove, isOpen, isStairs, stairwell } from "../core/stairwell.ts";
import { canTurn, floorFinish, wallFinish } from "../core/surfaces.ts";
import { isCounter, isMeter } from "../core/periods.ts";
import { paintOf } from "../core/themes.ts";
import { THRESHOLD_COLORS, sortThresholds, usualThresholds } from "../core/thresholds.ts";
import { normalizeFloor, wallLength } from "../core/topology.ts";
import { pasteWired } from "../core/wiring.ts";
import { asSeen, canHaveWings, mirrored, ownWings, resizeWing, setWings } from "../core/wings.ts";
import {
  OPEN_WARNINGS,
  COUNT_PERIODS,
  DAYTIMES,
  DEVICE_DISPLAYS,
  DRAWER_PLACES,
  MOST_DOORS,
  OPENING_TYPES,
  MOST_WINGS,
  WING_KINDS,
  type Wing,
  type WingKind,
  THEMES,
  type CountPeriod,
  type Device,
  type DeviceCamera,
  type Furniture,
  type Ground,
  type Hole,
  type Opening,
  type Plan,
  type Room,
  type Threshold,
  type Wall,
  type Place,
  type WiringPoint,
} from "../core/types.ts";
import { areaName, motionSensorOf, placeableEntities } from "../data/entities.ts";
import type { HomeAssistant } from "../data/hass.ts";
import type { HomeUser } from "../data/users.ts";
import { deviceName, entityName } from "../data/names.ts";
import { t, type EditorTextKey } from "../i18n/editor.ts";
import { t as word } from "../i18n/wiring.ts";
import { confirm } from "../ui/confirm.ts";
import { entityIconPath, iconPath } from "../ui/icons.ts";
import type { EditorState } from "./editor-state.ts";
import { periodField, valueFields, valueNames } from "./value-fields.ts";
import {
  colorField,
  floorField,
  oneWallField,
  themeField,
  usedColors,
  wallField,
  turnField,
} from "./finish-fields.ts";
import { heatScaleFields, kindOf, roomSensorFields, sensorsOf } from "./heat-fields.ts";
import { buttonColorSection, buttonTextSection, type StyledButton } from "./button-fields.ts";
import {
  countField,
  button,
  checkField,
  linkField,
  numberField,
  unlessLocked,
  rangeField,
  selectField,
  textField,
} from "./fields.ts";
import { icon } from "./icons.ts";
import { peopleFields } from "./people-fields.ts";
import { homeMarkFields, pieceMarkFields } from "./mark-fields.ts";
import { presetFields } from "./preset-fields.ts";
import { choreSection } from "./chore-fields.ts";
import { travelSection } from "./travel-fields.ts";
import { screenSection } from "./screen-fields.ts";
import { floorSeenSection, rightsSection, seenSection } from "./rights-fields.ts";
import { sharedFields } from "./shared-fields.ts";
import { panelHead, section } from "./section.ts";
import { actionField, lightField } from "./light-fields.ts";
import type { Look } from "./tools/room-tools.ts";
import { renderMainBox, renderSupply } from "./supply-fields.ts";
import { deviceBreaker } from "./wiring-panel.ts";

export interface InspectorHost {
  readonly state: EditorState;
  readonly hass: HomeAssistant;
  readonly energySetup: EnergySetup;
  /** Null for somebody who may not decide who sees what. */
  readonly users: readonly HomeUser[] | null;
  /** Changes a socket, a switch or a lamp. */
  setWiring(id: string, patch: Partial<WiringPoint>): void;
  /** Deletes what is selected and not locked. */
  removeSelected(): void;
  /** Opens a list of entities. Returns null when nothing was chosen. */
  pickEntity(options: {
    title: string;
    area: string | null;
    filter: (entityId: string) => boolean;
    /** Also entities that nobody can put on the plan. */
    everything?: boolean;
  }): Promise<string | null>;
  /** The next two taps divide the room. */
  divideRoom(roomId: string): void;
  mergeSelectedRooms(): void;
  /** The next taps give other rooms the floor and the walls of this one. */
  copyLook(room: Room): void;
  /** Opens the catalogue to choose another piece for this place. */
  swapPiece(id: string): void;
  /** The next tap on the plan puts such a piece there. */
  placePiece(type: string): void;
  /** Shows a piece on its floor, and selects it. */
  showPiece(floorId: string, id: string): void;
  /** Sets a gate into the middle of a fence. */
  setGate(fence: Furniture): void;
  /** Asks for the floor where the selected things should go. */
  sendToFloor(): void;
  /** Cuts a hole for these stairs into the floor above. */
  openAbove(piece: Furniture): void;
  /** The next taps add rooms to the selection. */
  selectRooms(): void;
  /** The next taps add anything to the selection, or take it out. */
  selectMore(): void;
  readonly choosesMore: boolean;
  readonly choosesRooms: boolean;
  /** Back to the normal tool. */
  done(): void;
  findRooms(): void;
  /** Dragging moves the whole floor. */
  moveFloor(): void;
  /** Opens the list of files. */
  chooseImport(): void;
  /** Asks for a picture, and stores it. Returns its id, or null when nobody chose one. */
  choosePicture(): Promise<string | null>;
  /** Shows the house from outside in the small 3D picture. */
  showRoof(): void;
}

/** Changes a field. Typing in the same field again and again is one undo step. */
function set<K extends ItemKind>(
  { state }: InspectorHost,
  kind: K,
  id: string,
  patch: Partial<ItemTypes[K]>,
): void {
  state.commitFloor(updateItem(state.committedFloor, { kind, id }, patch), {
    merge: `${kind}.${id}.${Object.keys(patch).join()}`,
  });
}

/** What is locked stays, and stays selected. */
export function deleteSelection(state: EditorState): void {
  const { committedFloor, selection } = state;
  const free = freeOf(committedFloor, selection);
  if (free.length === 0) return;
  const select = selection.filter((ref) => !free.includes(ref));
  state.commitFloor(deleteItems(committedFloor, free), { select });
}

/** Whether all of it is locked. Null for walls and rooms, which nobody can lock. */
export function lockOf({ committedFloor, selection }: EditorState): boolean | null {
  if (selection.length === 0 || !selection.every(isMovable)) return null;
  return freeOf(committedFloor, selection).length === 0;
}

export function toggleLock(state: EditorState): void {
  const locked = lockOf(state);
  if (locked === null) return;
  state.commitFloor(setLocked(state.committedFloor, state.selection, !locked));
}

export function lockLabel(host: InspectorHost): string {
  const locked = lockOf(host.state);
  if (locked === null) return "";
  return t(locked ? "editor.unlock_name" : "editor.lock_name", { name: selectionName(host) });
}

/** What is selected, in words. */
export function selectionName({ state, hass }: InspectorHost): string {
  const { selection, floor } = state;
  if (selection.length > 1) return t("item.count", { count: selection.length });
  const [ref] = selection;
  if (!ref) return "";
  switch (ref.kind) {
    case "room":
      return findItem(floor, { kind: "room", id: ref.id })?.name || t("room.title");
    case "wall":
      return t("wall.title");
    case "opening": {
      const opening = findItem(floor, { kind: "opening", id: ref.id });
      return opening ? t(`type.${opening.type}`) : "";
    }
    case "ground":
      return findItem(floor, { kind: "ground", id: ref.id })?.name || t("ground.title");
    case "hole":
      return t("hole.title");
    case "furniture": {
      const piece = findItem(floor, { kind: "furniture", id: ref.id });
      return piece ? nameOfPiece(piece) : "";
    }
    case "device": {
      const device = findItem(floor, { kind: "device", id: ref.id });
      return device ? device.label || entityName(hass, device.entity_id) : "";
    }
    case "wiring": {
      const point = findItem(floor, { kind: "wiring", id: ref.id });
      return point ? point.label || word(`kind.${point.kind}`) : "";
    }
  }
}

export const deleteLabel = (host: InspectorHost): string =>
  t("editor.delete_name", { name: selectionName(host) });

/** Empty for what cannot be anywhere else, such as a door without its wall. */
export const duplicateLabel = (host: InspectorHost): string =>
  copyItems(host.state.committedFloor, host.state.selection)
    ? t("editor.duplicate_name", { name: selectionName(host) })
    : "";

export function duplicateSelection(state: EditorState): void {
  const clip = copyItems(state.committedFloor, state.selection);
  if (!clip) return;
  const at = [clip.center[0] + 0.5, clip.center[1] + 0.5] as const;
  const { floor, refs } = pasteWired(state.plan, state.committedFloor, clip, at);
  state.commitFloor(floor, { select: refs });
}

export function renderInspector(host: InspectorHost): TemplateResult {
  const { state } = host;
  const { selection, floor, single } = state;
  if (host.choosesMore) {
    // Short, because on a phone it covers what one wants to tap.
    return html`<h2>${t("select.more")}</h2>
      <p class="help" role="status">${t("select.count", { count: selection.length })}</p>
      <div class="buttons">${button(t("editor.done"), () => host.done(), { look: "main" })}</div>`;
  }
  if (selection.length === 0) return renderFloorSettings(host);
  if (!single) {
    if (selection.every((r) => r.kind === "room")) return renderRooms(host);
    return renderMany(host);
  }
  switch (single.kind) {
    case "room": {
      const room = findItem(floor, { kind: "room", id: single.id });
      return room ? renderRoom(host, room) : html``;
    }
    case "wall": {
      const wall = findItem(floor, { kind: "wall", id: single.id });
      return wall ? renderWall(host, wall) : html``;
    }
    case "opening": {
      const opening = findItem(floor, { kind: "opening", id: single.id });
      return opening ? renderOpening(host, opening) : html``;
    }
    case "ground": {
      const ground = findItem(floor, { kind: "ground", id: single.id });
      return ground ? renderGround(host, ground) : html``;
    }
    case "hole": {
      const hole = findItem(floor, { kind: "hole", id: single.id });
      return hole ? renderHole(host, hole) : html``;
    }
    case "furniture": {
      const piece = findItem(floor, { kind: "furniture", id: single.id });
      return piece ? renderFurniture(host, piece) : html``;
    }
    case "device": {
      const device = findItem(floor, { kind: "device", id: single.id });
      return device ? renderDevice(host, device) : html``;
    }
    case "wiring":
      // These can only be selected with their own tool, which has its own panel.
      return html``;
  }
}

/** Several things. What they have in common can be changed for all of them at once. */
function renderMany(host: InspectorHost): TemplateResult {
  const { state, hass } = host;
  const { selection, floor } = state;
  const isGroup = groupOf(floor, selection[0]!) !== null && !canGroup(floor, selection);
  const count = selection.length;
  return html`${panelHead(t(isGroup ? "group.title" : "item.many", { count }))}
    <div class="buttons">
      ${
        canGroup(floor, selection)
          ? button(t("group.make"), () => groupSelection(state), { icon: "group", look: "main" })
          : nothing
      }
      ${
        selection.some((ref) => groupOf(floor, ref) !== null)
          ? button(t("group.open"), () => ungroupSelection(state), { icon: "ungroup" })
          : nothing
      }
      ${
        selection.every(isMovable)
          ? button(t("furniture.turn"), () => turnSelection(state, 90), {
              icon: "turn",
              disabled: lockOf(state) === true,
            })
          : nothing
      }
    </div>
    ${isGroup ? html`<p class="help">${t("group.help")}</p>` : nothing}
    ${
      selection.every(isMovable)
        ? html`<p class="help">${t("shared.help")}</p>
            ${sharedFields(state, hass)}`
        : nothing
    }
    ${renderItemButtons(host, true)}`;
}

export function groupSelection(state: EditorState): void {
  const { committedFloor, selection } = state;
  if (canGroup(committedFloor, selection)) state.commitFloor(groupItems(committedFloor, selection));
}

export function ungroupSelection(state: EditorState): void {
  const { committedFloor, selection } = state;
  if (selection.some((ref) => groupOf(committedFloor, ref) !== null)) {
    state.commitFloor(ungroupItems(committedFloor, selection));
  }
}

export const renderItemButtons = (host: InspectorHost, canCopy: boolean): TemplateResult => {
  const { state } = host;
  // A door can not go anywhere without its wall.
  const canGo = state.plan.floors.length > 1 && state.selection.some((r) => r.kind !== "opening");
  const locked = lockOf(state);
  return html`${seenSection(host, state.selection)}
    ${locked ? html`<p class="help">${t("item.locked_help")}</p>` : nothing}
    <div class="buttons">
      ${
        locked === null
          ? nothing
          : button(t(locked ? "item.unlock" : "item.lock"), () => toggleLock(state), {
              icon: locked ? "unlock" : "lock",
            })
      }
      ${
        state.selection.every(isMovable)
          ? button(t("select.more"), () => host.selectMore(), { icon: "plus" })
          : nothing
      }
      ${
        canCopy
          ? button(t("item.duplicate"), () => duplicateSelection(state), { icon: "copy" })
          : nothing
      }
      ${canGo ? button(t("item.to_floor"), () => host.sendToFloor(), { icon: "floors" }) : nothing}
      ${button(t("item.delete"), () => host.removeSelected(), {
        icon: "delete",
        look: "danger",
        disabled: locked === true,
      })}
    </div>`;
};

// ---------------------------------------------------------------------------------------
// Floor and plan

function renderFloorSettings(host: InspectorHost): TemplateResult {
  const { state, hass } = host;
  const { floor, plan } = state;
  const index = plan.floors.findIndex((f) => f.id === floor.id);
  const change = (patch: Partial<typeof floor>, merge: string): void =>
    state.commit(
      updateFloor(plan, floor.id, (f) => ({ ...f, ...patch })),
      { merge: `floor.${merge}` },
    );
  const thickness = (side: WallSide, label: string): TemplateResult | typeof nothing => {
    const now = commonThickness(floor, side);
    return now === null
      ? nothing
      : numberField({
          label,
          value: now * 100,
          unit: "cm",
          digits: 1,
          min: 1,
          max: 200,
          change: (cm) =>
            state.commitFloor(setThickness(state.committedFloor, side, cm / 100), {
              merge: `walls.${side}`,
            }),
        });
  };
  const haFloors = Object.values(hass.floors ?? {}).sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
  const remove = async (): Promise<void> => {
    const ok = await confirm({
      title: t("floor.delete"),
      text: t("floor.delete_text", { name: floor.name }),
      confirm: t("item.delete"),
      danger: true,
    });
    if (ok) state.commit(removeFloor(state.plan, floor.id), { select: [] });
  };
  const lineUpWithBelow = (): void => {
    const by = state.floorBelow && lineUp(state.committedFloor, state.floorBelow);
    if (by) state.commitFloor(moveFloor(state.committedFloor, by));
  };
  const hasBelow = Boolean(state.floorBelow?.walls.length);
  const basics = html`${textField({
      label: t("floor.name"),
      value: floor.name,
      change: (name) => change({ name }, "name"),
    })}
    ${numberField({
      label: t("floor.height"),
      value: floor.height,
      min: 0.1,
      max: 20,
      change: (height) =>
        state.commit(setFloorHeight(plan, floor.id, height), { merge: "floor.height" }),
    })}
    <div class="row">
      ${thickness("outer", t("floor.outer_walls"))} ${thickness("inner", t("floor.inner_walls"))}
    </div>
    ${
      haFloors.length > 0
        ? selectField({
            label: t("floor.ha_floor"),
            value: floor.ha_floor_id ?? "",
            options: [
              { value: "", label: t("room.no_area") },
              ...haFloors.map((f) => ({ value: f.floor_id, label: f.name })),
            ],
            change: (id) => change({ ha_floor_id: id || null }, "ha_floor"),
          })
        : nothing
    }
    ${
      index > 0
        ? checkField({
            label: t("floor.show_below"),
            value: state.showBelow,
            change: (showBelow) => state.set({ showBelow }),
          })
        : nothing
    }`;
  const arrange = html`${
    floor.walls.length > 0
      ? html`<div class="buttons">
          ${button(t("rooms.find"), () => host.findRooms())}
          ${hasBelow ? button(t("floor.line_up"), lineUpWithBelow) : nothing}
          ${plan.floors.length > 1 ? button(t("floor.move_all"), () => host.moveFloor()) : nothing}
        </div>`
      : nothing
  }
  ${
    plan.floors.length > 1
      ? html`<div class="buttons">
          ${button(t("floor.up"), () => state.commit(reorderFloor(plan, floor.id, 1)), {
            icon: "up",
            disabled: index === plan.floors.length - 1,
          })}
          ${button(t("floor.down"), () => state.commit(reorderFloor(plan, floor.id, -1)), {
            icon: "down",
            disabled: index === 0,
          })}
          ${button(t("floor.delete"), () => void remove(), { icon: "delete", look: "danger" })}
        </div>`
      : nothing
  }`;
  const home = html`${textField({
      label: t("plan.name"),
      value: plan.name,
      change: (name) => state.commit({ ...plan, name }, { merge: "plan.name" }),
    })}
    ${numberField({
      label: t("plan.north"),
      value: plan.north,
      unit: "°",
      digits: 0,
      min: -360,
      max: 360,
      change: (north) =>
        state.commit({ ...plan, north: normalizeDegrees(north) }, { merge: "plan.north" }),
    })}
    <p class="help">${t("plan.north_help")}</p>
    ${selectField({
      label: t("plan.grid"),
      value: String(state.grid),
      options: gridSteps(currentUnit()).map(({ value, label }) => ({
        value: String(value),
        label,
      })),
      change: (grid) => state.set({ grid: Number(grid) }),
    })}
    ${selectField({
      label: t("plan.lengths"),
      value: plan.lengths,
      options: LENGTH_SYSTEMS.map((value) => ({ value, label: t(`lengths.${value}`) })),
      change: (lengths) => state.commit({ ...plan, lengths }),
    })}`;
  const alarm = html`${linkField({
      label: t("plan.alarm"),
      value: plan.alarm_entity ? entityName(hass, plan.alarm_entity) : null,
      placeholder: t("field.choose"),
      clearLabel: t("field.clear", {
        name: plan.alarm_entity ? entityName(hass, plan.alarm_entity) : "",
      }),
      clear: () => state.commit({ ...plan, alarm_entity: null }),
      choose: () => {
        void host
          .pickEntity({
            title: t("plan.alarm"),
            area: null,
            filter: (id) => domainOf(id) === "alarm_control_panel",
          })
          .then((entity) => {
            if (entity) state.commit({ ...state.plan, alarm_entity: entity });
            return entity;
          });
      },
    })}
    <p class="help">${t("plan.alarm_help")}</p>
    ${selectField({
      label: t("plan.warn_open"),
      value: plan.warn_open,
      options: OPEN_WARNINGS.map((value) => ({ value, label: t(`warn_open.${value}`) })),
      change: (warn_open) => state.commit({ ...plan, warn_open }, { merge: "plan.warn_open" }),
    })}
    <p class="help">${t("plan.warn_open_help")}</p>`;
  const theme = html`${themeField(plan.theme, (theme) => state.commit({ ...plan, theme }, { merge: "plan.theme" }))}
    ${selectField({
      label: t("plan.theme_night"),
      value: plan.theme_night ?? "",
      options: [
        { value: "", label: t("plan.theme_same") },
        ...THEMES.map((value) => ({ value, label: t(`theme.${value}`) })),
      ],
      change: (theme) =>
        state.commit({ ...plan, theme_night: theme || null }, { merge: "plan.theme_night" }),
    })}
    ${selectField({
      label: t("plan.daytime"),
      value: plan.daytime,
      options: DAYTIMES.map((value) => ({ value, label: t(`plan.daytime_${value}`) })),
      change: (daytime) => state.commit({ ...plan, daytime }, { merge: "plan.daytime" }),
    })}
    <p class="help">${t("plan.daytime_help")}</p>
    ${selectField({
      label: t("plan.weather"),
      value: plan.weather,
      options: [
        { value: "auto", label: t("plan.weather_auto") },
        { value: "off", label: t("plan.weather_off") },
        ...[...new Set([...Object.keys(hass.states), plan.weather])]
          .filter((id) => domainOf(id) === "weather")
          .map((value) => ({ value, label: entityName(hass, value) })),
      ],
      change: (weather) => state.commit({ ...plan, weather }, { merge: "plan.weather" }),
    })}
    <p class="help">${t("plan.weather_help")}</p>
    ${checkField({
      label: t("plan.sunlight"),
      value: plan.sunlight,
      change: (sunlight) => state.commit({ ...plan, sunlight }),
    })}
    ${
      [plan.theme, plan.theme_night].some(
        (theme) => theme && paintOf(theme, null, false).takesAccent,
      )
        ? colorField({
            label: t("plan.accent"),
            value: plan.accent,
            standard: paintOf(plan.theme, null, false).top,
            used: usedColors(plan),
            change: (accent) => state.commit({ ...plan, accent }, { merge: "plan.accent" }),
          })
        : nothing
    }
    <p class="help">${t("plan.theme_help")}</p>`;
  return html`
    ${
      isEmptyFloor(floor)
        ? html`<p class="help">${t("floor.empty_text")}</p>
            <div class="buttons">
              ${button(t("picture.add"), () => host.chooseImport(), { icon: "picture" })}
            </div>`
        : nothing
    }
    ${panelHead(t("floor.title"))}
    ${section("floor", t("floor.basics"), basics, {
      icon: "ruler",
      open: true,
      hint: `${floor.name}, ${metres(floor.height)}`,
    })}
    ${
      floor.walls.length > 0 || plan.floors.length > 1
        ? section("arrange", t("floor.arrange"), arrange, { icon: "floors" })
        : nothing
    }
    ${
      floor.walls.length > 0
        ? section(
            "outside",
            t("floor.outside"),
            html`${wallField(
              t("floor.outside_material"),
              floor.outside_material,
              floor.outside_color,
              (outside_material) => change({ outside_material, outside_color: null }, "outside"),
            )}
            ${colorField({
              label: t("floor.outside_color"),
              value: floor.outside_color,
              standard: wallFinish(floor.outside_material, null).base,
              used: usedColors(plan),
              change: (outside_color) => change({ outside_color }, "outside_color"),
            })}
            ${
              canTurn("wall", floor.outside_material)
                ? turnField(t("texture.turn"), floor.outside_turn, (outside_turn) =>
                    change({ outside_turn }, "outside_turn"),
                  )
                : nothing
            }`,
            { icon: "outside", hint: t(`wall_material.${floor.outside_material}`) },
          )
        : nothing
    }
    ${
      floor.walls.length > 0 || floor.rooms.length > 0 || state.floorBelow?.rooms.length
        ? section(
            "roof",
            t("roof.title"),
            roofFields({
              floor,
              used: usedColors(plan),
              change: (roof, merge) => {
                change({ roof }, merge);
                host.showRoof();
              },
              show: () => host.showRoof(),
            }),
            { icon: "roof", hint: t(`roof.${floor.roof?.style ?? "none"}`) },
          )
        : nothing
    }
    ${floorSeenSection(host)}
    <h2 id="home-settings">${t("plan.title")}</h2>
    ${section("home", t("plan.basics"), home, {
      icon: "home",
      hint: `${plan.name}, ${plan.north}°`,
    })}
    ${section("theme", t("plan.theme"), theme, {
      icon: "theme",
      hint: t(`theme.${plan.theme}`),
    })}
    ${homeMarkFields(plan, (patch, merge) => state.commit({ ...state.plan, ...patch }, { merge }))}
    ${presetFields({
      hass,
      plan,
      pick: (title, filter) => host.pickEntity({ title, area: null, filter, everything: true }),
      change: (change, merge) =>
        state.commit(
          { ...state.plan, presets: change(state.plan.presets) },
          merge ? { merge: `presets.${merge}` } : {},
        ),
    })}
    ${section("alarm", t("plan.alarm_box"), alarm, {
      icon: "alarm",
      hint: plan.alarm_entity ? entityName(hass, plan.alarm_entity) : null,
    })}
    ${renderSupply(host)}
    ${peopleFields({
      hass,
      plan,
      used: usedColors(plan),
      pick: (title, filter) => host.pickEntity({ title, area: null, filter, everything: true }),
      change: (people, merge) =>
        state.commit({ ...state.plan, people }, merge ? { merge: `people.${merge}` } : {}),
    })}
    ${heatScaleFields({
      hass,
      heat: plan.heat,
      change: (heat, merge) =>
        state.commit({ ...state.plan, heat }, merge ? { merge: `heat.${merge}` } : {}),
    })}
    ${rightsSection(host)}
  `;
}

// ---------------------------------------------------------------------------------------
// Rooms

function renderRoom(host: InspectorHost, room: Room): TemplateResult {
  const { state, hass } = host;
  const { floor } = state;
  const size = roomSize(floor, room);
  const space = floorGeometry(floor).rooms.find((r) => r.room.id === room.id)?.area ?? 0;
  const areas = Object.values(hass.areas ?? {}).sort((a, b) => a.name.localeCompare(b.name));
  const resize = (to: { width?: number; depth?: number }): void => {
    const now = state.committedFloor;
    const current = findItem(now, { kind: "room", id: room.id });
    if (current) state.commitFloor(normalizeFloor(resizeRoom(now, current, to)));
  };
  const link = (id: string): void => {
    const name = id ? areaName(hass, id) : null;
    set(host, "room", room.id, {
      area_id: id || null,
      // A room without a name gets the name of the area.
      ...(name && !room.name ? { name } : {}),
    });
  };
  const basics = html`${
      areas.length > 0
        ? selectField({
            label: t("room.area"),
            value: room.area_id ?? "",
            options: [
              { value: "", label: t("room.no_area") },
              ...areas.map((a) => ({ value: a.area_id, label: a.name })),
            ],
            change: link,
          })
        : nothing
    }
    ${textField({
      label: t("room.name"),
      value: room.name,
      change: (name) => set(host, "room", room.id, { name }),
    })}
    ${renderNamePlace(room, () => set(host, "room", room.id, { name_at: null }))}
    ${
      size
        ? html`<div class="row">
            ${numberField({
              label: t("room.width"),
              value: size.width,
              min: 0.2,
              max: 200,
              change: (width) => resize({ width }),
            })}
            ${numberField({
              label: t("room.depth"),
              value: size.depth,
              min: 0.2,
              max: 200,
              change: (depth) => resize({ depth }),
            })}
          </div>`
        : nothing
    }
    <p class="help">${t("room.surface")}: ${surface(space)}</p>`;
  const copy =
    floor.rooms.length > 1
      ? html`<div class="buttons">
          ${button(t("room.copy_look"), () => host.copyLook(room), { icon: "copy" })}
          ${button(t("room.floor_everywhere"), () => {
            const { floor_material, floor_color, floor_turn } = room;
            state.commitFloor({
              ...state.committedFloor,
              rooms: state.committedFloor.rooms.map((r) => ({
                ...r,
                floor_material,
                floor_color,
                floor_turn,
              })),
            });
          })}
          ${button(t("room.walls_everywhere"), () => {
            const { wall_material, wall_color, wall_turn } = room;
            state.commitFloor({
              ...state.committedFloor,
              rooms: state.committedFloor.rooms.map((r) => ({
                ...r,
                wall_material,
                wall_color,
                wall_turn,
              })),
            });
          })}
        </div>`
      : nothing;
  return html`
    ${panelHead(t("room.title"))}
    ${section("room", t("room.basics"), basics, {
      icon: "room",
      open: true,
      hint: [room.name, surface(space)].filter(Boolean).join(", "),
    })}
    ${renderLook(host, [room], (patch) => set(host, "room", room.id, patch), copy)}
    ${renderRoomDevices(host, room)}
    ${roomSensorFields({
      hass,
      room,
      found: sensorsOf(hass, state.plan, host.energySetup).get(roomKey(floor.id, room.id)),
      pick: (measure, title) =>
        host.pickEntity({
          title,
          area: room.area_id,
          filter: (id) => kindOf(hass.states[id]) === measure,
        }),
      change: (sensors) => set(host, "room", room.id, { sensors }),
    })}
    <div class="buttons">
      ${button(t("room.divide"), () => host.divideRoom(room.id))}
      ${
        floor.rooms.length > 1
          ? button(t("rooms.select_more"), () => host.selectRooms(), { icon: "plus" })
          : nothing
      }
    </div>
    ${renderItemButtons(host, true)}
  `;
}

/** Floor and walls of one room, or of several. Where these differ, a field says so. */
function renderLook(
  { state }: InspectorHost,
  rooms: readonly Room[],
  change: (patch: Partial<Look>) => void,
  /** Buttons for the look of other rooms. */
  more: unknown = nothing,
): TemplateResult {
  const [first] = rooms;
  /** Undefined when not all of them have the same. */
  const common = <K extends keyof Look>(key: K): Look[K] | undefined =>
    rooms.every((r) => r[key] === first![key]) ? first![key] : undefined;
  const floor = common("floor_material");
  const floorColor = common("floor_color");
  const wall = common("wall_material");
  const wallColor = common("wall_color");
  const used = usedColors(state.plan);
  const turnOf = (key: "floor_turn" | "wall_turn"): number => common(key) ?? first![key];
  const turnLabel = (what: "floor" | "wall"): string =>
    common(`${what}_turn`) === undefined
      ? `${t(`texture.turn_${what}`)} (${t("rooms.different")})`
      : t(`texture.turn_${what}`);
  const content = html`${floorField(floor ?? null, floorColor ?? null, (floor_material) =>
    // Another floor starts with its usual colour.
    change({ floor_material, floor_color: null }),
  )}
  ${colorField({
    label: t("room.floor_color"),
    value: floorColor ?? null,
    mixed: floorColor === undefined,
    standard: floorFinish(floor ?? first!.floor_material, null).base,
    used,
    change: (floor_color) => change({ floor_color }),
  })}
  ${rooms.some((r) => canTurn("floor", r.floor_material)) ? turnField(turnLabel("floor"), turnOf("floor_turn"), (floor_turn) => change({ floor_turn })) : nothing}
  ${wallField(t("room.walls"), wall ?? null, wallColor ?? null, (wall_material) =>
    change({ wall_material, wall_color: null }),
  )}
  ${colorField({
    label: t("room.wall_color"),
    value: wallColor ?? null,
    mixed: wallColor === undefined,
    standard: wallFinish(wall ?? first!.wall_material, null).base,
    used,
    change: (wall_color) => change({ wall_color }),
  })}
  ${rooms.some((r) => canTurn("wall", r.wall_material)) ? turnField(turnLabel("wall"), turnOf("wall_turn"), (wall_turn) => change({ wall_turn })) : nothing}
  ${more}`;
  return section("look", t("room.look"), content, {
    icon: "texture",
    open: rooms.length > 1,
    hint: [floor && t(`material.${floor}`), wall && t(`wall_material.${wall}`)]
      .filter(Boolean)
      .join(", "),
  });
}

/** What several rooms have in common can be changed in one go. */
function renderRooms(host: InspectorHost): TemplateResult {
  const { state } = host;
  const rooms = state.floor.rooms.filter((r) => state.isSelected({ kind: "room", id: r.id }));
  const change = (patch: Partial<Look>): void => {
    let floor = state.committedFloor;
    for (const { id } of rooms) floor = updateItem(floor, { kind: "room", id }, patch);
    state.commitFloor(floor, {
      merge: `rooms.${rooms.map((r) => r.id).join()}.${Object.keys(patch).join()}`,
    });
  };
  return html`${panelHead(t("rooms.title", { count: rooms.length }))}
    <p class="help">${rooms.map((r) => r.name || t("room.title")).join(", ")}</p>
    <div class="buttons">
      ${
        host.choosesRooms
          ? button(t("editor.done"), () => host.done(), { look: "main" })
          : button(t("rooms.select_more"), () => host.selectRooms(), { icon: "plus" })
      }
    </div>
    ${renderLook(host, rooms, change)}
    <div class="buttons">${button(t("rooms.merge"), () => host.mergeSelectedRooms())}</div>
    ${renderItemButtons(host, true)}`;
}

/** Where people type a name, they also find out that they can move it. */
const renderNamePlace = (place: Place, reset: () => void): TemplateResult | typeof nothing =>
  place.name
    ? html`<p class="help">${t("room.name_help")}</p>
        ${
          place.name_at
            ? html`<div class="buttons">${button(t("room.name_reset"), reset)}</div>`
            : nothing
        }`
    : nothing;

function renderRoomDevices(host: InspectorHost, room: Room): TemplateResult {
  const { state, hass } = host;
  if (!room.area_id) {
    return section(
      "devices",
      t("room.devices"),
      html`<p class="help">${t("room.link_first")}</p>`,
      {
        icon: "device",
      },
    );
  }
  const placed = entitiesOnPlan(state.plan);
  const options = placeableEntities(hass).filter((o) => o.areaId === room.area_id);
  const open = options.filter((o) => !placed.has(o.id));
  // The room stays selected, so the next one can be placed right away.
  const place = (ids: readonly string[]): void => {
    let floor = state.committedFloor;
    for (const id of ids) {
      const spot = freeSpot(floor, room.id);
      if (spot) ({ floor } = addDevice(floor, id, spot, motionSensorOf(hass, id)));
    }
    state.commitFloor(floor);
  };
  const content = html`${options.length === 0 ? html`<p class="help">${t("room.no_devices")}</p>` : nothing}
    <ul class="devices">
      ${options.map((o) => {
        const done = placed.has(o.id);
        return html`<li>
          ${iconPath(entityIconPath(o.id, hass.states[o.id]))}
          <span>${o.name}</span>
          ${
            done
              ? html`<span class="done" role="img" aria-label=${t("room.placed")}
                  >${icon("check")}</span
                >`
              : html`<button
                  type="button"
                  class="icon-button"
                  aria-label=${t("room.place", { name: o.name })}
                  title=${t("room.place", { name: o.name })}
                  @click=${() => place([o.id])}
                >
                  ${icon("plus")}
                </button>`
          }
        </li>`;
      })}
    </ul>
    ${
      open.length > 1
        ? html`<div class="buttons">
            ${button(t("room.place_all"), () => place(open.map((o) => o.id)), { icon: "plus" })}
          </div>`
        : nothing
    }`;
  return section("devices", t("room.devices"), content, {
    icon: "device",
    hint: t("room.devices_placed", { count: options.length - open.length, all: options.length }),
  });
}

// ---------------------------------------------------------------------------------------
// Around the house

function renderGround(host: InspectorHost, ground: Ground): TemplateResult {
  const { state, hass } = host;
  const change = (patch: Partial<Ground>): void => set(host, "ground", ground.id, patch);
  const areas = Object.values(hass.areas ?? {}).sort((a, b) => a.name.localeCompare(b.name));
  const basics = html`${textField({
      label: t("room.name"),
      value: ground.name,
      change: (name) => change({ name }),
    })}
    ${renderNamePlace(ground, () => change({ name_at: null }))}
    ${
      areas.length > 0
        ? selectField({
            label: t("room.area"),
            value: ground.area_id ?? "",
            options: [
              { value: "", label: t("room.no_area") },
              ...areas.map((a) => ({ value: a.area_id, label: a.name })),
            ],
            change: (id) => change({ area_id: id || null }),
          })
        : nothing
    }
    <p class="help">${t("room.surface")}: ${surface(area(ground.points))}</p>
    ${numberField({
      label: t("ground.height"),
      value: ground.height * 100,
      unit: "cm",
      digits: 0,
      min: 0,
      max: 300,
      change: (cm) => change({ height: cm / 100 }),
    })}
    <p class="help">${t("ground.corners_help")}</p>`;
  const look = html`${floorField(
    ground.material,
    ground.color,
    (material) => change({ material, color: null }),
    t("ground.surface"),
  )}
  ${colorField({
    label: t("color.title"),
    value: ground.color,
    standard: floorFinish(ground.material, null).base,
    used: usedColors(state.plan),
    change: (color) => change({ color }),
  })}
  ${canTurn("floor", ground.material) ? turnField(t("texture.turn"), ground.turn, (turn) => change({ turn })) : nothing}`;
  return html`
    ${panelHead(t("ground.title"))}
    ${section("room", t("ground.basics"), basics, {
      icon: "ground",
      open: true,
      hint: [ground.name, surface(area(ground.points))].filter(Boolean).join(", "),
    })}
    ${isUpper(state.plan, state.floorId) ? renderBalcony(host, ground) : nothing}
    ${section("look", t("ground.look"), look, {
      icon: "texture",
      hint: t(`material.${ground.material}`),
    })}
    ${renderItemButtons(host, true)}
  `;
}

/** Its railing, the door to it, and what carries it. */
function renderBalcony(host: InspectorHost, { id }: Ground): TemplateResult {
  const { state } = host;
  const { floor, plan, floorId, floorBelow } = state;
  const now = railingOf(floor, id).find((f) => !isGate(f))?.type ?? "";
  const kinds: string[] = [...RAILINGS];
  if (now && !kinds.includes(now)) kinds.push(now);
  const door = doorPlace(floor, id) ? addBalconyDoor(floor, id) : null;
  const withPosts = addBalconyPosts(plan, floorId, id);
  const content = html`${selectField({
      label: t("balcony.railing"),
      value: now,
      options: [
        { value: "", label: t("balcony.no_railing") },
        ...kinds.map((type) => ({ value: type, label: pieceName(type) })),
      ],
      change: (type) => state.commitFloor(setRailing(floor, id, type || null)),
    })}
    <p class="help">${t("balcony.railing_help")}</p>
    <div class="buttons">
      ${
        door
          ? button(
              t("balcony.door"),
              () => state.commitFloor(door.floor, { select: [{ kind: "opening", id: door.id }] }),
              { icon: "opening" },
            )
          : nothing
      }
      ${withPosts ? button(t("balcony.posts"), () => state.commit(withPosts), { icon: "balcony" }) : nothing}
    </div>
    ${withPosts ? html`<p class="help">${t("balcony.posts_help", { floor: floorBelow?.name ?? "" })}</p>` : nothing}`;
  return section("balcony", t("balcony.title"), content, {
    icon: "balcony",
    open: true,
    hint: now ? pieceName(now) : t("balcony.no_railing"),
  });
}

function renderHole(host: InspectorHost, { points }: Hole): TemplateResult {
  const { floorBelow } = host.state;
  return html`<h2>${t("hole.title")}</h2>
    <p class="help">${t("room.surface")}: ${surface(area(points))}</p>
    <p class="help">
      ${floorBelow ? t("hole.shows", { floor: floorBelow.name }) : t("hole.nothing_below")}
      ${t("ground.corners_help")}
    </p>
    ${renderItemButtons(host, true)}`;
}

/** Stairs go up to the next floor, and need a hole there. */
function renderStairwell(host: InspectorHost, piece: Furniture): TemplateResult | typeof nothing {
  const { plan, floorId } = host.state;
  const above = isStairs(piece) ? floorAbove(plan, floorId) : null;
  if (!above) return nothing;
  return isOpen(above, stairwell(piece))
    ? html`<p class="help">${t("hole.is_open", { floor: above.name })}</p>`
    : html`<div class="buttons">
        ${button(t("hole.open_above", { floor: above.name }), () => host.openAbove(piece), {
          icon: "stairs",
        })}
      </div>`;
}

// ---------------------------------------------------------------------------------------
// Walls and openings

function renderWall(host: InspectorHost, wall: Wall): TemplateResult {
  const { state } = host;
  const thickenLine = (): void => {
    let floor = state.committedFloor;
    for (const { id } of wallRun(floor, wall.id)) {
      floor = updateItem(floor, { kind: "wall", id }, { thickness: wall.thickness });
    }
    state.commitFloor(floor);
  };
  const size = html`<div class="row">
      ${numberField({
        label: t("wall.length"),
        value: wallLength(wall),
        min: 0.05,
        max: 500,
        change: (length) => {
          const now = state.committedFloor;
          const current = findItem(now, { kind: "wall", id: wall.id });
          if (current) state.commitFloor(normalizeFloor(resizeWall(now, current, length)));
        },
      })}
      ${numberField({
        label: t("wall.thickness"),
        value: wall.thickness * 100,
        unit: "cm",
        digits: 1,
        min: 1,
        max: 200,
        change: (cm) => set(host, "wall", wall.id, { thickness: cm / 100 }),
      })}
    </div>
    ${checkField({
      label: t("wall.full_height"),
      value: wall.height === null,
      change: (full) => set(host, "wall", wall.id, { height: full ? null : 1.1 }),
    })}
    ${
      wall.height === null
        ? nothing
        : numberField({
            label: t("wall.height"),
            value: wall.height,
            min: 0.05,
            max: 50,
            change: (height) => set(host, "wall", wall.id, { height }),
          })
    }`;
  const look = html`${oneWallField(wall.material, wall.color, (material) => {
      set(host, "wall", wall.id, { material, color: null });
    })}
    ${colorField({
      label: t("wall.color"),
      value: wall.color,
      standard: wallFinish(wall.material ?? "paint", null).base,
      standardLabel: t(wall.material ? "furniture.default_color" : "wall.as_room"),
      used: usedColors(state.plan),
      change: (color) => set(host, "wall", wall.id, { color }),
    })}
    ${wall.material && canTurn("wall", wall.material) ? turnField(t("texture.turn"), wall.turn, (turn) => set(host, "wall", wall.id, { turn })) : nothing}
    <p class="help">${t("wall.look_help")}</p>`;
  return html`
    ${panelHead(t("wall.title"))}
    ${section("size", t("wall.size"), size, {
      icon: "ruler",
      open: true,
      hint: sizeText(wallLength(wall), wall.thickness),
    })}
    ${section("look", t("wall.look"), look, {
      icon: "texture",
      hint: wall.material ? t(`wall_material.${wall.material}`) : t("wall.as_room"),
    })}
    <div class="buttons">
      ${
        wallRun(state.floor, wall.id).length > 1
          ? button(t("wall.whole_line"), thickenLine)
          : nothing
      }
      ${button(t("wall.add_corner"), () =>
        state.commitFloor(splitWall(state.committedFloor, wall.id, middle(wall.a, wall.b))),
      )}
    </div>
    ${renderItemButtons(host, false)}
  `;
}

const CONTACT_CLASSES = new Set(["door", "window", "opening", "garage_door"]);

function renderOpening(host: InspectorHost, o: Opening): TemplateResult {
  const { state, hass } = host;
  const change = (patch: Partial<Opening>): void => set(host, "opening", o.id, patch);
  const area = roomAreaNear(host, o);
  const link = (
    field: "contact_entity" | "cover_entity" | "lock_entity",
    label: string,
    filter: (id: string) => boolean,
  ): TemplateResult => {
    const id = o[field];
    return linkField({
      label,
      value: id ? entityName(hass, id) : null,
      placeholder: t("field.choose"),
      clearLabel: t("field.clear", { name: id ? entityName(hass, id) : "" }),
      clear: () => change({ [field]: null }),
      choose: () => {
        void host.pickEntity({ title: label, area, filter }).then((entity) => {
          if (entity) change({ [field]: entity });
          return entity;
        });
      },
    });
  };
  const isContact = (id: string): boolean =>
    domainOf(id) === "binary_sensor" &&
    CONTACT_CLASSES.has(String(hass.states[id]?.attributes["device_class"]));
  const swings = o.type === "door" || o.type === "window";
  const isDrive = o.type === "garage_door" || o.type === "sliding_door";
  const size = html`${selectField({
      label: t("door.type"),
      value: o.type,
      options: OPENING_TYPES.map((value) => ({ value, label: t(`type.${value}`) })),
      change: (type) => {
        const { height, sill } = OPENING_DEFAULTS[type];
        change({ type, height, sill, ...(canHaveWings({ type }) ? {} : { wings: [] }) });
      },
    })}
    <div class="row">
      ${numberField({
        label: t("door.width"),
        value: o.width,
        min: 0.2,
        max: 50,
        change: (width) => change({ width }),
      })}
      ${numberField({
        label: t("door.height"),
        value: o.height,
        min: 0.1,
        max: 20,
        change: (height) => change({ height }),
      })}
    </div>
    ${
      o.type === "window" || o.sill > 0
        ? numberField({
            label: t("door.sill"),
            value: o.sill,
            min: 0,
            max: 20,
            change: (sill) => change({ sill }),
          })
        : nothing
    }
    ${
      o.type === "opening"
        ? nothing
        : html`<div class="buttons">
            ${
              swings || o.type === "sliding_door"
                ? button(t("door.flip_hinge"), () => flipHinge(state), { icon: "flipHinge" })
                : nothing
            }
            ${
              o.type === "sliding_door"
                ? nothing
                : button(t("door.flip_swing"), () => flipSwing(state), { icon: "flipSwing" })
            }
          </div>`
    }`;
  const wings = ownWings(o);
  const shapes = wings.map((w) => w.share / wings.reduce((sum, { share }) => sum + share, 0));
  const line = state.floor.walls.find((w) => w.id === o.wall_id);
  const { sides, order } = asSeen(line ?? { a: [0, 0], b: [1, 0] }, wings.length);
  const kindName = (kind: WingKind): string =>
    t(`wing.${kind === "left" || kind === "right" ? sides[kind] : kind}`);
  const setWing = (index: number, patch: Partial<Wing>): void =>
    change({ wings: wings.map((w, i) => (i === index ? { ...w, ...patch } : w)) });
  const parts = html`${selectField({
    label: t("wing.count"),
    value: String(Math.max(1, wings.length)),
    options: Array.from({ length: MOST_WINGS }, (_, i) => ({
      value: String(i + 1),
      label: String(i + 1),
    })),
    change: (count) => change({ wings: setWings(o, Number(count)) }),
  })}
  ${order.map((i, place) => {
    const wing = wings[i]!;
    const name = t("wing.name", { number: place + 1 });
    return html`<fieldset class="wing">
      <legend>${name}</legend>
      <div class="row">
        ${selectField({
          label: t("wing.kind"),
          value: wing.kind,
          options: WING_KINDS.map((value) => ({ value, label: kindName(value) })),
          change: (kind) => setWing(i, { kind }),
        })}
        ${numberField({
          label: t("door.width"),
          value: roundMm(o.width * shapes[i]!),
          min: 0.1,
          max: 50,
          change: (width) => change({ wings: resizeWing(o, i, width) }),
        })}
      </div>
      ${
        wing.kind === "fixed"
          ? nothing
          : linkField({
              label: t("door.contact"),
              value: wing.contact_entity ? entityName(hass, wing.contact_entity) : null,
              placeholder: t("field.choose"),
              clearLabel: t("field.clear", {
                name: wing.contact_entity ? entityName(hass, wing.contact_entity) : "",
              }),
              clear: () => setWing(i, { contact_entity: null }),
              choose: () => {
                const title = `${name}: ${t("door.contact")}`;
                void host.pickEntity({ title, area, filter: isContact }).then((entity) => {
                  if (entity) setWing(i, { contact_entity: entity });
                  return entity;
                });
              },
            })
      }
    </fieldset>`;
  })}
  ${wings.length > 0 ? html`<p class="help">${t("wing.help")}</p>` : nothing}`;
  const links = html`${link("contact_entity", t(wings.length > 0 ? "wing.contact_all" : "door.contact"), isContact)}
  ${link(
    "cover_entity",
    t(isDrive ? "door.cover" : "door.blind"),
    (id) => domainOf(id) === "cover",
  )}
  ${link("lock_entity", t("door.lock"), (id) => domainOf(id) === "lock")}`;
  return html`
    ${panelHead(t(`type.${o.type}`))}
    ${section("size", t("door.size"), size, {
      icon: "opening",
      open: true,
      hint: sizeText(o.width, o.height),
    })}
    ${
      canHaveWings(o)
        ? section("wings", t("wing.title"), parts, {
            icon: "flipHinge",
            open: wings.length > 0,
            hint: wings.length > 0 ? order.map((i) => kindName(wings[i]!.kind)).join(", ") : "1",
          })
        : nothing
    }
    ${
      o.type === "opening"
        ? nothing
        : section("links", t("door.links"), links, {
            icon: "sensor",
            open: true,
            hint: [o.contact_entity, o.cover_entity, o.lock_entity]
              .flatMap((id) => (id ? [entityName(hass, id)] : []))
              .join(", "),
          })
    }
    ${renderItemButtons(host, false)}
  `;
}

/** The area of a room next to an opening, to suggest its sensors first. */
function roomAreaNear({ state }: InspectorHost, o: Opening): string | null {
  const { floor } = state;
  const wall = floor.walls.find((w) => w.id === o.wall_id);
  if (!wall) return null;
  const beside = floor.rooms.filter((r) =>
    [wall.a, wall.b].every((p) => r.points.some((q) => q[0] === p[0] && q[1] === p[1])),
  );
  return beside.find((r) => r.area_id)?.area_id ?? null;
}

export function flipHinge(state: EditorState): void {
  flip(state, mirrored);
}

export function flipSwing(state: EditorState): void {
  flip(state, (o) => ({ swing: o.swing === "in" ? "out" : "in" }));
}

function flip(state: EditorState, change: (o: Opening) => Partial<Opening>): void {
  let floor = state.committedFloor;
  for (const { kind, id } of state.selection) {
    if (kind !== "opening") continue;
    const o = findItem(floor, { kind, id });
    if (o) floor = updateItem(floor, { kind, id }, change(o));
  }
  state.commitFloor(floor);
}

// ---------------------------------------------------------------------------------------
// Furniture

/** Calm ones, because walls are large. */

export function turnSelection(state: EditorState, by: number): void {
  const selection = freeOf(state.committedFloor, state.selection);
  if (state.selection.length > 1) {
    const movable = selection.filter(isMovable);
    if (movable.length > 0) state.commitFloor(turnItems(state.committedFloor, movable, by));
    return;
  }
  let floor = state.committedFloor;
  for (const { kind, id } of selection) {
    if (kind !== "furniture") continue;
    const f = findItem(floor, { kind, id });
    if (f) floor = updateItem(floor, { kind, id }, { rotation: normalizeDegrees(f.rotation + by) });
  }
  state.commitFloor(floor);
}

/** Own 3D models have the name of their file. */
export const nameOfPiece = ({ type, model }: Pick<Furniture, "type" | "model">): string =>
  model?.name || pieceName(type);
export const pieceName = (type: string): string => t(`piece.${type}` as EditorTextKey);
/** Other words that people may look for. */
export const pieceWords = (type: string): string => {
  const key = `words.${type}` as EditorTextKey;
  const words = t(key);
  return words === key ? "" : words;
};

/** "Left door", "Upper drawer", or with a number when there are more. */
function doorName(doors: readonly PieceDoor[], index: number): string {
  const { unit } = doors[index]!;
  if (unit !== undefined) {
    const own = doors.filter((d) => d.unit === unit);
    const name = doorName(
      own.map((d) => ({ ...d, unit: undefined })),
      own.indexOf(doors[index]!),
    );
    return `${t("kitchen.unit", { number: unit + 1 })}: ${name}`;
  }
  const { kind, parts } = doors[index]!;
  if (isCloth(kind)) return t("furniture.roll");
  if (kind === "vent") return t("furniture.vent");
  if (kind === "hatch") return t("furniture.hatch");
  const what = kind === "drawer" ? "drawer" : kind === "lid" ? "lid" : "door";
  if (doors.length === 1) return t(`furniture.${what}`);
  if (doors.length > 2) return t(`furniture.${what}_number`, { number: index + 1 });
  const other = doors[1 - index]!.parts[0]!;
  const beside = Math.abs(parts[0]!.x - other.x) > 0.05;
  return t(`furniture.${what}_${beside ? (index ? "right" : "left") : index ? "lower" : "upper"}`);
}

/** The colours of the top, the fronts and so on. */
function renderPartColors(
  f: Furniture,
  plan: Plan,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult | typeof nothing {
  const parts = furnitureParts(f);
  const roles = rolesOf(parts);
  if (roles.length === 0) return nothing;
  const used = usedColors(plan);
  return html`<h4>${t("part_color.title")}</h4>
    ${roles.map((role) => {
      const { tone } = parts.find((p) => p.role === role)!;
      return colorField({
        label: t(`part_color.${role}`),
        value: f.part_colors[role] ?? null,
        standard: toneColor(tone, f.color, f.wood_color),
        standardLabel: t("part_color.as_piece"),
        used,
        change: (color) => {
          const { [role]: _, ...others } = f.part_colors;
          change({ part_colors: color ? { ...others, [role]: color } : others });
        },
      });
    })}`;
}

/** How stairs and kitchens are built. */
function renderBuild(
  f: Furniture,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult | typeof nothing {
  if (hasStairsBuild(f)) {
    return section("stairs", t("stairs.title"), stairFields(f, change), {
      icon: "stairs",
      hint: stairsHint(f),
    });
  }
  if (f.type !== OWN_KITCHEN) return nothing;
  return section("kitchen", t("kitchen.title"), kitchenFields(f, change), {
    icon: "front",
    open: true,
    hint: t("kitchen.count", { count: (f.units ?? START_KITCHEN).length }),
  });
}

/** How many doors and drawers a cabinet has. */
function renderFront(
  f: Furniture,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult | typeof nothing {
  const front = frontOf(f);
  if (!front) return nothing;
  const count = (name: "doors" | "drawers"): TemplateResult =>
    countField({
      label: t(`furniture.${name}_count`),
      value: front[name],
      max: MOST_DOORS,
      change: (value) => change(changeFront(f, { [name]: value })),
    });
  const isChosen = f.doors !== null || f.drawers !== null || f.drawers_at !== null;
  const content = html`${FRONTS[f.type]!.low ? html`<p class="help">${t("furniture.front_help")}</p>` : nothing}
    <div class="row">${front.canHaveDoors ? count("doors") : nothing} ${count("drawers")}</div>
    ${
      front.doors > 0 && front.drawers > 0
        ? selectField({
            label: t("furniture.drawers_at"),
            value: f.drawers_at ?? "usual",
            options: (["usual", ...DRAWER_PLACES] as const).map((value) => ({
              value,
              label: t(`furniture.drawers_at.${value}`),
            })),
            change: (value) =>
              change(
                changeFront(f, {
                  // A piece that has both already keeps its number.
                  doors: front.doors,
                  drawers: front.drawers,
                  drawers_at: value === "usual" ? null : value,
                }),
              ),
          })
        : nothing
    }
    ${
      isChosen
        ? html`<div class="buttons">
            ${button(t("furniture.front_usual"), () =>
              change(changeFront(f, { doors: null, drawers: null, drawers_at: null })),
            )}
          </div>`
        : nothing
    }`;
  const counts = (["doors", "drawers"] as const)
    .filter((name) => front[name] > 0)
    .map((name) => `${t(`furniture.${name}_count`)}: ${front[name]}`);
  return section("front", t("furniture.front"), content, {
    icon: "front",
    hint: counts.join(", "),
  });
}

/** One sensor for each door that has one. */
function renderPieceDoors(
  host: InspectorHost,
  f: Furniture,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult | typeof nothing {
  const doors = doorsOf(furnitureParts(f));
  if (doors.length === 0) return nothing;
  const { hass, state } = host;
  const at = state.floor.rooms.find((r) => pointInPolygon([f.x, f.y], r.points));
  const set = (index: number, entity: string | null): void => {
    const all = Array.from({ length: Math.max(f.door_entities.length, index + 1) }, (_, i) =>
      i === index ? entity : (f.door_entities[i] ?? null),
    );
    while (all.length > 0 && all[all.length - 1] === null) all.pop();
    change({ door_entities: all });
  };
  // The cloth of an awning. Its motor also tells how far it is out.
  const rolls = isCloth(doors[0]!.kind);
  const vents = doors[0]!.kind === "vent";
  const hatch = doors[0]!.kind === "hatch";
  const domains = rolls ? ["cover", "switch", "input_boolean"] : ["binary_sensor", "cover"];
  const content = html`<p class="help">
      ${t(`furniture.${rolls ? "roll" : vents ? "vent" : hatch ? "hatch" : "doors"}_help`)}
    </p>
    ${(rolls ? doors.slice(0, 1) : doors).map((_, i) => {
      const sensor = f.door_entities[i] ?? null;
      const label = doorName(doors, i);
      return linkField({
        label,
        value: sensor ? entityName(hass, sensor) : null,
        placeholder: t("field.choose"),
        clearLabel: t("field.clear", { name: sensor ? entityName(hass, sensor) : "" }),
        clear: () => set(i, null),
        choose: () => {
          void host
            .pickEntity({
              title: label,
              area: at?.area_id ?? null,
              filter: (id) => domains.includes(domainOf(id)),
            })
            .then((entity) => {
              if (entity) set(i, entity);
              return entity;
            });
        },
      });
    })}`;
  // Without a motor, somebody rolls it in and out here.
  const byHand =
    rolls && !f.door_entities[0]
      ? html`${rangeField({
            label: t("furniture.out"),
            value: f.out,
            min: 0,
            max: 100,
            step: 5,
            shown: t("light.value", { value: f.out }),
            change: (out) => change({ out }),
          })}
          <div class="buttons">
            ${button(t("furniture.roll_out"), () => change({ out: 100 }))}
            ${button(t("furniture.roll_up"), () => change({ out: 0 }))}
          </div>`
      : hatch && !f.door_entities[0]
        ? checkField({
            label: t("furniture.hatch_open"),
            value: f.out >= 50,
            change: (open) => change({ out: open ? 100 : 0 }),
          })
        : nothing;
  return section(
    "piece_doors",
    t(
      rolls
        ? "furniture.awning"
        : vents
          ? "furniture.vent_title"
          : hatch
            ? "furniture.hatch"
            : "furniture.doors",
    ),
    html`${byHand} ${content}`,
    {
      icon: rolls ? "awning" : "sensor",
      open: rolls || vents || hatch,
      hint: f.door_entities.flatMap((id) => (id ? [entityName(hass, id)] : [])).join(", "),
    },
  );
}

/** For a fence, a hedge or a gate in it. */
function renderRun(host: InspectorHost, f: Furniture): TemplateResult {
  const { state } = host;
  const whole = wholeFence(state.floor, f.id);
  return html`<p class="help">${t(isGate(f) ? "fence.gate_help" : "fence.help")}</p>
    <div class="buttons">
      ${
        isFence(f)
          ? button(t("fence.set_gate"), () => host.setGate(f), { icon: "opening", look: "main" })
          : nothing
      }
      ${
        whole.length > 1
          ? html`${button(t("fence.same_look"), () =>
              state.commitFloor(sameLook(state.committedFloor, f.id)),
            )}
            ${button(t("fence.select_all", { count: whole.length }), () =>
              state.select(whole.map(({ id }): ItemRef => ({ kind: "furniture", id }))),
            )}`
          : nothing
      }
    </div>`;
}

/** Its device. Whatever one can switch, the piece itself is the button for it. */
function renderPieceLink(
  host: InspectorHost,
  f: Furniture,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult {
  const { hass, state } = host;
  const isLamp = isLampPiece(f.type);
  const label = t(isLamp ? "furniture.light" : "furniture.entity");
  const name = f.entity ? entityName(hass, f.entity) : "";
  const at = state.floor.rooms.find((r) => pointInPolygon([f.x, f.y], r.points));
  const isSwitch = (id: string): boolean => defaultTap(id) === "toggle";
  const icons = state.floor.devices.filter((d) => d.entity_id === f.entity);
  const isShown = icons.some((d) => d.display !== "hidden");
  const show = (display: Device["display"]): void => {
    for (const { id } of icons) set(host, "device", id, { display });
  };
  const own = pieceButtons(state.committedFloor).find((b) => b.piece.id === f.id);
  const isLight = own !== undefined && givesLight(own);
  const taps = (own?.device.tap_action?.action ?? "toggle") === "toggle";
  // With an icon, the light comes from there.
  const light = (isShown ? null : f.light) ?? icons[0]?.light ?? null;
  const setLight = (next: number | null): void => {
    if (!isShown) change({ light: next ?? (icons[0]?.light ? 100 : null) });
    else for (const { id } of icons) set(host, "device", id, { light: next });
  };
  const content = html`${linkField({
    label,
    value: f.entity ? name : null,
    placeholder: t("field.choose"),
    clearLabel: t("field.clear", { name }),
    clear: () => change({ entity: null, show_state: false, values: [], tap_action: null }),
    choose: () => {
      void host
        .pickEntity({
          title: label,
          area: isLamp ? (at?.area_id ?? null) : null,
          filter: isLamp ? isSwitch : () => true,
        })
        .then((entity) => {
          if (entity) change({ entity });
          return entity;
        });
    },
  })}
  ${
    f.entity && isSwitch(f.entity)
      ? html`<p class="help">
            ${t(taps ? "furniture.switches" : "furniture.tap_plug", { name })}
            ${isShown ? t("furniture.has_icon") : nothing}
          </p>
          ${
            icons.length > 0
              ? html`<div class="buttons">
                  ${button(t(isShown ? "furniture.hide_icon" : "furniture.show_icon"), () =>
                    show(isShown ? "hidden" : "auto"),
                  )}
                </div>`
              : nothing
          }`
      : isLamp
        ? html`<p class="help">${t("furniture.light_help")}</p>`
        : nothing
  }
  ${
    f.entity && isSwitch(f.entity)
      ? actionField(t("furniture.tap"), f.tap_action, (tap_action) => change({ tap_action }))
      : nothing
  }
  ${isLight ? lightField(light, setLight) : nothing}
  ${
    f.entity
      ? html`${
          // A player shows what it plays anyway.
          domainOf(f.entity) === "media_player"
            ? nothing
            : checkField({
                label: t("furniture.show_state"),
                value: f.show_state,
                change: (show_state) => change({ show_state }),
              })
        }
        ${valueFields(host, { kind: "furniture", id: f.id }, f, f.entity)}`
      : nothing
  }`;
  return section("link", label, content, {
    icon: isLamp ? "light" : "link",
    open: isLamp,
    hint: name,
  });
}

/** Only for furniture that is a button. */
function renderMark(
  state: InspectorHost["state"],
  f: Furniture,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult | typeof nothing {
  const own = pieceButtons(state.committedFloor).find((b) => b.piece.id === f.id);
  return own ? pieceMarkFields(state.plan, f, own.hasIcon, change) : nothing;
}

const hasPlate = (f: Furniture): boolean =>
  f.entity !== null && (f.show_state || f.values.length > 0);

/** Only when it tells something about its device on the plan. */
function renderPlateLook(
  host: InspectorHost,
  f: Furniture,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult | typeof nothing {
  if (!f.entity || !hasPlate(f)) return nothing;
  const styled: StyledButton = {
    device: null,
    entity: f.entity,
    style: f.style,
    values: f.values,
    saysState: f.show_state,
    name: entityName(host.hass, f.entity),
    colors: { ...NO_COLORS, ...f.plate_colors },
    change: ({ colors, ...rest }) => {
      const all = Object.entries({ ...f.plate_colors, ...colors });
      const plate_colors = Object.fromEntries(all.filter(([, color]) => color));
      change({ ...(colors ? { plate_colors } : {}), ...rest });
    },
  };
  return html`${buttonTextSection(host, styled)} ${buttonColorSection(host, styled)}`;
}

const NO_COLORS = { color_on: null, color_off: null, outline_on: null, outline_off: null } as const;

/** What lies under or on it. On the plan, one of them covers the other. */
function renderOverlaps(host: InspectorHost, ref: ItemRef): TemplateResult | typeof nothing {
  const floor = host.state.committedFloor;
  const all = overlapping(floor, ref).flatMap((other) => {
    const device = floor.devices.find((d) => other.kind === "device" && d.id === other.id);
    const piece = floor.furniture.find((f) => other.kind === "furniture" && f.id === other.id);
    const name = device ? deviceName(host.hass, device) : piece && nameOfPiece(piece);
    return name ? [{ other, name }] : [];
  });
  if (all.length === 0) return nothing;
  const content = html`<p class="help">${t("overlap.help")}</p>
    <div class="buttons">
      ${all.map(({ other, name }) => button(name, () => host.state.select([other])))}
    </div>`;
  return section("overlap", t("overlap.title"), content, {
    icon: "floors",
    hint: all.map((o) => o.name).join(", "),
  });
}

const lookHost = (host: InspectorHost): LookHost => ({
  hass: host.hass,
  plan: host.state.plan,
  pick: (title) => host.pickEntity({ title, area: null, filter: () => true, everything: true }),
});

/** What the roof does with its window. */
function renderInRoof(
  state: EditorState,
  f: Furniture,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult {
  if (slopeOver(state.plan, f, state.floorId)) {
    const length = f.d / Math.cos((f.tilt * Math.PI) / 180);
    return html`<p class="help">
      ${t("furniture.in_roof", { tilt: Math.round(f.tilt), length: metres(length) })}
    </p>`;
  }
  return html`<p class="help">${t("furniture.no_roof")}</p>
    ${numberField({
      label: t("furniture.tilt"),
      value: f.tilt,
      unit: "°",
      digits: 0,
      min: 0,
      max: 85,
      change: (tilt) => change({ tilt }),
    })}`;
}

function renderFurniture(host: InspectorHost, f: Furniture): TemplateResult {
  const { state } = host;
  const change = (patch: Partial<Furniture>): void => set(host, "furniture", f.id, patch);
  const tones = new Set(furnitureParts(f).map((p) => p.tone));
  // What the colour of the piece changes: the thing itself, or else its flowers or its leaves.
  const ownTone = (["main", "soft", "bloom", "leaf"] as const).find((tone) => tones.has(tone));
  const parts = renderPartColors(f, state.plan, change);
  const resize = (patch: Partial<Pick<Furniture, "w" | "d" | "h">>): void =>
    change(f.model && resizing.keepsShape ? inProportion(f, patch) : patch);
  // The roof turns it, except when it is flat.
  const isInRoof =
    isRoofWindow(f) && f.tilt > 0 && slopeOver(state.plan, f, state.floorId) !== null;
  const size = html`<div class="row three">
      ${numberField({
        label: t(isRun(f) ? "fence.length" : "furniture.width"),
        value: f.w,
        min: 0.05,
        max: 50,
        change: (w) => resize({ w }),
      })}
      ${numberField({
        label: t("furniture.depth"),
        value: f.d,
        min: 0.05,
        max: 50,
        change: (d) => resize({ d }),
      })}
      ${numberField({
        label: t("furniture.height"),
        value: f.h,
        min: 0.01,
        max: 20,
        change: (h) => resize({ h }),
      })}
    </div>
    ${
      f.model
        ? checkField({
            label: t("model.keep_shape"),
            value: resizing.keepsShape,
            change: (value) => {
              resizing.keepsShape = value;
            },
          })
        : nothing
    }
    ${isRoofWindow(f) ? renderInRoof(state, f, change) : nothing}
    ${
      isInRoof
        ? nothing
        : html`<div class="row">
            ${numberField({
              label: t("device.z"),
              value: f.z,
              min: 0,
              max: 20,
              change: (z) => change({ z }),
            })}
            ${numberField({
              label: t("furniture.rotation"),
              value: f.rotation,
              unit: "°",
              digits: 0,
              min: -360,
              max: 360,
              change: (rotation) => change({ rotation: normalizeDegrees(rotation) }),
            })}
          </div>`
    }
    <div class="buttons">
      ${
        isInRoof
          ? nothing
          : button(t("furniture.turn"), () => turnSelection(state, 90), { icon: "turn" })
      }
      ${button(t("furniture.swap"), () => host.swapPiece(f.id), { icon: "furniture" })}
    </div>`;
  const colors = html`${
    ownTone
      ? colorField({
          label: t("furniture.color"),
          value: f.color,
          standard: f.model?.color ?? toneColor(ownTone, null, null),
          used: usedColors(state.plan),
          change: (color) => change({ color }),
        })
      : nothing
  }
  ${
    tones.has("wood")
      ? colorField({
          label: t("furniture.wood_color"),
          value: f.wood_color,
          standard: toneColor("wood", null, null),
          used: usedColors(state.plan),
          change: (wood_color) => change({ wood_color }),
        })
      : nothing
  }
  ${parts}`;
  return html`
    ${panelHead(nameOfPiece(f))} ${renderOverlaps(host, { kind: "furniture", id: f.id })}
    ${f.type === "fuse_box" ? renderMainBox(state, f) : nothing} ${renderStairwell(host, f)}
    ${isRun(f) ? renderRun(host, f) : nothing}
    ${isLampPiece(f.type) ? renderPieceLink(host, f, change) : nothing}
    ${isLampPiece(f.type) ? renderMark(state, f, change) : nothing}
    ${section("size", t("furniture.size"), unlessLocked(lockOf(state) === true, size), {
      icon: "ruler",
      open: true,
      hint: sizeText(f.w, f.d, f.h),
    })}
    ${
      parts === nothing && !ownTone && !tones.has("wood")
        ? nothing
        : section("colors", t("furniture.colors"), colors, { icon: "palette" })
    }
    ${renderBuild(f, change)} ${renderFront(f, change)} ${renderPieceDoors(host, f, change)}
    ${isLampPiece(f.type) ? nothing : renderPieceLink(host, f, change)}
    ${isLampPiece(f.type) ? nothing : renderMark(state, f, change)}
    ${choreSection(
      {
        hass: host.hass,
        pick: (title, filter) => host.pickEntity({ title, area: null, filter, everything: true }),
      },
      f,
      (chores) => change({ chores }),
    )}
    ${travelSection(
      {
        hass: host.hass,
        pick: (title, filter) => host.pickEntity({ title, area: null, filter, everything: true }),
      },
      state.committedFloor,
      f,
      change,
    )}
    ${screenSection(
      {
        hass: host.hass,
        pick: (title, filter) => host.pickEntity({ title, area: null, filter, everything: true }),
        choosePicture: () => host.choosePicture(),
      },
      f,
      (screen) => change({ screen }),
    )}
    ${renderPlateLook(host, f, change)}
    ${lookSection(lookHost(host), {
      looks: f.looks,
      entity: f.entity,
      hasButton: hasPlate(f),
      kind: "furniture",
      change: (looks) => change({ looks }),
    })}
    ${renderItemButtons(host, true)}
  `;
}

// ---------------------------------------------------------------------------------------
// Devices

/** Colours for the value of a sensor. */
function renderThresholds(
  d: Device,
  hass: HomeAssistant,
  change: (patch: Partial<Device>) => void,
): TemplateResult | typeof nothing {
  const state = hass.states[d.entity_id];
  const isNumber = Number.isFinite(Number.parseFloat(state?.state ?? ""));
  if (domainOf(d.entity_id) !== "climate" && !isNumber && !d.thresholds) return nothing;
  const { thresholds } = d;
  const unit = String(state?.attributes["unit_of_measurement"] ?? "");
  const mode = thresholds === null ? "usual" : thresholds.length === 0 ? "none" : "own";
  const start = (): Threshold[] => {
    const usual = usualThresholds(state);
    return usual.length ? [...usual] : [{ from: 0, color: THRESHOLD_COLORS[1] }];
  };
  const replace = (i: number, patch: Partial<Threshold>): void =>
    change({
      thresholds: sortThresholds(thresholds!.map((v, j) => (j === i ? { ...v, ...patch } : v))),
    });
  return html`${selectField({
    label: t("device.colors"),
    value: mode,
    options: (["usual", "own", "none"] as const).map((value) => ({
      value,
      label: t(`colors.${value}`),
    })),
    change: (value) =>
      change({ thresholds: value === "usual" ? null : value === "none" ? [] : start() }),
  })}
  ${
    mode === "own"
      ? html`<div class="thresholds">
          ${thresholds!.map(
            ({ from, color }, i) =>
              html`<div>
                <input
                  type="color"
                  aria-label=${t("colors.color")}
                  .value=${live(color)}
                  @change=${(event: Event) =>
                    replace(i, { color: (event.target as HTMLInputElement).value })}
                />
                ${numberField({
                  label: t("colors.from"),
                  value: from,
                  unit,
                  digits: 2,
                  change: (value) => replace(i, { from: value }),
                })}
                <button
                  type="button"
                  class="icon-button"
                  aria-label=${t("colors.remove")}
                  title=${t("colors.remove")}
                  @click=${() => change({ thresholds: thresholds!.filter((_, j) => j !== i) })}
                >
                  ${icon("close")}
                </button>
              </div>`,
          )}
          ${button(
            t("colors.add"),
            () => {
              const last = thresholds![thresholds!.length - 1]!;
              change({ thresholds: [...thresholds!, { from: last.from + 5, color: last.color }] });
            },
            { icon: "plus", disabled: thresholds!.length >= 10 },
          )}
        </div>`
      : nothing
  }`;
}

const devicesOf = (plan: Plan): Device[] => plan.floors.flatMap((f) => f.devices);

function changeDevices(
  state: InspectorHost["state"],
  devices: readonly Device[],
  patch: Partial<Device>,
): void {
  const chosen = new Set(devices);
  const { plan } = state;
  state.commit({
    ...plan,
    floors: plan.floors.map((f) => ({
      ...f,
      devices: f.devices.map((o) => (chosen.has(o) ? { ...o, ...patch } : o)),
    })),
  });
}

/** Which time the number of a counter is about. */
function renderPeriod(
  { hass, state }: InspectorHost,
  d: Device,
  change: (patch: Partial<Device>) => void,
): TemplateResult | typeof nothing {
  const entity = hass.states[d.entity_id];
  if (!isCounter(entity)) {
    return isMeter(entity) ? html`<p class="help">${t("device.period_none")}</p>` : nothing;
  }
  const others = devicesOf(state.plan).filter(
    (o) => o.period !== d.period && isCounter(hass.states[o.entity_id]),
  );
  return html`${selectField<CountPeriod | "meter">({
      label: t("device.period"),
      value: d.period ?? "meter",
      options: [
        { value: "meter", label: t("device.period_meter") },
        ...COUNT_PERIODS.map((value) => ({ value, label: t(`device.period_${value}`) })),
      ],
      change: (value) => change({ period: value === "meter" ? null : value }),
    })}
    <p class="help">${t(d.period ? "device.period_help" : "device.period_meter_help")}</p>
    ${periodField(d, change)}
    ${
      others.length > 0
        ? html`<div class="buttons">
            ${button(
              t("device.period_all", { count: others.length }),
              () => changeDevices(state, others, { period: d.period }),
              { icon: "copy" },
            )}
          </div>`
        : nothing
    }`;
}

/** Where a camera or a motion sensor looks, and the sensor of a camera. */
function renderCamera(
  host: InspectorHost,
  d: Device,
  change: (patch: Partial<Device>) => void,
): TemplateResult | typeof nothing {
  const { hass, state } = host;
  const { camera } = d;
  const kind = seerOf(d.entity_id, hass.states);
  if (!kind) return nothing;
  const isCamera = kind === "camera";
  const set = (patch: Partial<DeviceCamera>): void => change({ camera: { ...camera!, ...patch } });
  const start = (): DeviceCamera => ({
    ...newCamera(state.committedFloor, [d.x, d.y]),
    ...(isCamera ? { motion_entity: motionSensorOf(hass, d.entity_id) } : MOTION_DEFAULTS),
  });
  const sensor = camera?.motion_entity ?? null;
  const content = html`${checkField({
    label: t(isCamera ? "camera.shows" : "motion.shows"),
    value: camera !== null,
    change: (on) => change({ camera: on ? start() : null }),
  })}
  ${
    camera
      ? html`<p class="help">${t(isCamera ? "camera.help" : "motion.help")}</p>
          <div class="row three">
            ${numberField({
              label: t("camera.direction"),
              value: camera.direction,
              unit: "°",
              digits: 0,
              min: -360,
              max: 360,
              change: (direction) => set({ direction: normalizeDegrees(direction) }),
            })}
            ${numberField({
              label: t("camera.angle"),
              value: camera.angle,
              unit: "°",
              digits: 0,
              min: 5,
              max: 360,
              change: (angle) => set({ angle }),
            })}
            ${numberField({
              label: t("camera.range"),
              value: camera.range,
              digits: 1,
              min: 0.5,
              max: 100,
              change: (range) => set({ range }),
            })}
          </div>
          ${
            isCamera && !plannedKind(d.entity_id)
              ? linkField({
                  label: t("camera.motion"),
                  value: sensor ? entityName(hass, sensor) : null,
                  placeholder: t("field.choose"),
                  clearLabel: t("field.clear", { name: sensor ? entityName(hass, sensor) : "" }),
                  clear: () => set({ motion_entity: null }),
                  choose: () => {
                    void host
                      .pickEntity({
                        title: t("camera.motion"),
                        area: null,
                        filter: (id) => domainOf(id) === "binary_sensor",
                      })
                      .then((entity) => {
                        if (entity) set({ motion_entity: entity });
                        return entity;
                      });
                  },
                })
              : nothing
          }`
      : nothing
  }`;
  return section("camera", t(isCamera ? "camera.title" : "motion.title"), content, {
    icon: "camera",
    hint: camera ? t(isCamera ? "camera.shows" : "motion.shows") : null,
  });
}

/** Something that is not bought yet: only its place, and later the device that it became. */
function renderPlanned(host: InspectorHost, d: Device, kind: PlannedKind): TemplateResult {
  const { hass, state } = host;
  const change = (patch: Partial<Device>): void => set(host, "device", d.id, patch);
  const placed = entitiesOnPlan(state.plan);
  // A new device can come while this is open, so this always asks for the newest states.
  const fits = (id: string): boolean => {
    const what = String(host.hass.states[id]?.attributes["device_class"] ?? "");
    if (placed.has(id)) return false;
    if (kind === "camera" || kind === "motion") return seerOf(id, host.hass.states) === kind;
    return domainOf(id) === "binary_sensor" && what === (kind === "smoke" ? "smoke" : "moisture");
  };
  const found = (): void => {
    void host
      .pickEntity({ title: t("planned.choose"), area: null, filter: fits })
      .then((entity) => {
        if (!entity) return entity;
        const motion = kind === "camera" ? motionSensorOf(host.hass, entity) : null;
        // Its own name says more than what somebody wrote down before.
        change({
          entity_id: entity,
          ...(d.camera ? { camera: { ...d.camera, motion_entity: motion } } : {}),
        });
        return entity;
      });
  };
  const basics = html`${textField({
    label: t("device.label"),
    value: d.label ?? "",
    placeholder: entityName(hass, d.entity_id),
    change: (label) => change({ label: label || null }),
  })}
  ${numberField({
    label: t("device.z"),
    value: d.z,
    min: 0,
    max: 20,
    change: (z) => change({ z }),
  })}`;
  return html`
    ${panelHead(deviceName(hass, d))}
    <p class="help">${t("planned.help")}</p>
    <div class="buttons">${button(t("planned.found"), found, { look: "main" })}</div>
    ${section("device", t("device.basics"), basics, { icon: "device", open: true })}
    ${renderCamera(host, d, change)} ${renderItemButtons(host, false)}
  `;
}

function renderDevice(host: InspectorHost, d: Device): TemplateResult {
  const { hass } = host;
  const planned = plannedKind(d.entity_id);
  if (planned) return renderPlanned(host, d, planned);
  const change = (patch: Partial<Device>): void => set(host, "device", d.id, patch);
  const basics = html`${linkField({
    label: t("device.entity"),
    value: entityName(hass, d.entity_id),
    placeholder: "",
    clearLabel: t("item.delete"),
    clear: () => host.removeSelected(),
    choose: () => {
      void host
        .pickEntity({ title: t("device.entity"), area: null, filter: () => true })
        .then((entity) => {
          if (entity) change({ entity_id: entity });
          return entity;
        });
    },
  })}
  ${textField({
    label: t("device.label"),
    value: d.label ?? "",
    placeholder: entityName(hass, d.entity_id),
    change: (label) => change({ label: label || null }),
  })}
  ${selectField({
    label: t("device.display"),
    value: d.display,
    options: DEVICE_DISPLAYS.filter(
      (v) =>
        d.display === v ||
        (v === "hidden"
          ? domainOf(d.entity_id) === "light"
          : v !== "picture" || domainOf(d.entity_id) === "camera"),
    ).map((value) => ({
      value,
      label: t(
        domainOf(d.entity_id) === "media_player" && (value === "auto" || value === "label")
          ? `display.player_${value}`
          : `display.${value}`,
      ),
    })),
    change: (display) => change({ display }),
  })}
  ${numberField({
    label: t("device.z"),
    value: d.z,
    min: 0,
    max: 20,
    change: (z) => change({ z }),
  })}
  ${host.state.plan.circuits.length > 0 ? deviceBreaker(host, d.entity_id) : nothing}`;
  const styled: StyledButton = {
    device: d,
    entity: d.entity_id,
    style: d.style,
    values: d.values,
    saysState: deviceState(d, hass.states).asLabel,
    name: deviceName(hass, d),
    colors: d,
    change: ({ colors, ...rest }) => change({ ...colors, ...rest }),
  };
  const period = renderPeriod(host, d, change);
  const thresholds = renderThresholds(d, hass, change);
  return html`
    ${panelHead(deviceName(hass, d))} ${renderOverlaps(host, { kind: "device", id: d.id })}
    ${section("device", t("device.basics"), basics, {
      icon: "device",
      open: true,
      hint: entityName(hass, d.entity_id),
    })}
    ${renderCamera(host, d, change)}
    ${section(
      "values",
      t("values.title"),
      valueFields(host, { kind: "device", id: d.id }, d, d.entity_id),
      {
        icon: "value",
        hint: d.values.length > 0 ? valueNames(hass, d, deviceName(hass, d)) : null,
      },
    )}
    ${
      period === nothing && thresholds === nothing
        ? nothing
        : section("value", t("device.value"), html`${period} ${thresholds}`, {
            icon: "value",
            hint: d.period ? t(`device.period_${d.period}`) : null,
          })
    }
    ${
      domainOf(d.entity_id) === "light"
        ? section(
            "light",
            t("light.title"),
            lightField(d.light, (light) => change({ light })),
            {
              icon: "light",
              hint: d.light === null ? null : t("light.value", { value: d.light }),
            },
          )
        : nothing
    }
    ${buttonTextSection(host, styled)} ${buttonColorSection(host, styled)}
    ${lookSection(lookHost(host), {
      looks: d.looks,
      entity: d.entity_id,
      hasButton: true,
      kind: "device",
      change: (looks) => change({ looks }),
    })}
    ${section(
      "actions",
      t("device.actions"),
      html`${actionField(t("device.tap"), d.tap_action, (tap_action) => change({ tap_action }))}
      ${actionField(t("device.hold"), d.hold_action, (hold_action) => change({ hold_action }))}`,
      {
        icon: "tap",
        hint: [d.tap_action, d.hold_action]
          .flatMap((action) => (action ? [t(`action.${action.action}`)] : []))
          .join(", "),
      },
    )}
    ${renderItemButtons(host, false)}
  `;
}

export const inspectorStyles = css`
  .one-value {
    margin-bottom: 4px;
    padding-inline-start: 10px;
    border-inline-start: 2px solid var(--ph-line);
  }
  .row.words {
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  }
  .thresholds {
    margin-bottom: 16px;
  }
  .thresholds > div {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .thresholds .field {
    flex: 1;
    margin-bottom: 8px;
  }
  .thresholds .field > span:first-child {
    position: absolute;
    opacity: 0;
  }
  .thresholds input[type="color"] {
    flex: none;
    width: 44px;
    height: 44px;
    margin-bottom: 8px;
    padding: 6px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
    background: none;
  }
  h2 {
    margin: 4px 0 12px;
    font-size: 18px;
    font-weight: 500;
  }
  h3,
  h4 {
    margin: 16px 0 8px;
    font-size: 14px;
    font-weight: 500;
  }
  fieldset.wing {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 8px 12px 12px;
    border: 1px solid var(--ph-line);
    border-radius: 10px;
  }
  .help {
    margin: 0 0 12px;
    font-size: 13px;
    line-height: 1.45;
    color: var(--ph-text-2);
  }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .swatches button,
  .swatches input {
    box-sizing: border-box;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
    cursor: pointer;
  }
  .swatches button[aria-checked="true"],
  .swatches button[aria-pressed="true"] {
    outline: 2px solid var(--ph-accent);
    outline-offset: 1px;
  }
  .swatches .standard {
    background: none;
    color: var(--ph-text-2);
  }
  .swatches .standard svg {
    width: 24px;
  }
  .devices {
    margin: 0 0 8px;
    padding: 0;
    list-style: none;
  }
  .devices li {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
  }
  .devices li > svg {
    flex: none;
    width: 20px;
    height: 20px;
    fill: var(--ph-text-2);
  }
  .devices li > span:not(.done) {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .done {
    display: flex;
    justify-content: center;
    width: 44px;
  }
  .done svg {
    width: 20px;
    fill: #43a047;
  }
`;
