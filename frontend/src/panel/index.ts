/** Entry for the sidebar page, with the editor. */
import { PlanhausPanel } from "./planhaus-panel.ts";

if (!customElements.get("planhaus-panel")) {
  customElements.define("planhaus-panel", PlanhausPanel);
}
