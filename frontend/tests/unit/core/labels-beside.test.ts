import { describe, expect, it } from "vitest";
import { besides, type Box } from "../../../src/core/labels.ts";

const box = (x: number, y: number, w = 24, h = 24): Box => ({ x: x - w / 2, y: y - h / 2, w, h });
const player = box(200, 100, 120, 28);
const SCREEN = 400;
const middle = ({ x, y, w, h }: Box): [number, number] => [x + w / 2, y + h / 2];

describe("the place of a player next to other devices", () => {
  it("stays where it is when nothing is below it", () => {
    expect(besides(player, [box(200, 140), box(300, 100)], SCREEN).box).toEqual(player);
  });

  it("goes to the side, with its cover still at its place", () => {
    const there = besides(player, [box(155, 100)], SCREEN).box;
    expect(middle(there)).toEqual([246, 100]);
    expect(there.x).toBeLessThan(200);
    expect(middle(besides(player, [box(245, 100)], SCREEN).box)).toEqual([154, 100]);
  });

  it("goes above a device at the same place, and below when above is something as well", () => {
    expect(middle(besides(player, [box(200, 100)], SCREEN).box)).toEqual([200, 68]);
    const both = [box(200, 100), box(200, 68), box(150, 68), box(250, 68)];
    expect(middle(besides(player, both, SCREEN).box)).toEqual([200, 132]);
  });

  it("leaves most of another title free", () => {
    const other = box(210, 115, 120, 28);
    const { x, y, w, h } = besides(player, [other], SCREEN).box;
    const wide = Math.min(x + w, other.x + other.w) - Math.max(x, other.x);
    const high = Math.min(y + h, other.y + other.h) - Math.max(y, other.y);
    expect((Math.max(0, wide) * Math.max(0, high)) / (w * h)).toBeLessThan(0.3);
  });

  it("covers nothing of another text when it is told that this matters more", () => {
    const [title, others] = [player, [box(305, 100, 100, 28)]];
    expect(besides(title, others, SCREEN).box).toEqual(title);
    const { x, y, w, h } = besides(title, others, SCREEN, 0, 4).box;
    const isFree = x + w <= 255 || y + h <= 86 || y >= 114;
    expect(isFree).toBe(true);
  });

  it("stays at its last place as long as that is free, so that it does not jump", () => {
    const first = besides(player, [box(200, 100), box(200, 68, 200)], SCREEN);
    expect(middle(first.box)).toEqual([200, 132]);
    expect(besides(player, [box(200, 100)], SCREEN, first.place)).toEqual(first);
    expect(besides(player, [], SCREEN, first.place).box).toEqual(player);
  });

  it("stays on the screen, but does not hold on to what is outside", () => {
    expect(besides(box(20, 100, 120, 28), [], SCREEN).box.x).toBe(4);
    expect(besides(box(390, 100, 120, 28), [], SCREEN).box.x).toBe(276);
    expect(besides(box(-20, 100, 120, 28), [], SCREEN).box.x).toBe(-80);
  });

  it("stays close when everything is full", () => {
    const all = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) =>
      box(150 + (n % 3) * 50, 68 + Math.floor(n / 3) * 32),
    );
    const [x, y] = middle(besides(player, all, SCREEN).box);
    expect(Math.abs(x - 200)).toBeLessThan(60);
    expect(Math.abs(y - 100)).toBeLessThan(40);
  });
});
