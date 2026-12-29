/** Entry for the sidebar page. */
import { define } from "../ui/define.ts";
import { ExoCameraPicture } from "../view/camera-picture.ts";
import { ExoCountdown } from "../view/countdown.ts";
import { ExoEnergyChip } from "../view/energy-chip.ts";
import { ExoRoomPanel } from "../view/room-panel.ts";
import { ExoView2d } from "../view2d/exo-floor-planner-view-2d.ts";
import { ExoPanel } from "./exo-floor-planner-panel.ts";

define("exo-floor-planner-view-2d", ExoView2d);
define("exo-floor-planner-room-panel", ExoRoomPanel);
define("exo-floor-planner-camera", ExoCameraPicture);
define("exo-floor-planner-countdown", ExoCountdown);
define("exo-floor-planner-energy-chip", ExoEnergyChip);
define("exo-floor-planner-panel", ExoPanel);
