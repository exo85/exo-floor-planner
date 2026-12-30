/** Brings an own 3D model (.glb) from the computer into the plan. */
import { layersOf, metresOf } from "../core/model-shape.ts";
import type { Furniture } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { sendForm } from "../data/send-form.ts";
import { glbProblem, MOST_BYTES, MOST_TRIANGLES } from "./glb.ts";
import { t } from "../i18n/editor.ts";
import { IMAGE_PATH } from "./pictures.ts";

export const isModelFile = (file: File): boolean => /\.(glb|gltf)$/i.test(file.name);

/** Own models grow and shrink as a whole, until somebody says otherwise. */
export const resizing = { keepsShape: true };

/** What a piece with an own model needs. The rest is as usual. */
export type OwnPiece = Pick<Furniture, "w" | "d" | "h" | "model">;

/** With a text that a person understands. */
export class ModelProblem extends Error {}

/** Reads the file, sends it to the server, and returns what stands on the plan then. */
export async function bringModel(hass: HomeAssistant, file: File): Promise<OwnPiece> {
  const max = String(MOST_BYTES / 1024 / 1024);
  if (/\.gltf$/i.test(file.name)) throw new ModelProblem(t("model.gltf"));
  if (file.size > MOST_BYTES) throw new ModelProblem(t("model.too_large", { max }));
  const data = await file.arrayBuffer();
  const problem = glbProblem(data);
  if (problem) {
    throw new ModelProblem(
      t(`model.${problem.key}`, {
        max: problem.key === "too_many" ? MOST_TRIANGLES.toLocaleString("en") : max,
        detail: problem.detail ?? "",
      }),
    );
  }
  // This needs three.js, which is large. The 3D view uses the same files.
  const [{ readModel, cornersOf }, { keepModel }] = await Promise.all([
    import("../view3d/gltf.ts"),
    import("../view3d/own-models.ts"),
  ]);
  const model = await readModel(data).catch((error: unknown) => {
    console.warn("Exo Floor Planner: a 3D model could not be read.", error);
    throw new ModelProblem(t("model.damaged"));
  });
  const layers = layersOf(cornersOf(model));
  const form = new FormData();
  form.append("file", file, "model.glb");
  let id: string;
  try {
    id = (await sendForm<{ image_id: string }>(hass, IMAGE_PATH, form)).image_id;
  } catch (error) {
    throw new ModelProblem(t("model.error_upload", { message: (error as Error).message }));
  }
  keepModel(id, model);
  const [w, d, h] = metresOf(model.size).map((v) => Math.min(100, v)) as [number, number, number];
  const name = file.name
    .replace(/\.glb$/i, "")
    .replaceAll("_", " ")
    .trim()
    .slice(0, 80);
  return { w, d, h, model: { id, name, color: model.color, layers } };
}

/** The same model once more, as large as the one that is there. */
export const sameModel = ({ w, d, h, model }: Furniture): OwnPiece => ({ w, d, h, model });
