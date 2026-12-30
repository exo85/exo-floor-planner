import { describe, expect, it } from "vitest";
import type { Box } from "../../../src/core/labels.ts";
import { cardCount, placeCard, wantsCard } from "../../../src/core/player-cards.ts";
import type { Point } from "../../../src/core/types.ts";

const SIZE = { width: 1000, height: 700 };
const CARD = { w: 230, h: 130 };
const around = ([x, y]: Point, r = 12): Box => ({ x: x - r, y: y - r, w: 2 * r, h: 2 * r });
const area = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

describe("which players get a card", () => {
  const now = Date.parse("2026-01-01T12:00:00Z");
  const player = (state: string, last_changed?: string) => ({
    entity_id: "media_player.a",
    state,
    attributes: {},
    ...(last_changed ? { last_changed } : {}),
  });

  it("is what plays or is on", () => {
    for (const state of ["playing", "buffering", "on"]) {
      expect(wantsCard(player(state), "auto", now)).toBe(true);
    }
    for (const state of ["off", "standby", "idle", "unavailable", "unknown"]) {
      expect(wantsCard(player(state), "auto", now)).toBe(false);
    }
    expect(wantsCard(undefined, "auto", now)).toBe(false);
  });

  it("stays for a while after somebody pressed pause", () => {
    expect(wantsCard(player("paused", "2026-01-01T11:55:00Z"), "auto", now)).toBe(true);
    expect(wantsCard(player("paused", "2026-01-01T09:00:00Z"), "auto", now)).toBe(false);
    expect(wantsCard(player("paused"), "auto", now)).toBe(false);
  });

  it("is not for a device that shows only its title or its icon", () => {
    for (const display of ["label", "icon", "hidden", "picture"] as const) {
      expect(wantsCard(player("playing"), display, now)).toBe(false);
    }
  });

  it("depends on the space", () => {
    expect(cardCount({ width: 280, height: 400 })).toBe(0);
    expect(cardCount({ width: 500, height: 200 })).toBe(0);
    expect(cardCount({ width: 390, height: 500 })).toBe(1);
    expect(cardCount({ width: 390, height: 700 })).toBe(1);
    expect(cardCount({ width: 1300, height: 800 })).toBe(4);
  });
});

describe("the place of a card", () => {
  it("is next to its player and never on it", () => {
    const at: Point = [500, 350];
    const { box } = placeCard(at, CARD, [], [], SIZE);
    expect(area(box, around(at))).toBe(0);
    expect(Math.abs(box.x + box.w / 2 - 500)).toBeLessThan(200);
    expect(Math.abs(box.y + box.h / 2 - 350)).toBeLessThan(160);
  });

  it("is on the screen, also in a corner", () => {
    for (const at of [
      [5, 5],
      [995, 5],
      [5, 695],
      [995, 695],
    ] as const) {
      const { box } = placeCard(at, CARD, [], [around(at)], SIZE);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(1000);
      expect(box.y + box.h).toBeLessThanOrEqual(700);
      expect(area(box, around(at, 5))).toBe(0);
    }
  });

  it("goes where it hides no other device", () => {
    const at: Point = [500, 350];
    const others = [400, 450, 550, 600].flatMap((x) =>
      [230, 260, 290, 320].map((y) => around([x, y])),
    );
    const { box } = placeCard(at, CARD, others, [], SIZE);
    expect(others.filter((o) => area(box, o) > 0)).toEqual([]);
  });

  it("does not cover another card, even if it hides a device then", () => {
    const at: Point = [500, 350];
    const first = placeCard(at, CARD, [], [], SIZE).box;
    const second = placeCard([510, 350], CARD, [], [first], SIZE).box;
    expect(area(first, second)).toBe(0);
  });

  it("stays on its side while that is good enough", () => {
    const first = placeCard([500, 350], CARD, [], [], SIZE);
    const other = around([first.box.x + 10, first.box.y + 10], 6);
    const moved = placeCard([500, 350], CARD, [other], [], SIZE);
    expect(moved.place).not.toBe(first.place);
    // What was in the way is gone. It would only jump back and forth.
    expect(placeCard([502, 351], CARD, [], [], SIZE, moved.place).place).toBe(moved.place);
  });

  it("does not stay where it covers a corner of another card", () => {
    const at: Point = [500, 350];
    const first = placeCard(at, CARD, [], [], SIZE);
    const { x, y } = first.box;
    const other = { x: x + CARD.w - 40, y: y - CARD.h + 30, w: CARD.w, h: CARD.h };
    expect(area(first.box, other)).toBeGreaterThan(0);
    expect(area(placeCard(at, CARD, [], [other], SIZE, first.place).box, other)).toBe(0);
  });
});
