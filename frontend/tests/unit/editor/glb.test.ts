import { describe, expect, test } from "vitest";
import { MOST_TRIANGLES, glbProblem } from "../../../src/editor/glb.ts";
import { armchair, makeGlb } from "../../make-glb.ts";

const block = { blocks: [[0, 0, 0, 1, 1, 1]], color: [1, 1, 1] } as const;
const changed = (change: (model: Record<string, unknown>) => void): unknown =>
  glbProblem(makeGlb([block], change).buffer);

describe("which .glb files can be used", () => {
  test("one with everything inside", () => {
    expect(glbProblem(armchair().buffer)).toBeNull();
  });

  test("not one that is damaged or something else", () => {
    expect(glbProblem(new ArrayBuffer(0))).toEqual({ key: "damaged" });
    expect(glbProblem(new TextEncoder().encode("PK a zip file with a name").buffer)).toEqual({
      key: "damaged",
    });
    expect(glbProblem(armchair().slice(0, 200).buffer)).toEqual({ key: "damaged" });
    const old = armchair();
    old[4] = 1;
    expect(glbProblem(old.buffer)).toEqual({ key: "damaged" });
    expect(changed((m) => (m["accessors"] = "no"))).toEqual({ key: "damaged" });
  });

  test("not one that loads something from elsewhere", () => {
    expect(changed((m) => (m["images"] = [{ uri: "https://example.com/a.png" }]))).toEqual({
      key: "other_files",
    });
  });

  test("not one with a compression that nobody can read here", () => {
    expect(
      changed(
        (m) => (m["extensionsRequired"] = ["KHR_texture_transform", "KHR_draco_mesh_compression"]),
      ),
    ).toEqual({ key: "extension", detail: "KHR_draco_mesh_compression" });
  });

  test("not one that is empty or too heavy", () => {
    expect(changed((m) => (m["nodes"] = []))).toEqual({ key: "empty" });
    // A box has 12 triangles.
    const nodes = Array.from({ length: MOST_TRIANGLES / 12 + 1 }, () => ({ mesh: 0 }));
    expect(changed((m) => (m["nodes"] = nodes))).toEqual({
      key: "too_many",
      detail: String(MOST_TRIANGLES + 12),
    });
  });
});
