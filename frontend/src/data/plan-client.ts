/**
 * Talks to the Exo Floor Planner integration. All cards on a page share one client, so a plan is
 * loaded once and every card hears about changes from other screens.
 */
import { SCHEMA_VERSION, type Plan } from "../core/types.ts";
import type { HassConnection, UnsubscribeFunc } from "./hass.ts";

export interface PlanSummary {
  readonly id: string;
  readonly name: string;
  readonly revision: number;
  readonly updated_at: string;
  readonly updated_by: string | null;
  /** Why the plan can not be shown, or null. */
  readonly problem: string | null;
  /** Not only administrators can be allowed to. */
  readonly can_edit: boolean;
}

export type PlanVersion = Omit<PlanSummary, "id" | "name" | "problem" | "can_edit">;

/** What the server has left out of a plan for the person at this screen. */
export interface Access {
  readonly can_edit: boolean;
  readonly hidden_entities: readonly string[];
  /** Rooms and areas that are only an empty shape. */
  readonly hidden_places: readonly string[];
  readonly hidden_buttons: readonly string[];
}

export interface LoadedPlan {
  readonly id: string;
  readonly revision: number;
  readonly plan: Plan;
  readonly access: Access;
}

type PlanEvent =
  | { type: "list"; plans: PlanSummary[] }
  | { type: "changed"; plan: PlanSummary }
  | { type: "removed"; plan_id: string };

/** `code` is one of ours (`revision_conflict`, `invalid_plan`, ...) or from Home Assistant. */
export interface ApiError {
  readonly code: string;
  readonly message: string;
}

export function toApiError(error: unknown): ApiError {
  if (typeof error === "object" && error !== null) {
    const { code, message } = error as Partial<ApiError>;
    return { code: String(code ?? "unknown"), message: String(message ?? "") };
  }
  return { code: "unknown", message: String(error) };
}

export type PlansState =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly error: ApiError }
  | { readonly status: "ready"; readonly plans: readonly PlanSummary[] };

const RETRY_SECONDS = [2, 5, 10, 30];

export class PlanClient {
  state: PlansState = { status: "loading" };

  private readonly connection: HassConnection;
  private readonly listeners = new Set<() => void>();
  private readonly cache = new Map<string, { revision: number; plan: Promise<LoadedPlan> }>();
  private stop: Promise<UnsubscribeFunc | null> | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;

  constructor(connection: HassConnection) {
    this.connection = connection;
  }

  /** Calls `listener` on every change of `state`. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (this.listeners.size === 1) this.start();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.end();
    };
  }

  private start(): void {
    this.stop = this.connection
      .subscribeMessage<PlanEvent>((event) => this.receive(event), {
        type: "exo_floor_planner/subscribe",
      })
      .catch((error: unknown) => {
        // The integration is not installed, or Home Assistant is still starting.
        this.set({ status: "error", error: toApiError(error) });
        const seconds = RETRY_SECONDS[Math.min(this.attempts++, RETRY_SECONDS.length - 1)]!;
        if (this.listeners.size > 0) {
          this.retry = setTimeout(() => this.start(), seconds * 1000);
        }
        return null;
      });
  }

  private end(): void {
    clearTimeout(this.retry);
    const { stop } = this;
    this.stop = null;
    void stop?.then((unsubscribe) => unsubscribe?.()).catch(() => undefined);
    // Without a subscription the list gets old. Ask again next time.
    this.state = { status: "loading" };
  }

  private receive(event: PlanEvent): void {
    this.attempts = 0;
    if (event.type === "list") {
      this.set({ status: "ready", plans: event.plans });
      return;
    }
    const plans = this.state.status === "ready" ? this.state.plans : [];
    if (event.type === "removed") {
      this.cache.delete(event.plan_id);
      this.set({ status: "ready", plans: plans.filter((p) => p.id !== event.plan_id) });
    } else {
      const known = plans.some((p) => p.id === event.plan.id);
      this.set({
        status: "ready",
        plans: known
          ? plans.map((p) => (p.id === event.plan.id ? event.plan : p))
          : [...plans, event.plan],
      });
    }
  }

  private set(state: PlansState): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }

  /** Loads a plan. The same revision is only loaded once. */
  load(id: string, revision: number): Promise<LoadedPlan> {
    const cached = this.cache.get(id);
    if (cached?.revision === revision) return cached.plan;
    const plan = this.connection
      .sendMessagePromise<LoadedPlan>({ type: "exo_floor_planner/plan/get", plan_id: id })
      .then((result) => {
        if (result.plan.schema !== SCHEMA_VERSION) {
          throw { code: "old_page", message: "" } satisfies ApiError;
        }
        return result;
      });
    this.cache.set(id, { revision, plan });
    plan.catch(() => {
      if (this.cache.get(id)?.plan === plan) this.cache.delete(id);
    });
    return plan;
  }

  loadVersion(id: string, revision: number): Promise<Omit<LoadedPlan, "access">> {
    return this.connection.sendMessagePromise({
      type: "exo_floor_planner/plan/get",
      plan_id: id,
      revision,
    });
  }

  versions(id: string): Promise<PlanVersion[]> {
    return this.connection.sendMessagePromise({
      type: "exo_floor_planner/plan/versions",
      plan_id: id,
    });
  }

  /** Makes a new plan. */
  create(plan: Plan): Promise<PlanSummary> {
    return this.connection.sendMessagePromise({ type: "exo_floor_planner/plan/save", plan });
  }

  /** Saves a change, if nobody else did since `baseRevision`. */
  save(id: string, baseRevision: number, plan: Plan): Promise<PlanSummary> {
    return this.connection.sendMessagePromise({
      type: "exo_floor_planner/plan/save",
      plan_id: id,
      base_revision: baseRevision,
      plan,
    });
  }

  import(data: unknown): Promise<PlanSummary> {
    return this.connection.sendMessagePromise({ type: "exo_floor_planner/plan/import", data });
  }

  export(id: string): Promise<Plan> {
    return this.connection.sendMessagePromise({
      type: "exo_floor_planner/plan/export",
      plan_id: id,
    });
  }

  remove(id: string): Promise<void> {
    return this.connection.sendMessagePromise({
      type: "exo_floor_planner/plan/delete",
      plan_id: id,
    });
  }
}

const clients = new WeakMap<HassConnection, PlanClient>();

export function planClient(connection: HassConnection): PlanClient {
  let client = clients.get(connection);
  if (!client) {
    client = new PlanClient(connection);
    clients.set(connection, client);
  }
  return client;
}
