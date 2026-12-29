/** What this phone or tablet can do. Only asked when 3D is wanted. */
import type { Hardware } from "../core/view-choice.ts";

let known: Hardware | null = null;

export function readHardware(): Hardware {
  if (known) return known;
  let webgl = false;
  let software = false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (gl) {
      webgl = true;
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
      software = /swiftshader|llvmpipe|software|basic render/i.test(name);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    // Some browsers throw instead of returning nothing.
  }
  const { deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  known = {
    webgl,
    software,
    cores: navigator.hardwareConcurrency || 4,
    memory: deviceMemory ?? null,
  };
  return known;
}
