/** Conditions that change how a button or a piece of furniture looks. */
import type { States } from "./device-state.ts";
import type { LookRule } from "./types.ts";

const plain = (text: string): string => text.trim().toLowerCase();
/** Null for what is no number, such as "unavailable" or nothing at all. */
const numberIn = (text: string): number | null =>
  text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : null;

function isTrue({ test, value }: LookRule, state: string): boolean {
  const [now, limit] = [numberIn(state), numberIn(value)];
  const bothNumbers = now !== null && limit !== null;
  const isSame = bothNumbers ? now === limit : plain(state) === plain(value);
  switch (test) {
    case "is":
      return isSame;
    case "is_not":
      return !isSame;
    case "above":
      return bothNumbers && now > limit;
    case "below":
      return bothNumbers && now < limit;
  }
}

/** The first condition that is true. `own` is the device of the thing itself. */
export function lookNow(
  rules: readonly LookRule[],
  own: string | null,
  states: States,
): LookRule | null {
  return (
    rules.find((rule) => {
      const state = states[rule.entity ?? own ?? ""];
      return state !== undefined && isTrue(rule, state.state);
    }) ?? null
  );
}
