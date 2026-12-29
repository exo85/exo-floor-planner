/** The editor. Loaded when an admin starts to edit. */
import { define } from "../ui/define.ts";
import { PlanhausEditorCanvas } from "./canvas.ts";
import { PlanhausDialog } from "./dialog.ts";
import { PlanhausEntityList } from "./entity-list.ts";
import { PlanhausImport } from "./import-wizard.ts";
import { PlanhausEditor } from "./planhaus-editor.ts";

define("planhaus-dialog", PlanhausDialog);
define("planhaus-entity-list", PlanhausEntityList);
define("planhaus-editor-canvas", PlanhausEditorCanvas);
define("planhaus-import", PlanhausImport);
define("planhaus-editor", PlanhausEditor);
