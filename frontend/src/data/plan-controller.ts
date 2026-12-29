/** Keeps a card or page up to date with one plan. */
import type { ReactiveController, ReactiveControllerHost } from "lit";
import { t } from "../i18n/index.ts";
import type { HassConnection } from "./hass.ts";
import {
  planClient,
  toApiError,
  type ApiError,
  type LoadedPlan,
  type PlanClient,
  type PlanSummary,
} from "./plan-client.ts";

export type PlanStatus =
  | { readonly kind: "loading" }
  | { readonly kind: "empty" }
  | { readonly kind: "message"; readonly text: string }
  | { readonly kind: "ready"; readonly loaded: LoadedPlan };

export class PlanController implements ReactiveController {
  status: PlanStatus = { kind: "loading" };
  plans: readonly PlanSummary[] = [];
  client?: PlanClient;

  private readonly host: ReactiveControllerHost;
  private planId: string | undefined;
  private unsubscribe: (() => void) | undefined;
  private connected = false;

  constructor(host: ReactiveControllerHost) {
    this.host = host;
    host.addController(this);
  }

  /** Without an id, the first plan is used. */
  configure(connection: HassConnection | undefined, planId: string | undefined): void {
    const client = connection ? planClient(connection) : undefined;
    if (client === this.client && planId === this.planId) return;
    this.planId = planId;
    if (client !== this.client) {
      this.stop();
      this.client = client;
      this.start();
    } else {
      this.refresh();
    }
  }

  hostConnected(): void {
    this.connected = true;
    this.start();
  }

  hostDisconnected(): void {
    this.connected = false;
    this.stop();
  }

  private start(): void {
    if (!this.connected || !this.client || this.unsubscribe) return;
    this.unsubscribe = this.client.subscribe(() => this.refresh());
    this.refresh();
  }

  private stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  private set(status: PlanStatus): void {
    this.status = status;
    this.host.requestUpdate();
  }

  private refresh(): void {
    const state = this.client?.state;
    if (!state || state.status === "loading") return;
    if (state.status === "error") {
      // Keep showing the plan when the connection is lost for a moment.
      if (this.status.kind !== "ready") this.set({ kind: "message", text: describe(state.error) });
      return;
    }
    this.plans = state.plans;
    const summary = this.planId
      ? state.plans.find((p) => p.id === this.planId)
      : (state.plans.find((p) => !p.problem) ?? state.plans[0]);
    if (!summary) {
      this.set(
        this.planId && state.plans.length > 0
          ? { kind: "message", text: t("card.plan_missing") }
          : { kind: "empty" },
      );
      return;
    }
    if (summary.problem) {
      this.set({ kind: "message", text: t("card.plan_problem", { problem: summary.problem }) });
      return;
    }
    const { status } = this;
    const same = status.kind === "ready" && status.loaded.id === summary.id;
    if (same && status.loaded.revision === summary.revision) {
      this.host.requestUpdate();
      return;
    }
    // Another plan or a new version: keep showing the old one until it is here.
    if (status.kind !== "ready") this.set({ kind: "loading" });
    void this.load(summary);
  }

  private async load(summary: PlanSummary): Promise<void> {
    const wanted = this.planId;
    let status: PlanStatus;
    try {
      status = { kind: "ready", loaded: await this.client!.load(summary.id, summary.revision) };
    } catch (error) {
      status = { kind: "message", text: describe(toApiError(error)) };
    }
    // Something else may be wanted by now.
    if (wanted === this.planId && this.unsubscribe) this.set(status);
  }
}

function describe({ code, message }: ApiError): string {
  if (code === "unknown_command" || code === "not_loaded") return t("card.not_set_up");
  if (code === "old_page") return t("card.old_page");
  return t("card.error", { message: message || code });
}
