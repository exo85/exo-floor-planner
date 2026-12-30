import { beforeEach, describe, expect, it, vi } from "vitest";

const stored = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
});

const load = async (): Promise<typeof import("../../src/ui/menus.ts")> => {
  vi.resetModules();
  return import("../../src/ui/menus.ts");
};

describe("the look of the menus", () => {
  beforeEach(() => stored.clear());

  it("stays as it was until somebody chooses the new one", async () => {
    expect((await load()).menuLook()).toBe("classic");
  });

  it("is remembered on this device, next to its other choices", async () => {
    stored.set("exo-floor-planner", JSON.stringify({ walls: "low" }));
    (await load()).chooseMenus("modern");
    expect((await load()).menuLook()).toBe("modern");
    expect(JSON.parse(stored.get("exo-floor-planner")!)).toEqual({ walls: "low", menus: "modern" });
  });

  it("ignores what it does not know", async () => {
    stored.set("exo-floor-planner", JSON.stringify({ menus: "steampunk" }));
    expect((await load()).menuLook()).toBe("classic");
  });

  it("tells all open menus at once, until they are closed", async () => {
    const { chooseMenus, onMenus } = await load();
    const seen: string[] = [];
    const stop = onMenus(() => seen.push("changed"));
    chooseMenus("modern");
    stop();
    chooseMenus("classic");
    expect(seen).toEqual(["changed"]);
  });

  it("can also be switched when the browser remembers nothing", async () => {
    vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new Error("refused");
    });
    const { chooseMenus, menuLook } = await load();
    chooseMenus("modern");
    expect(menuLook()).toBe("modern");
  });
});
