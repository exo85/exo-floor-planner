/** The electrical installation in the panel: what to place, all breakers, and one point. */
import { html, nothing, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { findItem } from "../core/ops.ts";
import { WIRING_KINDS, type Circuit, type WiringKind, type WiringPoint } from "../core/types.ts";
import {
  addCircuit,
  circuitColor,
  dataHubOf,
  isData,
  removeCircuit,
  setCircuit,
  toggleControl,
  updateCircuit,
  wiringItems,
  type WiringItem,
} from "../core/wiring.ts";
import { domainOf } from "../core/device-state.ts";
import { entityName } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { t as word } from "../i18n/wiring.ts";
import { iconPath } from "../ui/icons.ts";
import { WIRING_ICON } from "../wiring/marks.ts";
import { circuitName, itemInRoom } from "../wiring/names.ts";
import { button, linkField, numberField, selectField, textField } from "./fields.ts";
import { colorField } from "./finish-fields.ts";
import { icon } from "./icons.ts";
import { renderItemButtons, type InspectorHost } from "./inspector.ts";
import { panelHead, section } from "./section.ts";
import { renderSupply } from "./supply-fields.ts";
import type { LinkTarget } from "./tools/wiring-tools.ts";

export interface WiringHost extends InspectorHost {
  readonly wiringKind: WiringKind | null;
  /** The next taps belong to this. */
  readonly linking: LinkTarget | null;
  /** The breaker of what is placed next. */
  readonly nextCircuit: string | null;
  /** The breaker whose settings are open. */
  readonly openCircuit: string | null;
  chooseWiring(kind: WiringKind | null): void;
  link(target: LinkTarget | null): void;
  setNextCircuit(id: string | null): void;
  setOpenCircuit(id: string | null): void;
}

const NEW = "+";

/** With "None" and "New breaker". `change` also gets the plan with the new one. */
function breakerField(
  { state }: InspectorHost,
  label: string,
  value: string | null,
  change: (id: string | null, plan: typeof state.plan) => void,
): TemplateResult {
  const { plan } = state;
  return selectField({
    label,
    value: value ?? "",
    options: [
      { value: "", label: t("wiring.none") },
      ...plan.circuits.map((c) => ({ value: c.id, label: circuitName(c) })),
      { value: NEW, label: t("wiring.new_breaker") },
    ],
    change: (id) => {
      if (id !== NEW) {
        change(id || null, plan);
        return;
      }
      const added = addCircuit(plan);
      change(added.id, added.plan);
    },
  });
}

/** For a device of Home Assistant, also in its own settings. */
export const deviceBreaker = (host: InspectorHost, entityId: string): TemplateResult => {
  const { plan } = host.state;
  const now = plan.circuits.find((c) => c.entities.includes(entityId))?.id ?? null;
  return breakerField(host, t("wiring.breaker"), now, (id, next) =>
    host.state.commit(setCircuit(next, entityId, id)),
  );
};

export function renderWiringPanel(host: WiringHost): TemplateResult {
  const { state, linking } = host;
  if (linking) return renderLinking(host, linking);
  return html`${panelHead(word("title"))} ${renderKinds(host)}
  ${state.selection.length > 0 ? renderSelected(host) : renderBreakers(host)}`;
}

function renderKinds(host: WiringHost): TemplateResult {
  const { wiringKind: now } = host;
  return html`<div class="wiring-kinds" role="radiogroup" aria-label=${t("wiring.place")}>
      ${WIRING_KINDS.map(
        (kind) =>
          html`<button
            type="button"
            role="radio"
            aria-checked=${kind === now}
            @click=${() => host.chooseWiring(kind === now ? null : kind)}
          >
            ${iconPath(WIRING_ICON[kind])}<span>${word(`kind.${kind}`)}</span>
          </button>`,
      )}
    </div>
    ${
      now && !isData(now)
        ? breakerField(host, t("wiring.next_breaker"), host.nextCircuit, (id, plan) => {
            host.setNextCircuit(id);
            host.state.commit(plan);
          })
        : nothing
    }
    ${
      now && isData(now) && !dataHubOf(host.state.plan)
        ? html`<p class="help">${word("no_hub")}</p>`
        : nothing
    }
    ${
      now
        ? html`<div class="buttons">
            ${button(t("editor.done"), () => host.chooseWiring(null), { look: "main" })}
          </div>`
        : nothing
    }`;
}

// ---------------------------------------------------------------------------------------
// What is selected

function renderSelected(host: WiringHost): TemplateResult {
  const { state, hass } = host;
  const { single, floor, selection } = state;
  if (single?.kind === "wiring") {
    const point = findItem(floor, { kind: "wiring", id: single.id });
    return point ? renderPoint(host, point) : html``;
  }
  if (single?.kind === "device") {
    const device = findItem(floor, { kind: "device", id: single.id });
    if (!device) return html``;
    return html`<h3>${device.label || entityName(hass, device.entity_id)}</h3>
      ${deviceBreaker(host, device.entity_id)} ${renderSwitches(host, device.entity_id)}`;
  }
  const refs = selection.flatMap((ref) => {
    if (ref.kind === "wiring") {
      const point = findItem(floor, { kind: "wiring", id: ref.id });
      return point && !isData(point.kind) ? [point.id] : [];
    }
    return ref.kind === "device"
      ? (findItem(floor, { kind: "device", id: ref.id })?.entity_id ?? [])
      : [];
  });
  const now = new Set(
    wiringItems(state.plan)
      .filter((i) => refs.includes(i.ref))
      .map((i) => i.circuitId),
  );
  return html`<h3>${t("item.many", { count: selection.length })}</h3>
    ${breakerField(host, t("wiring.breaker"), now.size === 1 ? [...now][0]! : null, (id, plan) =>
      state.commit(refs.reduce((next, ref) => setCircuit(next, ref, id), plan)),
    )}
    ${renderItemButtons(host, true)}`;
}

function renderPoint(host: WiringHost, point: WiringPoint): TemplateResult {
  const { state } = host;
  const change = (patch: Partial<WiringPoint>): void => host.setWiring(point.id, patch);
  return html`<h3>${word(`kind.${point.kind}`)}</h3>
    ${
      isData(point.kind)
        ? nothing
        : breakerField(host, t("wiring.breaker"), point.circuit_id, (id, plan) =>
            state.commit(setCircuit(plan, point.id, id)),
          )
    }
    ${point.kind === "switch" ? renderControls(host, point) : renderSwitches(host, point.id)}
    ${textField({
      label: t("device.label"),
      value: point.label ?? "",
      placeholder: word(`kind.${point.kind}`),
      change: (label) => change({ label: label || null }),
    })}
    <div class="row">
      ${numberField({
        label: t("wiring.count"),
        value: point.count,
        unit: "",
        digits: 0,
        min: 1,
        max: 12,
        change: (count) => change({ count: Math.round(count) }),
      })}
      ${numberField({
        label: t("wiring.height"),
        value: point.z,
        min: 0,
        max: 20,
        change: (z) => change({ z }),
      })}
    </div>
    ${renderItemButtons(host, true)}`;
}

/** What a switch turns on. */
function renderControls(host: WiringHost, point: WiringPoint): TemplateResult {
  const { state, hass } = host;
  const items = wiringItems(state.plan).filter((i) => point.controls.includes(i.ref));
  return html`<h4>${word("turns_on")}</h4>
    ${renderItems(host, items, (ref) => state.commit(toggleControl(state.plan, point.id, ref)))}
    ${
      // Somebody can have taken it off the plan.
      point.controls
        .filter((ref) => ref.includes(".") && !items.some((i) => i.ref === ref))
        .map((ref) => html`<p class="help">${entityName(hass, ref)}</p>`)
    }
    <div class="buttons">
      ${button(t("wiring.choose_lamps"), () => host.link({ switch: point.id }), { icon: "select" })}
    </div>`;
}

/** Which switches turn this on. */
function renderSwitches({ state, hass }: InspectorHost, ref: string): unknown {
  const switches = wiringItems(state.plan).filter((i) => i.controls.includes(ref));
  if (switches.length === 0) return nothing;
  return html`<p class="help">
    ${word("switched_by")}: ${switches.map((i) => itemInRoom(hass, state.plan, i)).join(", ")}
  </p>`;
}

// ---------------------------------------------------------------------------------------
// Breakers

function renderBreakers(host: WiringHost): TemplateResult {
  const { state } = host;
  const { plan } = state;
  const content = html`${plan.circuits.length === 0 ? html`<p class="help">${t("wiring.help")}</p>` : nothing}
    <ul class="breakers">
      ${repeat(
        plan.circuits,
        (c) => c.id,
        (c) => renderBreaker(host, c),
      )}
    </ul>
    <div class="buttons">
      ${button(
        t("wiring.add_breaker"),
        () => {
          const added = addCircuit(plan);
          state.commit(added.plan);
          host.setNextCircuit(added.id);
          host.setOpenCircuit(added.id);
        },
        { icon: "plus" },
      )}
    </div>`;
  return html`${section("breakers", word("tab.power"), content, {
    icon: "wiring",
    open: true,
    hint: plan.circuits.map(circuitName).join(", "),
  })}
  ${renderSupply(host)}`;
}

function renderBreaker(host: WiringHost, circuit: Circuit): TemplateResult {
  const { state } = host;
  const isOpen = host.openCircuit === circuit.id;
  const count = membersOf(host, circuit).length + offPlan(host, circuit).length;
  return html`<li>
    <button
      type="button"
      class="breaker"
      aria-expanded=${isOpen}
      @click=${() => host.setOpenCircuit(isOpen ? null : circuit.id)}
    >
      <i style=${`background:${circuitColor(state.plan, circuit.id)}`}></i>
      <span>${circuitName(circuit)}</span>
      <small>${count}</small>
    </button>
    ${isOpen ? renderBreakerFields(host, circuit) : nothing}
  </li>`;
}

const membersOf = ({ state }: InspectorHost, circuit: Circuit): WiringItem[] =>
  wiringItems(state.plan).filter((i) => i.circuitId === circuit.id);

/** Devices that hang on it, but have no place on the plan. */
const offPlan = ({ state }: InspectorHost, circuit: Circuit): string[] => {
  const placed = new Set(state.plan.floors.flatMap((f) => f.devices.map((d) => d.entity_id)));
  return circuit.entities.filter((e) => !placed.has(e));
};

function renderBreakerFields(host: WiringHost, circuit: Circuit): TemplateResult {
  const { state, hass } = host;
  const { plan } = state;
  const { id } = circuit;
  const change = (patch: Partial<Circuit>): void =>
    state.commit(updateCircuit(plan, id, patch), {
      merge: `circuit.${id}.${Object.keys(patch).join()}`,
    });
  const take = (ref: string): void => state.commit(setCircuit(plan, ref, null));
  return html`<div class="breaker-fields">
    <div class="row">
      ${textField({
        label: t("wiring.number"),
        value: circuit.number,
        placeholder: "F1",
        change: (number) => change({ number }),
      })}
      ${numberField({
        label: t("wiring.amps"),
        value: circuit.amps ?? 0,
        unit: "A",
        digits: 1,
        min: 0,
        max: 1000,
        change: (amps) => change({ amps: amps >= 0.1 ? amps : null }),
      })}
    </div>
    ${textField({
      label: t("wiring.name"),
      value: circuit.name,
      placeholder: t("wiring.name_example"),
      change: (name) => change({ name }),
    })}
    ${textField({
      label: t("wiring.rcd"),
      value: circuit.rcd,
      placeholder: "",
      change: (rcd) => change({ rcd }),
    })}
    ${linkField({
      label: t("wiring.entity"),
      value: circuit.entity ? entityName(hass, circuit.entity) : null,
      placeholder: t("wiring.entity_none"),
      clearLabel: t("field.clear", { name: t("wiring.entity") }),
      clear: () => change({ entity: null }),
      choose: () => {
        void host
          .pickEntity({
            title: t("wiring.entity"),
            area: null,
            filter: (e) => ["sensor", "switch", "binary_sensor"].includes(domainOf(e)),
            everything: true,
          })
          .then((entity) => {
            if (entity) state.commit(updateCircuit(state.plan, id, { entity }));
            return entity;
          });
      },
    })}
    ${colorField({
      label: t("wiring.color"),
      value: circuit.color,
      standard: circuitColor(
        { ...plan, circuits: plan.circuits.map((c) => ({ ...c, color: null })) },
        id,
      )!,
      used: plan.circuits.flatMap((c) => c.color ?? []),
      change: (color) => change({ color }),
    })}
    <h4>${t("wiring.feeds")}</h4>
    ${renderItems(host, membersOf(host, circuit), take)}
    ${offPlan(host, circuit).map((e) => renderRow(entityName(hass, e), () => take(e)))}
    <div class="buttons">
      ${button(t("wiring.choose_fed"), () => host.link({ circuit: id }), { icon: "select" })}
      ${button(
        t("wiring.add_device"),
        () => {
          void host
            .pickEntity({
              title: t("wiring.add_device"),
              area: null,
              filter: (e) => !circuit.entities.includes(e),
            })
            .then((e) => {
              if (e) state.commit(setCircuit(state.plan, e, id));
              return e;
            });
        },
        { icon: "plus" },
      )}
      ${button(
        t("wiring.remove", { name: circuitName(circuit) }),
        () => state.commit(removeCircuit(plan, id)),
        { icon: "delete", look: "danger" },
      )}
    </div>
  </div>`;
}

const renderRow = (name: string, take: () => void): TemplateResult => {
  const label = t("field.clear", { name });
  return html`<div class="wired">
    <span>${name}</span>
    <button type="button" class="icon-button" title=${label} aria-label=${label} @click=${take}>
      ${icon("close")}
    </button>
  </div>`;
};

const renderItems = (
  { state, hass }: InspectorHost,
  items: readonly WiringItem[],
  take: (ref: string) => void,
): TemplateResult =>
  items.length === 0
    ? html`<p class="help">${word("nothing")}</p>`
    : html`${items.map((i) => renderRow(itemInRoom(hass, state.plan, i), () => take(i.ref)))}`;

// ---------------------------------------------------------------------------------------
// Tapping what belongs together

function renderLinking(host: WiringHost, target: LinkTarget): TemplateResult {
  const { state, hass } = host;
  const { plan } = state;
  const items = wiringItems(plan);
  let name = "";
  let members: WiringItem[] = [];
  let take: (ref: string) => void;
  if ("circuit" in target) {
    const circuit = plan.circuits.find((c) => c.id === target.circuit);
    name = circuit ? circuitName(circuit) : "";
    members = items.filter((i) => i.circuitId === target.circuit);
    take = (ref) => state.commit(setCircuit(plan, ref, null));
  } else {
    const from = items.find((i) => i.id === target.switch);
    name = from ? itemInRoom(hass, plan, from) : "";
    members = items.filter((i) => from?.controls.includes(i.ref));
    take = (ref) => state.commit(toggleControl(plan, target.switch, ref));
  }
  return html`<h2>${name}</h2>
    <p class="help">${t("circuit" in target ? "wiring.feed_help" : "wiring.control_help")}</p>
    <div class="buttons">${button(t("editor.done"), () => host.link(null), { look: "main" })}</div>
    ${renderItems(host, members, take)}`;
}
