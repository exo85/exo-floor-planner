/** The editor. Loaded when an admin starts to edit. */
import { define } from "../ui/define.ts";
import { ExoBackup } from "./backup-dialog.ts";
import { ExoEditorCanvas } from "./canvas.ts";
import { ExoDialog } from "./dialog.ts";
import { ExoCatalog } from "./catalog.ts";
import { ExoColorPicker } from "./finish-fields.ts";
import { ExoEntityList } from "./entity-list.ts";
import { ExoImport } from "./import-wizard.ts";
import { ExoEditor } from "./exo-floor-planner-editor.ts";

define("exo-floor-planner-dialog", ExoDialog);
define("exo-floor-planner-backup", ExoBackup);
define("exo-floor-planner-entity-list", ExoEntityList);
define("exo-floor-planner-catalog", ExoCatalog);
define("exo-floor-planner-color", ExoColorPicker);
define("exo-floor-planner-editor-canvas", ExoEditorCanvas);
define("exo-floor-planner-import", ExoImport);
define("exo-floor-planner-editor", ExoEditor);
