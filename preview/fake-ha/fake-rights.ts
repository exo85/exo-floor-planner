/**
 * Who sees what, like `rights.py` does on the server. Shorter: only what the demo needs. What the
 * real one takes out is tested in `tests/test_rights.py`.
 */
import { pointInPolygon } from "../../frontend/src/core/geometry/polygon.ts";
import type { Floor, Plan, Point, SeenBy } from "../../frontend/src/core/types.ts";
import type { Access } from "../../frontend/src/data/plan-client.ts";

export interface FakeUser {
  readonly id: string;
  readonly name: string;
  readonly is_admin: boolean;
}

export const USERS: readonly FakeUser[] = [
  { id: "demo", name: "Demo", is_admin: true },
  { id: "visitor", name: "Visitor", is_admin: false },
  { id: "grandma", name: "Grandma", is_admin: false },
];

const KINDS = ["rooms", "grounds", "openings", "furniture", "devices"] as const;
const isFor = (seen: SeenBy, user: FakeUser): boolean => seen === null || seen.includes(user.id);

export const canEdit = (plan: Plan, user: FakeUser): boolean =>
  user.is_admin || plan.rights.edit.includes(user.id);

export const canOpen = (plan: Plan, user: FakeUser): boolean =>
  canEdit(plan, user) ||
  (isFor(plan.rights.open, user) && plan.floors.some((f) => isFor(f.seen_by, user)));

export function planFor(
  plan: Plan,
  user: FakeUser,
  inArea: (areaId: string | null) => readonly string[],
): { plan: Plan; access: Access } {
  const can_edit = canEdit(plan, user);
  if (can_edit) {
    const access = { can_edit, hidden_entities: [], hidden_places: [], hidden_buttons: [] };
    return { plan, access };
  }
  const hidden = new Set<string>();
  const places: string[] = [];
  const hide = (ids: readonly (string | null | undefined)[]): void => {
    for (const id of ids) if (id) hidden.add(id);
  };
  const cut = (floor: Floor): Floor => {
    const gone = [...floor.rooms, ...floor.grounds].filter((r) => !isFor(r.seen_by, user));
    const isGone = (item: { x: number; y: number; seen_by: SeenBy }): boolean => {
      const at: Point = [item.x, item.y];
      const room = floor.rooms.find((r) => pointInPolygon(at, r.points));
      return (
        !isFor(item.seen_by, user) ||
        gone.some((r) => (room ? r === room : pointInPolygon(at, r.points)))
      );
    };
    for (const room of gone) {
      places.push(room.id);
      hide(inArea(room.area_id));
    }
    for (const d of floor.devices.filter(isGone)) hide([d.entity_id]);
    for (const f of floor.furniture.filter(isGone)) hide([f.entity, ...f.door_entities]);
    for (const o of floor.openings) {
      if (!isFor(o.seen_by, user)) hide([o.contact_entity, o.cover_entity, o.lock_entity]);
    }
    const empty = { name: "", name_at: null, area_id: null };
    return {
      ...floor,
      rooms: floor.rooms.map((r) => (gone.includes(r) ? { ...r, ...empty, sensors: {} } : r)),
      grounds: floor.grounds.map((r) => (gone.includes(r) ? { ...r, ...empty } : r)),
      devices: floor.devices.filter((d) => !isGone(d)),
      furniture: floor.furniture.filter((f) => !isGone(f)),
    };
  };
  const seen = plan.floors.filter((f) => {
    if (isFor(f.seen_by, user)) return true;
    hide(f.devices.map((d) => d.entity_id));
    return false;
  });
  const floors = seen.map(cut).map((f) => {
    const link = (id: string | null): string | null => (id && hidden.has(id) ? null : id);
    return {
      ...f,
      devices: f.devices.filter((d) => !hidden.has(d.entity_id)),
      furniture: f.furniture.map((p) => ({ ...p, entity: link(p.entity) })),
      openings: f.openings.map((o) => ({
        ...o,
        contact_entity: link(o.contact_entity),
        cover_entity: link(o.cover_entity),
        lock_entity: link(o.lock_entity),
      })),
    };
  });
  return {
    plan: {
      ...plan,
      rights: { open: null, edit: [], buttons: {} },
      floors: floors.map((floor) => ({
        ...floor,
        ...Object.fromEntries(
          KINDS.map((kind) => [kind, floor[kind].map((item) => ({ ...item, seen_by: null }))]),
        ),
        seen_by: null,
      })),
    },
    access: {
      can_edit,
      hidden_entities: [...hidden],
      hidden_places: places,
      hidden_buttons: Object.entries(plan.rights.buttons)
        .filter(([, users]) => !users.includes(user.id))
        .map(([name]) => name),
    },
  };
}
