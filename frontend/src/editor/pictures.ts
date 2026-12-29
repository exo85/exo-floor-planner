/** Loads background pictures. They need a login, so the browser gets a signed address. */
import type { HomeAssistant } from "../data/hass.ts";

export const IMAGE_PATH = "/api/exo_floor_planner/images";

export interface LoadedPicture {
  readonly id: string;
  readonly url: string;
  readonly width: number;
  readonly height: number;
}

const loaded = new Map<string, Promise<LoadedPicture>>();

export function loadPicture(hass: HomeAssistant, id: string): Promise<LoadedPicture> {
  let picture = loaded.get(id);
  if (!picture) {
    picture = load(hass, id);
    loaded.set(id, picture);
    picture.catch(() => loaded.delete(id));
  }
  return picture;
}

async function load(hass: HomeAssistant, id: string): Promise<LoadedPicture> {
  const { path } = await hass.callWS<{ path: string }>({
    type: "auth/sign_path",
    path: `${IMAGE_PATH}/${id}`,
    // Long enough for an evening of drawing.
    expires: 12 * 60 * 60,
  });
  const image = new Image();
  image.src = hass.hassUrl ? hass.hassUrl(path) : path;
  await image.decode();
  return { id, url: image.src, width: image.naturalWidth, height: image.naturalHeight };
}

export interface UploadedPicture {
  readonly image_id: string;
  readonly width: number;
  readonly height: number;
}

export async function uploadPicture(hass: HomeAssistant, file: Blob): Promise<UploadedPicture> {
  const form = new FormData();
  form.append("file", file, "plan");
  const response = await hass.fetchWithAuth(IMAGE_PATH, { method: "POST", body: form });
  if (response.ok) return (await response.json()) as UploadedPicture;
  let message = `${response.status}`;
  try {
    const answer = (await response.json()) as { message?: string };
    message = answer.message ?? message;
  } catch {
    // No text in the answer, for example from a proxy.
  }
  throw new Error(message);
}
