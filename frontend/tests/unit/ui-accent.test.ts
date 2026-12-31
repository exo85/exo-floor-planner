import { beforeEach, describe, expect, it, vi } from "vitest";
import { contrast } from "../../src/core/colors.ts";

const stored = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
});
const style = new Map<string, string>();
vi.stubGlobal("document", {
  documentElement: {
    style: {
      setProperty: (name: string, value: string) => void style.set(name, value),
      removeProperty: (name: string) => void style.delete(name),
    },
  },
});

const load = async (): Promise<typeof import("../../src/ui/accent.ts")> => {
  vi.resetModules();
  return import("../../src/ui/accent.ts");
};

describe("the accent colour of this device", () => {
  beforeEach(() => {
    stored.clear();
    style.clear();
  });

  it("is the one of Home Assistant until somebody chooses another one", async () => {
    const { chosenAccent, showAccent } = await load();
    showAccent(false);
    expect(chosenAccent()).toBeNull();
    expect(style.size).toBe(0);
  });

  it("is remembered next to the other choices, and shown right away", async () => {
    stored.set("exo-floor-planner", JSON.stringify({ menus: "modern" }));
    (await load()).chooseAccent("#8e24aa");
    expect(JSON.parse(stored.get("exo-floor-planner")!)).toEqual({
      menus: "modern",
      accent: "#8e24aa",
    });
    expect(style.get("--ph-own-accent")).toBe("#8e24aa");
    expect(style.get("--ph-menu-accent")).toBe("#8e24aa");
    expect(style.get("--ph-own-on-accent")).toBe("#ffffff");
    expect((await load()).chosenAccent()).toBe("#8e24aa");
  });

  it("goes back to the one of Home Assistant", async () => {
    const { chooseAccent, chosenAccent } = await load();
    chooseAccent("#8e24aa");
    chooseAccent(null);
    expect(chosenAccent()).toBeNull();
    expect(style.size).toBe(0);
  });

  it("can be seen on a bright and on a dark ground, whatever was chosen", async () => {
    const { chooseAccent, showAccent } = await load();
    for (const color of ["#ffeb3b", "#ffffff", "#000000", "#1a237e", "#e53935"]) {
      chooseAccent(color);
      showAccent(false);
      expect(contrast(style.get("--ph-own-accent")!, "#ffffff")).toBeGreaterThanOrEqual(3);
      showAccent(true);
      expect(contrast(style.get("--ph-own-accent")!, "#1c1c1c")).toBeGreaterThanOrEqual(3);
    }
  });

  it("ignores what is no colour, because it ends up in a style", async () => {
    for (const accent of ["red; background: url(x)", 7, "#12"]) {
      stored.set("exo-floor-planner", JSON.stringify({ accent }));
      const { chosenAccent, showAccent } = await load();
      showAccent(false);
      expect(chosenAccent()).toBeNull();
      expect(style.size).toBe(0);
    }
  });
});
