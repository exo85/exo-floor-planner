/**
 * Equipment that somebody wants to buy. It is a device like any other, with a made-up entity.
 * Home Assistant does not know it, so it is only in the editor and in the security view. When
 * it is there, it gets its real entity and keeps its place.
 */
export const PLANNED_KINDS = ["camera", "motion", "smoke", "water"] as const;
export type PlannedKind = (typeof PLANNED_KINDS)[number];

export const plannedId = (kind: PlannedKind): string => `planned.${kind}`;

/** Null for everything real. */
export function plannedKind(entityId: string): PlannedKind | null {
  const [domain, kind] = entityId.split(".");
  return domain === "planned" ? (PLANNED_KINDS.find((k) => k === kind) ?? null) : null;
}
