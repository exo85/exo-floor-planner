import { describe, expect, it } from "vitest";
import type { EntityState } from "../../../src/core/entity-state.ts";
import { mediaNow, mediaPosition, timeText } from "../../../src/core/media.ts";
import { linkedDevices, shownDevices } from "../../../src/core/plates.ts";
import type { Floor } from "../../../src/core/types.ts";
import { buildDemoPlan } from "../../../../preview/demo/build-plan.ts";

const player = (state: string, attributes: Record<string, unknown> = {}): EntityState => ({
  entity_id: "media_player.tv",
  state,
  attributes,
});

describe("what is playing", () => {
  it("is the song and who sings it", () => {
    const now = mediaNow(
      player("playing", {
        media_content_type: "music",
        media_title: "Paper boats",
        media_artist: "The Lanterns",
        app_name: "Radio",
      }),
    );
    expect(now).toMatchObject({ title: "Paper boats", detail: "The Lanterns", app: "Radio" });
  });

  it("is the series, with season and episode", () => {
    const now = mediaNow(
      player("paused", {
        media_content_type: "tvshow",
        media_series_title: "Harbour",
        media_season: "2",
        media_episode: 5,
        media_title: "Fog",
      }),
    );
    expect(now).toMatchObject({ title: "Harbour", detail: "S2 E5 · Fog" });
  });

  it("falls back to the channel, the app and the source", () => {
    expect(mediaNow(player("playing", { media_channel: "News 1" })).title).toBe("News 1");
    expect(mediaNow(player("on", { app_name: "Films", source: "HDMI 1" })).title).toBe("Films");
    expect(mediaNow(player("on", { source: "HDMI 1" })).title).toBe("HDMI 1");
    expect(mediaNow(player("playing")).title).toBeNull();
  });

  it("never shows the id of an app", () => {
    const id = "com.disney.disneyplus";
    for (const attributes of [
      { app_name: id },
      { source: id },
      { app_id: id },
      { media_title: id },
    ]) {
      const now = mediaNow(player("playing", attributes));
      expect([now.title, now.app]).toEqual(["Disney+", null]);
      expect(now.brand).toMatchObject({ name: "Disney+" });
    }
    const film = mediaNow(player("playing", { media_title: "A film", app_id: id }));
    expect([film.title, film.app]).toEqual(["A film", "Disney+"]);
    expect(mediaNow(player("playing", { app_id: "CC1AD845" })).title).toBeNull();
  });

  it("is nothing while it is off or idle, whatever is left in its attributes", () => {
    for (const state of ["off", "standby", "idle", "unavailable", "unknown"]) {
      const now = mediaNow(player(state, { media_title: "Old", entity_picture: "/old" }));
      expect([now.title, now.picture]).toEqual([null, null]);
    }
  });

  it("takes the picture that comes from Home Assistant itself", () => {
    const both = { entity_picture: "https://x.example/a.jpg", entity_picture_local: "/api/b" };
    expect(mediaNow(player("playing", both)).picture).toBe("/api/b");
    expect(mediaNow(player("playing", { entity_picture: "/api/a" })).picture).toBe("/api/a");
  });

  it("ignores attributes that are no text", () => {
    expect(mediaNow(player("playing", { media_title: { a: 1 }, source: "" })).title).toBeNull();
  });
});

describe("the position", () => {
  const start = Date.parse("2026-12-30T10:00:00Z");
  const song = {
    media_position: 30,
    media_position_updated_at: "2026-12-30T10:00:00Z",
    media_duration: 60,
  };

  it("goes on while it plays, and stops at the end", () => {
    expect(mediaPosition(player("playing", song), start + 10_000)).toBe(40);
    expect(mediaPosition(player("playing", song), start + 90_000)).toBe(60);
    expect(mediaPosition(player("paused", song), start + 10_000)).toBe(30);
  });

  it("is not known for live radio, and never before the start", () => {
    expect(mediaPosition(player("playing", { media_position: 30 }), start)).toBeNull();
    expect(mediaPosition(player("playing", song), start - 5000)).toBe(30);
  });

  it("is written like on a player", () => {
    expect([0, 65, 3725].map(timeText)).toEqual(["0:00", "1:05", "1:02:05"]);
  });
});

describe("players that are linked to furniture", () => {
  const floor = (): Floor => {
    const first = buildDemoPlan().floors[0]!;
    const [piece] = first.furniture;
    return {
      ...first,
      devices: [],
      furniture: [
        { ...piece!, id: "a", x: 1, y: 2, entity: "media_player.tv" },
        { ...piece!, id: "b", entity: "media_player.tv" },
        { ...piece!, id: "c", entity: "switch.lamp" },
        { ...piece!, id: "d", entity: null },
      ],
    };
  };

  it("are shown where the furniture is, each only once", () => {
    const found = linkedDevices(floor());
    expect(found.map((d) => [d.entity_id, d.x, d.y])).toEqual([["media_player.tv", 1, 2]]);
  });

  it("are not shown twice when they are on the plan as a device too", () => {
    const device = { ...linkedDevices(floor())[0]!, id: "own", display: "hidden" as const };
    const both = { ...floor(), devices: [device] };
    expect(linkedDevices(both)).toEqual([]);
    expect(shownDevices(both)).toEqual([device]);
  });
});
