import type { AppBrand } from "../core/apps.ts";
import { refreshAll } from "../ui/define.ts";

let logos: Readonly<Record<string, string>> | null = null;
let loading: Promise<void> | null = null;

async function load(): Promise<void> {
  try {
    logos = (await import("./app-logos.ts")).APP_LOGOS;
    refreshAll();
  } catch {
    // Perhaps the network was gone for a moment.
    loading = null;
  }
}

/** Never fails. Without logos, one sees the names of the apps. */
export const loadLogos = (): Promise<void> => (loading ??= load());

/** The drawing of a logo. The first one loads all of them, and then everything is drawn again. */
export function logoPath(brand: AppBrand | null): string | null {
  if (!brand?.logo) return null;
  if (!logos) void loadLogos();
  return logos?.[brand.logo] ?? null;
}
