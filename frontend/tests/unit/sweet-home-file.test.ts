import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { fromZip, openHome } from "../../src/import/sweet-home.ts";
import { homeFile, SMALL_HOME } from "../sweet-home.ts";

const file = (parts: BlobPart[], name = "My house.sh3d"): File => new File(parts, name);
const good = (xml = SMALL_HOME, entry = "Home.xml"): File =>
  file([homeFile({ [entry]: xml }, (data) => new Uint8Array(deflateRawSync(data)))]);

describe("a file of Sweet Home 3D", () => {
  it("becomes a plan with the name of the file", async () => {
    const { plan, left } = await openHome(good(), []);
    expect(plan.name).toBe("My house");
    expect(plan.floors).toHaveLength(2);
    expect(left).toEqual(["Dragon"]);
  });

  it("can be packed or not, with other files before it", async () => {
    const files = { Home: "old format", "0/picture.png": "x".repeat(500), "Home.xml": "<home/>" };
    const pack = (data: Uint8Array): Uint8Array => new Uint8Array(deflateRawSync(data));
    expect(await fromZip(new Blob([homeFile(files, pack)]), "Home.xml")).toBe("<home/>");
    expect(await fromZip(new Blob([homeFile(files)]), "Home.xml")).toBe("<home/>");
    expect(await fromZip(new Blob([homeFile(files)]), "Other")).toBeNull();
  });

  it("says what is wrong", async () => {
    const problem = (f: File): Promise<string> =>
      openHome(f, []).then(
        () => "none",
        (error: Error) => error.message,
      );
    expect(await problem(good(SMALL_HOME, "Home"))).toBe("sweet.old_file");
    expect(await problem(good("<home version='7000'/>"))).toBe("sweet.empty");
    expect(await problem(good("<home>"))).toBe("sweet.damaged");
    expect(await problem(file(["no zip file at all, only some text in it"]))).toBe("sweet.damaged");
    expect(await problem(file([]))).toBe("sweet.damaged");
    const whole = new Uint8Array(await good().arrayBuffer());
    expect(await problem(file([whole.slice(0, whole.length / 2)]))).toBe("sweet.damaged");
    expect(await problem(file([whole.slice(200)]))).toBe("sweet.damaged");
  });

  it("stops when a small file is endless inside", async () => {
    const bomb = good(`<home>${" ".repeat(61e6)}</home>`);
    expect(bomb.size).toBeLessThan(100_000);
    await expect(openHome(bomb, [])).rejects.toThrow("sweet.damaged");
  });
});
