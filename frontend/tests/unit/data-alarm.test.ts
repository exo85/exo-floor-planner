import { describe, expect, test } from "vitest";
import {
  isAlarmo,
  loadAlarmo,
  loadGuards,
  loadPast,
  loadWho,
  sensorsAmong,
} from "../../src/data/alarm.ts";
import { isSameTime, stepsOf } from "../../src/core/alarm.ts";
import type { HomeAssistant } from "../../src/data/hass.ts";

const HOME = "alarm_control_panel.home";

/** A Home Assistant that only answers questions, and remembers them. */
function fake(
  answers: Record<string, unknown>,
  more: Partial<HomeAssistant> = {},
): { hass: HomeAssistant; asked: Record<string, unknown>[] } {
  const asked: Record<string, unknown>[] = [];
  const hass = {
    states: {},
    entities: {},
    callWS: (message: { type: string }) => {
      asked.push(message);
      return message.type in answers
        ? Promise.resolve(answers[message.type])
        : Promise.reject(new Error("unknown command"));
    },
    ...more,
  };
  return { hass: hass as unknown as HomeAssistant, asked };
}

describe("the history", () => {
  test("old states, with all digits of their times", async () => {
    const { hass, asked } = fake({
      "history/history_during_period": {
        [HOME]: [
          { s: "disarmed", a: { changed_by: "Anna" }, lu: 1798570778.123 },
          { s: "arming", lu: 1798570779.4567 },
        ],
      },
    });
    const from = Date.parse("2026-12-29T19:00:00Z");
    expect(await loadPast(hass, [HOME], from, from + 60_000, true)).toEqual({
      [HOME]: [
        {
          state: "disarmed",
          attributes: { changed_by: "Anna" },
          at: expect.closeTo(1798570778123, 2),
        },
        { state: "arming", attributes: {}, at: expect.closeTo(1798570779456.7, 2) },
      ],
    });
    expect(asked[0]).toMatchObject({
      start_time: "2026-12-29T19:00:00.000Z",
      end_time: "2026-12-29T19:01:00.000Z",
      entity_ids: [HOME],
      no_attributes: false,
    });
  });

  test("two sensors within the same millisecond stay in their order", async () => {
    const { hass } = fake({
      "history/history_during_period": {
        "binary_sensor.front_door": [{ s: "on", lu: 1798570779.4569 }],
        "binary_sensor.hall": [{ s: "on", lu: 1798570779.4561 }],
      },
    });
    const ids = ["binary_sensor.front_door", "binary_sensor.hall"];
    const from = 1798570770_000;
    const steps = stepsOf(await loadPast(hass, ids, from, null, false), from, from + 3_600_000);
    expect(steps.map((s) => s.entityId)).toEqual([
      "binary_sensor.hall",
      "binary_sensor.front_door",
    ]);
  });

  test("a live state and its record are the same moment", async () => {
    // Live times end at the millisecond. These two came out as two different ones.
    for (const lu of [1798622616.953997, 1798623146.980998, 1798570778.123]) {
      const { hass } = fake({ "history/history_during_period": { [HOME]: [{ s: "on", lu }] } });
      const [recorded] = (await loadPast(hass, [HOME], 0, null, false))[HOME]!;
      const live = Date.parse(new Date(lu * 1000).toISOString());
      expect(isSameTime(recorded!.at, live)).toBe(true);
    }
    expect(isSameTime(1000, 1010)).toBe(false);
  });

  test("no question without an entity: that would mean all of them", async () => {
    const { hass, asked } = fake({});
    expect(await loadPast(hass, [], 0, null, false)).toEqual({});
    expect(asked).toEqual([]);
  });
});

describe("who it was", () => {
  const states = {
    "person.anna": {
      entity_id: "person.anna",
      state: "home",
      attributes: { user_id: "u1", friendly_name: "Anna" },
    },
  };

  test("from the logbook, by the time", async () => {
    const { hass } = fake(
      {
        "logbook/get_events": [
          { when: 100, entity_id: HOME, context_user_id: "u1" },
          { when: 200, entity_id: HOME, context_user_id: "u2" },
          { when: 300, entity_id: HOME },
        ],
      },
      { states, user: { id: "u2", name: "Ben", is_admin: false } },
    );
    const who = await loadWho(hass, HOME, 0);
    expect([99_500, 100_900, 200_000, 300_000, 150_000].map(who)).toEqual([
      "Anna",
      "Anna",
      "Ben",
      null,
      null,
    ]);
  });

  test("without a logbook, the names are missing, and nothing else", async () => {
    const who = await loadWho(fake({}, { states }).hass, HOME, 0);
    expect(who(100_000)).toBeNull();
  });
});

