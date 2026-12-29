/** Unsaved work, kept in this browser until it is saved or thrown away. */
import { parsePlan } from "../core/schema.ts";
import type { Plan } from "../core/types.ts";

export interface Draft {
  readonly plan: Plan;
  /** The version that the changes are based on. */
  readonly revision: number;
  readonly time: number;
}

const key = (planId: string): string => `exo-floor-planner-draft-${planId}`;

export function readDraft(planId: string): Draft | null {
  try {
    const text = localStorage.getItem(key(planId));
    if (!text) return null;
    const { plan, revision, time } = JSON.parse(text) as Partial<Draft>;
    const result = parsePlan(plan);
    return result.ok && typeof revision === "number" && typeof time === "number"
      ? { plan: result.plan, revision, time }
      : null;
  } catch {
    return null;
  }
}

export function writeDraft(planId: string, draft: Draft): void {
  try {
    localStorage.setItem(key(planId), JSON.stringify(draft));
  } catch {
    // No space or not allowed. The browser still warns before the page is closed.
  }
}

export function removeDraft(planId: string): void {
  try {
    localStorage.removeItem(key(planId));
  } catch {
    // Not allowed, so there is nothing to remove.
  }
}
