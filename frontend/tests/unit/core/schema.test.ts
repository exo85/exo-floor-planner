import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { buildDemoPlan } from "../../../../preview/demo/build-plan.ts";
import { migrate, parsePlan } from "../../../src/core/schema.ts";
import { normalizeFloor } from "../../../src/core/topology.ts";

const dir = new URL("../../../../tests/fixtures/plans/", import.meta.url).pathname;
const files = (kind: string): [string, unknown][] =>
  readdirSync(dir + kind).map((name) => [
    name,
    JSON.parse(readFileSync(`${dir}${kind}/${name}`, "utf8")),
  ]);

describe("parsePlan", () => {
  test.each(files("valid"))("accepts %s", (_name, plan) => {
    expect(parsePlan(plan)).toMatchObject({ ok: true });
  });

  test.each(files("invalid"))("explains what is wrong in %s", (_name, file) => {
    const { problems, plan } = file as { problems: string[]; plan: unknown };
    const result = parsePlan(plan);
    if (result.ok) throw new Error("should not be accepted");
    expect(result.problems.map((p) => p.path)).toEqual(problems);
    for (const { message } of result.problems) expect(message).not.toBe("");
  });

  test("fills in what is left out", () => {
    const result = parsePlan({ schema: 1, floors: [{ id: "a" }] });
    expect(result).toMatchObject({
      ok: true,
      plan: {
        name: "Home",
        north: 0,
        floors: [{ height: 2.5, rooms: [], background: { image_id: null } }],
      },
    });
  });

  test("a complete plan does not change", () => {
    const plan = buildDemoPlan();
    expect(parsePlan(JSON.parse(JSON.stringify(plan)))).toEqual({ ok: true, plan });
  });

  test("leaves out fields it does not know", () => {
    const result = parsePlan({ schema: 1, evil: 1, floors: [{ id: "a", __proto__x: 2 }] });
    expect(JSON.stringify(result)).not.toMatch(/evil|proto/);
  });
});

describe("migrate", () => {
  test("runs every step in order", () => {
    const steps = {
      1: (p: Record<string, unknown>) => ({ ...p, title: p["name"] }),
      2: (p: Record<string, unknown>) => ({ ...p, title: `${String(p["title"])}!` }),
    };
    expect(migrate({ schema: 1, name: "Home" }, steps, 3)).toEqual({
      schema: 3,
      name: "Home",
      title: "Home!",
    });
  });

  test("a missing step is an error, not a broken plan", () => {
    expect(() => migrate({ schema: 1 }, {}, 2)).toThrow();
  });
});

describe("demo house", () => {
  const plan = buildDemoPlan();

  test("the file in the repository is up to date (npm run demo-plan)", () => {
    const file = JSON.parse(readFileSync(`${dir}valid/demo-house.json`, "utf8")) as unknown;
    expect(file).toEqual(JSON.parse(JSON.stringify(plan)));
  });

  test("is already tidy", () => {
    for (const floor of plan.floors) expect(normalizeFloor(floor)).toEqual(floor);
  });
});
