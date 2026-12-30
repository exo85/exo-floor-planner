import { describe, expect, it } from "vitest";
import type { EntityState } from "../../../src/core/entity-state.ts";
import { FURNITURE, furnitureType } from "../../../src/core/furniture.ts";
import { appColor, screenFace, screensOf, shownOn } from "../../../src/core/screens.ts";
import { NO_LINKS, USUAL_LOOK, type Floor, type Furniture } from "../../../src/core/types.ts";

const piece = (type: string, more: Partial<Furniture> = {}): Furniture => {
  const { w, d, h, z } = furnitureType(type)!;
  return {
    ...USUAL_LOOK,
    ...NO_LINKS,
    id: type,
    type,
    x: 2,
    y: 3,
    w,
    d,
    h,
    z,
    rotation: 0,
    color: null,
    wood_color: null,
    part_colors: {},
    ...more,
  };
};
const state = (value: string, attributes: Record<string, unknown> = {}): EntityState =>
  ({ state: value, attributes }) as EntityState;
const NOW = Date.parse("2026-05-01T12:00:00Z");
const TV = "media_player.tv";
const CAMERA = "camera.door";
const PICTURE = "0123456789abcdef0123456789abcdef";
const film = state("playing", {
  media_title: "A film",
  app_name: "Netflix",
  entity_picture: "/art",
});

describe("the face of a screen", () => {
  it("is in front of the glass of a TV, and as large", () => {
    const face = screenFace(piece("wall_tv"))!;
    expect(face.w).toBeLessThanOrEqual(1.45);
    expect(face.w).toBeGreaterThan(1.4);
    expect(face.y).toBeGreaterThan(0.04);
    expect(face.y).toBeLessThan(0.05);
  });

  it("grows with the piece", () => {
    expect(screenFace(piece("tv", { w: 2.8 }))!.w).toBeGreaterThan(2.3);
  });

  it("is there for everything that shows pictures, and for nothing else", () => {
    const all = FURNITURE.filter(({ type }) => screenFace(piece(type))).map((f) => f.type);
    expect(all).toEqual(
      expect.arrayContaining(["tv", "media_wall", "projector_screen", "desk", "wall_tablet"]),
    );
    expect(all).not.toContain("inverter");
    expect(all).not.toContain("sofa");
  });
});

describe("what a screen shows", () => {
  const screen = { shows: null, rules: [] };

  it("nothing at all without a device", () => {
    expect(shownOn(piece("tv"), {}, NOW)).toBeNull();
    expect(shownOn(piece("tv", { entity: "switch.tv" }), {}, NOW)).toBeNull();
  });

  it("what its player plays, also without any settings", () => {
    const tv = piece("tv", { entity: TV });
    const shown = shownOn(tv, { [TV]: film }, NOW)!;
    expect(shown.what).toMatchObject({ kind: "player", title: "A film", picture: "/art" });
    expect(shown.what).toMatchObject({ color: appColor("Netflix") });
  });

  it("is dark when the player is off or gone", () => {
    const tv = piece("tv", { entity: TV });
    for (const states of [{}, { [TV]: state("off") }, { [TV]: state("unavailable") }]) {
      expect(shownOn(tv, states, NOW)!.what).toEqual({ kind: "off" });
    }
  });

  it("shows a camera, or an own picture", () => {
    const states = { [CAMERA]: state("idle", { entity_picture: "/cam" }) };
    const camera = piece("tv", { screen: { ...screen, shows: CAMERA } });
    expect(shownOn(camera, states, NOW)!.what).toEqual({ kind: "camera", entity: CAMERA });
    const own = piece("tv", { screen: { ...screen, shows: PICTURE } });
    expect(shownOn(own, {}, NOW)!.what).toEqual({ kind: "own", id: PICTURE });
  });

  it("follows the first rule that is true", () => {
    const rules = [
      { entity: "binary_sensor.bell", state: "on", shows: CAMERA },
      { entity: "binary_sensor.night", state: "on", shows: PICTURE },
    ];
    const tv = piece("tv", { entity: TV, screen: { shows: null, rules } });
    const kindOf = (bell: string, night: string): string =>
      shownOn(
        tv,
        {
          [TV]: film,
          [CAMERA]: state("idle", { entity_picture: "/cam" }),
          "binary_sensor.bell": state(bell),
          "binary_sensor.night": state(night),
        },
        NOW,
      )!.what.kind;
    expect(kindOf("on", "on")).toBe("camera");
    expect(kindOf("off", "on")).toBe("own");
    expect(kindOf("off", "off")).toBe("player");
  });

  it("goes on with the next rule when the camera does not answer", () => {
    const rules = [{ entity: "binary_sensor.bell", state: "on", shows: CAMERA }];
    const tv = piece("tv", { entity: TV, screen: { shows: null, rules } });
    const states = {
      [TV]: film,
      [CAMERA]: state("unavailable"),
      "binary_sensor.bell": state("on"),
    };
    expect(shownOn(tv, states, NOW)!.what.kind).toBe("player");
  });

  it("shows a doorbell that only knows moments for one minute", () => {
    const rules = [{ entity: "event.bell", state: "", shows: CAMERA }];
    const tv = piece("tv", { entity: TV, screen: { shows: null, rules } });
    const at = (time: string) =>
      shownOn(
        tv,
        {
          [TV]: film,
          [CAMERA]: state("idle", { entity_picture: "/cam" }),
          "event.bell": state(time),
        },
        NOW,
      )!;
    const rung = at("2026-05-01T11:59:30Z");
    expect(rung.what.kind).toBe("camera");
    expect(rung.until).toBe(NOW + 30_000);
    expect(at("2026-05-01T11:58:00Z").what.kind).toBe("player");
    expect(at("unknown").what.kind).toBe("player");
    expect(at("unknown").until).toBeNull();
  });
});

it("finds the screens of a floor", () => {
  const furniture = [
    piece("tv", { entity: TV }),
    piece("wall_tv"),
    piece("sofa", { entity: TV }),
    piece("desk", { screen: { shows: CAMERA, rules: [] } }),
  ];
  expect(screensOf({ furniture } as unknown as Floor).map((s) => s.piece.type)).toEqual([
    "tv",
    "desk",
  ]);
});

it("knows the colours of apps, also with other names around them", () => {
  expect(appColor("YouTube Kids")).toBe(appColor("youtube"));
  expect(appColor("Something else")).toBeNull();
  expect(appColor(null)).toBeNull();
});
