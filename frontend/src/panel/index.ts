/** Entry for the sidebar page. */
import { define } from "../ui/define.ts";
import { PlanhausRoomPanel } from "../view/room-panel.ts";
import { PlanhausView2d } from "../view2d/planhaus-view-2d.ts";
import { PlanhausPanel } from "./planhaus-panel.ts";

define("planhaus-view-2d", PlanhausView2d);
define("planhaus-room-panel", PlanhausRoomPanel);
define("planhaus-panel", PlanhausPanel);
