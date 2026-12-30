/** Who may open and edit the plan, and who sees a room, a device or a button. For administrators. */
import { html, nothing, type TemplateResult } from "lit";
import type { ItemRef } from "../core/ops.ts";
import { seenOf, setSeen } from "../core/rights.ts";
import { RIGHTS_BUTTONS, type Plan, type SeenBy } from "../core/types.ts";
import type { HomeUser } from "../data/users.ts";
import { t } from "../i18n/editor.ts";
import type { EditorState } from "./editor-state.ts";
import { checkField, selectField } from "./fields.ts";
import { section } from "./section.ts";

interface RightsHost {
  readonly state: EditorState;
  /** Null for somebody who may not decide this. */
  readonly users: readonly HomeUser[] | null;
}

/** Administrators see everything, so there is nothing to choose for them. */
const others = (users: readonly HomeUser[]): readonly HomeUser[] => users.filter((u) => !u.isAdmin);

function names(users: readonly HomeUser[], ids: readonly string[]): string {
  const known = users.filter((u) => ids.includes(u.id)).map((u) => u.name);
  return known.length > 0 ? known.join(", ") : t("rights.only_admins");
}

const seenText = (users: readonly HomeUser[], seen: SeenBy): string =>
  seen === null ? t("rights.everybody") : names(users, seen);

/** One tick for each person. Who is not known any more stays, until somebody changes the list. */
const people = (
  users: readonly HomeUser[],
  chosen: readonly string[],
  change: (ids: string[]) => void,
): TemplateResult =>
  html`${others(users).map((user) =>
    checkField({
      label: user.name,
      value: chosen.includes(user.id),
      change: (on) => change(on ? [...chosen, user.id] : chosen.filter((id) => id !== user.id)),
    }),
  )}`;

function seenField(options: {
  label: string;
  users: readonly HomeUser[];
  value: SeenBy;
  change: (seen: SeenBy) => void;
}): TemplateResult {
  const { label, users, value, change } = options;
  return html`<div class="who" role="group" aria-label=${label}>
    ${selectField({
      label,
      value: value === null ? "all" : "some",
      options: [
        { value: "all", label: t("rights.everybody") },
        { value: "some", label: t("rights.some") },
      ],
      // Starts with everybody, so that one only takes away who should not see it.
      change: (who) => change(who === "all" ? null : others(users).map((u) => u.id)),
    })}
    ${value === null ? nothing : people(users, value, change)}
  </div>`;
}

const nobodyElse = (): TemplateResult => html`<p class="help">${t("rights.nobody_else")}</p>`;

/** For what is selected: rooms, areas, devices, furniture, doors and windows. */
export function seenSection(
  { state, users }: RightsHost,
  refs: readonly ItemRef[],
): TemplateResult | typeof nothing {
  if (!users) return nothing;
  const all = seenOf(state.floor, refs);
  const [first] = all;
  if (first === undefined) return nothing;
  const same = all.every((seen) => String(seen) === String(first) && !seen === !first);
  const rooms = refs.some((r) => r.kind === "room" || r.kind === "ground");
  const content =
    others(users).length === 0
      ? nobodyElse()
      : html`${same ? nothing : html`<p class="help">${t("rights.different")}</p>`}
          ${seenField({
            label: t("rights.who_sees"),
            users,
            value: same ? first : null,
            change: (seen) =>
              state.commitFloor(setSeen(state.committedFloor, refs, seen), {
                merge: `seen.${refs.map((r) => r.id).join()}`,
              }),
          })}
          <p class="help">${t(rooms ? "rights.room_help" : "rights.item_help")}</p>`;
  return section("seen", t("rights.who_sees"), content, {
    icon: "eye",
    hint: same ? seenText(users, first) : t("rights.different"),
  });
}

/** For the floor that is shown. */
export function floorSeenSection({ state, users }: RightsHost): TemplateResult | typeof nothing {
  if (!users || others(users).length === 0 || state.plan.floors.length < 2) return nothing;
  const { floor } = state;
  return section(
    "seen_floor",
    t("rights.who_sees_floor"),
    html`${seenField({
        label: t("rights.who_sees_floor"),
        users,
        value: floor.seen_by,
        change: (seen_by) =>
          state.commitFloor({ ...state.committedFloor, seen_by }, { merge: "seen.floor" }),
      })}
      <p class="help">${t("rights.floor_help")}</p>`,
    { icon: "eye", hint: seenText(users, floor.seen_by) },
  );
}

/** For the whole plan. */
export function rightsSection({ state, users }: RightsHost): TemplateResult | typeof nothing {
  if (!users) return nothing;
  const { rights } = state.plan;
  const change = (patch: Partial<Plan["rights"]>, merge: string): void =>
    state.commit(
      { ...state.plan, rights: { ...state.plan.rights, ...patch } },
      { merge: `rights.${merge}` },
    );
  const setButton = (name: (typeof RIGHTS_BUTTONS)[number], seen: SeenBy): void => {
    const { [name]: _old, ...rest } = state.plan.rights.buttons;
    change({ buttons: seen === null ? rest : { ...rest, [name]: seen } }, name);
  };
  const content =
    others(users).length === 0
      ? nobodyElse()
      : html`<p class="help">${t("rights.help")}</p>
          ${seenField({
            label: t("rights.open"),
            users,
            value: rights.open,
            change: (open) => change({ open }, "open"),
          })}
          <div class="who" role="group" aria-label=${t("rights.edit")}>
            <h3>${t("rights.edit")}</h3>
            ${people(users, rights.edit, (edit) => change({ edit }, "edit"))}
            <p class="help">${t("rights.edit_help")}</p>
          </div>
          <h3>${t("rights.buttons")}</h3>
          ${RIGHTS_BUTTONS.map((name) =>
            seenField({
              label: t(`rights.button.${name}`),
              users,
              value: rights.buttons[name] ?? null,
              change: (seen) => setButton(name, seen),
            }),
          )}
          <p class="help">${t("rights.limit")}</p>`;
  return section("rights", t("rights.title"), content, {
    icon: "rights",
    hint: rights.open ? names(users, rights.open) : t("rights.everybody"),
  });
}
