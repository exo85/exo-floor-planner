/** Names of what is in the installation, for the window and the editor. */
import { placeNameAt, type WiringItem } from "../core/wiring.ts";
import type { Circuit, Plan } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import { t } from "../i18n/wiring.ts";

export function itemName(hass: HomeAssistant, item: WiringItem): string {
  const name =
    item.label || (item.kind === "device" ? entityName(hass, item.ref) : t(`kind.${item.kind}`));
  return item.count > 1 ? t("times", { name, count: item.count }) : name;
}

/** With its room, because every room has sockets. */
export function itemInRoom(hass: HomeAssistant, plan: Plan, item: WiringItem): string {
  const floor = plan.floors.find((f) => f.id === item.floorId);
  const place = floor ? placeNameAt(floor, item.at) : "";
  const name = itemName(hass, item);
  return place && !name.includes(place) ? t("place", { name, place }) : name;
}

/** "F3 Kitchen sockets" */
export const circuitName = ({ number, name }: Circuit): string =>
  number && name ? t("breaker_name", { number, name }) : name || t("breaker", { number });
