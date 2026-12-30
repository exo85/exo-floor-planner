/**
 * Icons that work everywhere. In Home Assistant, devices use `ha-state-icon`, which knows
 * the icons that the user chose. These are for our own buttons, and as a fallback.
 */
import {
  mdiAccount,
  mdiAirHumidifier,
  mdiAlertCircleOutline,
  mdiBattery,
  mdiCctv,
  mdiChevronDown,
  mdiChevronUp,
  mdiClose,
  mdiDoorClosed,
  mdiDoorOpen,
  mdiEye,
  mdiFan,
  mdiFire,
  mdiFitToPageOutline,
  mdiGarage,
  mdiGarageOpen,
  mdiGestureTapButton,
  mdiHelpCircleOutline,
  mdiHomeImportOutline,
  mdiLightbulb,
  mdiLightbulbOffOutline,
  mdiLock,
  mdiLockOpenVariant,
  mdiMinus,
  mdiMoleculeCo2,
  mdiMotionSensor,
  mdiMotionSensorOff,
  mdiPalette,
  mdiPause,
  mdiPlay,
  mdiStop,
  mdiPlus,
  mdiPower,
  mdiSkipNext,
  mdiSkipPrevious,
  mdiPowerSocketEu,
  mdiRobotVacuum,
  mdiRotateRight,
  mdiScriptText,
  mdiShieldHome,
  mdiSmokeDetectorVariant,
  mdiTelevision,
  mdiThermometer,
  mdiThermostat,
  mdiWater,
  mdiWaterAlert,
  mdiWaterPercent,
  mdiWindowClosedVariant,
  mdiWindowOpenVariant,
  mdiWindowShutter,
  mdiWindowShutterOpen,
} from "@mdi/js";
import { svg, type SVGTemplateResult } from "lit";
import { domainOf, isActive } from "../core/device-state.ts";
import type { EntityState } from "../core/entity-state.ts";
import { plannedKind, type PlannedKind } from "../core/planned.ts";

/** For the card and the view. The editor has its own list, so dashboards stay small. */
export const ICONS = {
  alert: mdiAlertCircleOutline,
  camera: mdiCctv,
  chevronDown: mdiChevronDown,
  chevronUp: mdiChevronUp,
  eye: mdiEye,
  close: mdiClose,
  fit: mdiFitToPageOutline,
  home: mdiHomeImportOutline,
  lightsOff: mdiLightbulbOffOutline,
  power: mdiPower,
  previous: mdiSkipPrevious,
  next: mdiSkipNext,
  pause: mdiPause,
  play: mdiPlay,
  stop: mdiStop,
  minus: mdiMinus,
  missing: mdiHelpCircleOutline,
  plus: mdiPlus,
  rotate: mdiRotateRight,
} as const;

export type IconName = keyof typeof ICONS;

export const iconPath = (path: string): SVGTemplateResult =>
  svg`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d=${path} /></svg>`;

export const icon = (name: IconName): SVGTemplateResult => iconPath(ICONS[name]);

const PLANNED: Readonly<Record<PlannedKind, string>> = {
  camera: mdiCctv,
  motion: mdiMotionSensor,
  smoke: mdiSmokeDetectorVariant,
  water: mdiWaterAlert,
};

const BY_CLASS: Readonly<Record<string, string | readonly [off: string, on: string]>> = {
  "sensor.temperature": mdiThermometer,
  "sensor.humidity": mdiWaterPercent,
  "sensor.carbon_dioxide": mdiMoleculeCo2,
  "sensor.battery": mdiBattery,
  "binary_sensor.motion": [mdiMotionSensorOff, mdiMotionSensor],
  "binary_sensor.occupancy": [mdiMotionSensorOff, mdiMotionSensor],
  "binary_sensor.presence": [mdiMotionSensorOff, mdiMotionSensor],
  "binary_sensor.door": [mdiDoorClosed, mdiDoorOpen],
  "binary_sensor.opening": [mdiDoorClosed, mdiDoorOpen],
  "binary_sensor.window": [mdiWindowClosedVariant, mdiWindowOpenVariant],
  "binary_sensor.moisture": [mdiWater, mdiWaterAlert],
  "binary_sensor.smoke": [mdiSmokeDetectorVariant, mdiFire],
  "cover.garage": [mdiGarage, mdiGarageOpen],
  "cover.gate": [mdiGarage, mdiGarageOpen],
};

const BY_DOMAIN: Readonly<Record<string, string | readonly [off: string, on: string]>> = {
  alarm_control_panel: mdiShieldHome,
  button: mdiGestureTapButton,
  camera: mdiCctv,
  climate: mdiThermostat,
  cover: [mdiWindowShutter, mdiWindowShutterOpen],
  fan: mdiFan,
  humidifier: mdiAirHumidifier,
  input_boolean: mdiPowerSocketEu,
  light: mdiLightbulb,
  lock: [mdiLock, mdiLockOpenVariant],
  media_player: mdiTelevision,
  person: mdiAccount,
  scene: mdiPalette,
  script: mdiScriptText,
  switch: mdiPowerSocketEu,
  vacuum: mdiRobotVacuum,
};

/** Path of an icon that fits the entity. */
export function entityIconPath(entityId: string, state?: EntityState): string {
  const planned = plannedKind(entityId);
  if (planned) return PLANNED[planned];
  const domain = domainOf(entityId);
  const deviceClass = String(state?.attributes["device_class"] ?? "");
  const found = BY_CLASS[`${domain}.${deviceClass}`] ?? BY_DOMAIN[domain] ?? mdiEye;
  return typeof found === "string" ? found : found[isActive(state) ? 1 : 0];
}
