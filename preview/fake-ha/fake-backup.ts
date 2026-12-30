/** Backups on the demo page. The file is the same as the one from Home Assistant. */
import { parsePlan } from "../../frontend/src/core/schema.ts";
import type { Plan } from "../../frontend/src/core/types.ts";
import type { FoundBackup, PlanInBackup, RestoredBackup } from "../../frontend/src/data/backup.ts";
import type { PlanSummary } from "../../frontend/src/data/plan-client.ts";
import { readZip, writeZip } from "./zip.ts";

interface Manifest {
  kind: string;
  version: number;
  created_at: string;
  plans: { id: string; name: string; updated_at: string }[];
}

/** What a backup needs from the stand-in for the server. */
export interface BackupHome {
  /** Addresses of the pictures. */
  readonly images: Map<string, string>;
  current(): { summary: PlanSummary; plan: Plan }[];
  put(id: string, plan: Plan): PlanSummary;
}

const encode = (data: unknown): Uint8Array<ArrayBuffer> =>
  new TextEncoder().encode(JSON.stringify(data, null, 2));

/** Also own 3D models. */
const picturesOf = (plan: Plan): string[] =>
  plan.floors.flatMap((f) => [
    ...(f.background.image_id ? [f.background.image_id] : []),
    ...f.furniture.flatMap((p) => (p.model ? [p.model.id] : [])),
  ]);
const MODEL_TYPE = "model/gltf-binary";

export async function makeBackup(home: BackupHome): Promise<Blob> {
  const plans = home.current();
  const manifest: Manifest = {
    kind: "exo_floor_planner_backup",
    version: 1,
    created_at: new Date().toISOString(),
    plans: plans.map(({ summary: { id, name, updated_at } }) => ({ id, name, updated_at })),
  };
  const files = new Map([["backup.json", encode(manifest)]]);
  for (const { summary, plan } of plans) files.set(`plans/${summary.id}.json`, encode(plan));
  for (const id of new Set(plans.flatMap(({ plan }) => picturesOf(plan)))) {
    const url = home.images.get(id);
    if (!url) continue;
    const picture = await (await fetch(url)).blob();
    const extension =
      picture.type === MODEL_TYPE
        ? "glb"
        : picture.type.replace("image/", "").replace("jpeg", "jpg");
    files.set(`pictures/${id}.${extension}`, new Uint8Array(await picture.arrayBuffer()));
  }
  return writeZip(files);
}

async function open(file: Blob): Promise<{ files: Map<string, Uint8Array>; manifest: Manifest }> {
  const files = await readZip(file);
  const manifest = JSON.parse(
    new TextDecoder().decode(files.get("backup.json") ?? encode(null)),
  ) as Manifest | null;
  if (manifest?.kind !== "exo_floor_planner_backup") {
    throw new Error("This is not a backup of Exo Floor Planner");
  }
  return { files, manifest };
}

const planIn = (files: Map<string, Uint8Array>, id: string): unknown =>
  JSON.parse(new TextDecoder().decode(files.get(`plans/${id}.json`)));

const pictureIn = (files: Map<string, Uint8Array>, id: string): string | undefined =>
  [...files.keys()].find((name) => name.startsWith(`pictures/${id}.`));

export async function checkBackup(home: BackupHome, file: Blob): Promise<FoundBackup> {
  const { files, manifest } = await open(file);
  const here = new Map(home.current().map((p) => [p.summary.id, p]));
  return {
    created_at: manifest.created_at,
    plans: manifest.plans.map(({ id, name, updated_at }): PlanInBackup => {
      const result = parsePlan(planIn(files, id));
      const plan = result.ok ? result.plan : null;
      const now = here.get(id);
      return {
        id,
        name: plan?.name ?? name,
        updated_at,
        floors: plan?.floors.length ?? 0,
        rooms: plan?.floors.reduce((sum, f) => sum + f.rooms.length, 0) ?? 0,
        missing_pictures: plan
          ? picturesOf(plan).filter((p) => !home.images.has(p) && !pictureIn(files, p)).length
          : 0,
        problem: result.ok ? null : result.problems.map((p) => p.message).join("; "),
        existing: now
          ? {
              name: now.summary.name,
              updated_at: now.summary.updated_at,
              same: JSON.stringify(now.plan) === JSON.stringify(plan),
            }
          : null,
      };
    }),
  };
}

export async function restoreBackup(
  home: BackupHome,
  file: Blob,
  ids: readonly string[],
): Promise<RestoredBackup> {
  const { files } = await open(file);
  const plans: PlanSummary[] = [];
  let missing_pictures = 0;
  for (const id of ids) {
    const result = parsePlan(planIn(files, id));
    if (!result.ok) throw new Error(result.problems[0]!.message);
    for (const picture of picturesOf(result.plan)) {
      if (home.images.has(picture)) continue;
      const name = pictureIn(files, picture);
      if (name) {
        const extension = name.split(".").pop()!;
        const type = extension === "glb" ? MODEL_TYPE : `image/${extension.replace("jpg", "jpeg")}`;
        const data = new Blob([new Uint8Array(files.get(name)!)], { type });
        home.images.set(picture, URL.createObjectURL(data));
      } else missing_pictures++;
    }
    plans.push(home.put(id, result.plan));
  }
  return { plans, missing_pictures };
}