test("other alarms do not tell their sensors: they are on the plan", () => {
  const sensor = (device_class?: string): object => ({
    state: "off",
    attributes: { device_class },
  });
  const { hass } = fake(
    {},
    {
      states: {
        "binary_sensor.hall": sensor("motion"),
        "binary_sensor.door": sensor("door"),
        "binary_sensor.smoke": sensor("smoke"),
        "binary_sensor.plain": sensor(),
        "cover.garage": sensor("garage_door"),
      } as unknown as HomeAssistant["states"],
    },
  );
  const ids = [...Object.keys(hass.states), "binary_sensor.gone"];
  expect(sensorsAmong(hass, ids)).toEqual({
    doors: ["binary_sensor.door"],
    sensors: ["binary_sensor.door", "binary_sensor.hall"],
  });
});

describe("Alarmo", () => {
  const answers = {
    "alarmo/entities": [
      { entity_id: HOME, area_id: "1" },
      { entity_id: "alarm_control_panel.garage", area_id: "2" },
      { entity_id: "alarm_control_panel.master", area_id: 0 },
    ],
    "alarmo/sensors": {
      "binary_sensor.door": { area: "1", enabled: true, type: "door" },
      "binary_sensor.motion": { area: "1", enabled: true, type: "motion" },
      "binary_sensor.old": { area: "1", enabled: false, type: "door" },
      "binary_sensor.gate": { area: "2", enabled: true, type: "door" },
    },
  };
  const entities = {
    [HOME]: { entity_id: HOME, platform: "alarmo" },
    "alarm_control_panel.master": { entity_id: "alarm_control_panel.master", platform: "alarmo" },
  };

  test("its zones, the whole home first, and the sensors of this one", async () => {
    const { hass } = fake(answers, { entities });
    expect(await loadAlarmo(hass, HOME)).toEqual({
      zones: [
        { entityId: "alarm_control_panel.master", whole: true },
        { entityId: HOME, whole: false },
        { entityId: "alarm_control_panel.garage", whole: false },
      ],
      watched: {
        sensors: ["binary_sensor.door", "binary_sensor.motion"],
        doors: ["binary_sensor.door"],
      },
    });
    const whole = await loadAlarmo(hass, "alarm_control_panel.master");
    expect(whole!.watched.doors).toEqual(["binary_sensor.door", "binary_sensor.gate"]);
  });

  test("other alarms are not asked, and an unknown version does no harm", async () => {
    const other = fake(answers);
    expect(isAlarmo(other.hass, HOME)).toBe(false);
    expect(await loadAlarmo(other.hass, HOME)).toBeNull();
    expect(other.asked).toEqual([]);
    expect(await loadAlarmo(fake({}, { entities }).hass, HOME)).toBeNull();
  });
});

describe("which sensors belong to which mode", () => {
  const sensors = {
    "binary_sensor.door": { modes: ["armed_away", "armed_night"], area: "a1" },
    "binary_sensor.hall": { modes: ["armed_away"], area: "a1", type: "motion" },
    "binary_sensor.smoke": { modes: [], always_on: true, area: "a1" },
    "binary_sensor.shed": { modes: ["armed_away", "armed_custom_bypass"], area: "a2" },
    "binary_sensor.old": { modes: ["armed_away"], area: "a1", enabled: false },
  };
  const answers = {
    "alarmo/entities": [
      { entity_id: HOME, area_id: 0 },
      { entity_id: "alarm_control_panel.shed", area_id: "a2" },
    ],
    "alarmo/sensors": sensors,
    "alarmo/areas": { a1: { name: "House" }, a2: { name: "Shed" } },
  };
  const entities = {
    [HOME]: { platform: "alarmo" },
    "alarm_control_panel.shed": { platform: "alarmo" },
  } as unknown as HomeAssistant["entities"];

  test("with their zone, and without what is switched off", async () => {
    const { hass } = fake(answers, { entities });
    expect(await loadGuards(hass, HOME)).toEqual([
      { entityId: "binary_sensor.door", modes: ["away", "night"], always: false, zone: "House" },
      { entityId: "binary_sensor.hall", modes: ["away"], always: false, zone: "House" },
      { entityId: "binary_sensor.smoke", modes: [], always: true, zone: "House" },
      { entityId: "binary_sensor.shed", modes: ["away", "custom"], always: false, zone: "Shed" },
    ]);
  });

  test("the alarm of one zone only knows its own", async () => {
    const { hass } = fake(answers, { entities });
    const found = await loadGuards(hass, "alarm_control_panel.shed");
    expect(found?.map((g) => g.entityId)).toEqual(["binary_sensor.shed"]);
  });

  test("other alarms do not tell, and neither does an Alarmo that is different", async () => {
    expect(await loadGuards(fake(answers).hass, HOME)).toBeNull();
    expect(await loadGuards(fake({}, { entities }).hass, HOME)).toBeNull();
    const odd = { ...answers, "alarmo/sensors": { "binary_sensor.x": {} }, "alarmo/areas": [] };
    expect(await loadGuards(fake(odd, { entities }).hass, HOME)).toEqual([
      { entityId: "binary_sensor.x", modes: [], always: false, zone: "" },
    ]);
  });
});
