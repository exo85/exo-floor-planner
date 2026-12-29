/** A small stand-in for the dialog that Home Assistant opens for an entity. */
import type { FakeHome } from "./fake-hass.ts";

const CONTROLS: Record<string, [label: string, service: string, data?: Record<string, unknown>][]> =
  {
    light: [
      ["On", "turn_on"],
      ["Off", "turn_off"],
      ["20 %", "turn_on", { brightness_pct: 20 }],
      ["100 %", "turn_on", { brightness_pct: 100 }],
      ["Red", "turn_on", { rgb_color: [255, 40, 40], color_mode: "hs" }],
    ],
    cover: [
      ["Open", "open_cover"],
      ["Half", "set_cover_position", { position: 50 }],
      ["Close", "close_cover"],
    ],
    lock: [
      ["Lock", "lock"],
      ["Unlock", "unlock"],
    ],
  };

export function openMoreInfo(home: FakeHome, entityId: string): void {
  const dialog = document.createElement("dialog");
  dialog.className = "more-info";
  const title = document.createElement("h2");
  const text = document.createElement("p");
  const show = (): void => {
    const state = home.hass.states[entityId];
    title.textContent = String(state?.attributes["friendly_name"] ?? entityId);
    text.textContent = state ? home.hass.formatEntityState!(state) : "";
  };
  show();
  const buttons = document.createElement("div");
  const domain = entityId.split(".")[0]!;
  for (const [label, service, data] of CONTROLS[domain] ?? []) {
    const button = document.createElement("button");
    button.textContent = label;
    button.addEventListener("click", () => {
      void home.hass.callService(domain, service, data, { entity_id: entityId }).then(show);
    });
    buttons.append(button);
  }
  const close = document.createElement("button");
  close.textContent = "Close";
  close.addEventListener("click", () => dialog.close());
  buttons.append(close);
  dialog.append(title, text, buttons);
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
