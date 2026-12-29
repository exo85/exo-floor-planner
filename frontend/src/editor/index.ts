/** The editor. Loaded when an admin starts to edit. */
import { define } from "../ui/define.ts";
import { ExoEditorCanvas } from "./canvas.ts";
import { ExoDialog } from "./dialog.ts";
import { ExoEntityList } from "./entity-list.ts";
import { ExoImport } from "./import-wizard.ts";
import { ExoEditor } from "./exo-floor-planner-editor.ts";

define("exo-floor-planner-dialog", ExoDialog);
define("exo-floor-planner-entity-list", ExoEntityList);
define("exo-floor-planner-editor-canvas", ExoEditorCanvas);
define("exo-floor-planner-import", ExoImport);
define("exo-floor-planner-editor", ExoEditor);
