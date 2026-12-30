/** Does in the browser what the Exo Floor Planner integration does in Home Assistant. */
import { keepRights } from "../../frontend/src/core/rights.ts";
import { parsePlan } from "../../frontend/src/core/schema.ts";
import type { Plan } from "../../frontend/src/core/types.ts";
import { BACKUP_PATH } from "../../frontend/src/data/backup.ts";
import type { PlanSummary } from "../../frontend/src/data/plan-client.ts";
import { canEdit, canOpen, planFor, USERS, type FakeUser } from "./fake-rights.ts";
import { checkBackup, makeBackup, restoreBackup, type BackupHome } from "./fake-backup.ts";

interface Version {
  revision: number;
  updated_at: string;
  updated_by: string | null;
  plan: Plan;
}
interface Record_ {
  id: string;
  current: Version;
  history: Version[];
}
type Message = { type: string; [key: string]: unknown };
type Listener = (event: unknown) => void;

const fail = (code: string, message: string): never => {
  throw Object.assign(new Error(message), { code });
};

export class FakeBackend implements BackupHome {
  user: FakeUser = USERS[0]!;
  /** The devices of an area of Home Assistant. */
  inArea: (areaId: string | null) => readonly string[] = () => [];
  readonly images = new Map<string, string>();
  private readonly records = new Map<string, Record_>();
  private readonly listeners = new Set<Listener>();
  private nextId = 1;

  private store: string | null = null;

  /** Keeps the plans in this browser. Returns whether there were some already. */
  remember(store: string): boolean {
    this.store = store;
    try {
      const records = JSON.parse(localStorage.getItem(store) ?? "[]") as Record_[];
      for (const record of records) {
        // Like the server, this brings old plans to the current format.
        for (const version of [record.current, ...record.history]) {
          version.plan = this.check(version.plan);
        }
        this.records.set(record.id, record);
      }
    } catch {
      this.records.clear();
    }
    this.nextId = Date.now();
    return this.records.size > 0;
  }

  forget(): void {
    if (this.store) localStorage.removeItem(this.store);
    for (const { id } of this.records.values())
      localStorage.removeItem(`exo-floor-planner-draft-${id}`);
  }

  private write(): void {
    if (!this.store) return;
    try {
      localStorage.setItem(this.store, JSON.stringify([...this.records.values()]));
    } catch {
      // Not allowed or full: then the demo only lasts until the page is closed.
    }
  }

  add(plan: Plan, user: string | null = null): PlanSummary {
    const id = `plan${this.nextId++}`;
    const current = this.version(1, plan, user);
    this.records.set(id, { id, current, history: [] });
    return this.changed(id);
  }

  private version(revision: number, plan: Plan, updated_by: string | null): Version {
    return { revision, updated_at: new Date().toISOString(), updated_by, plan };
  }

  private summary({ id, current }: Record_): PlanSummary {
    const { revision, updated_at, updated_by, plan } = current;
    const can_edit = canEdit(plan, this.user);
    return { id, name: plan.name, revision, updated_at, updated_by, problem: null, can_edit };
  }

  private changed(id: string): PlanSummary {
    const record = this.records.get(id)!;
    const plan = this.summary(record);
    this.write();
    const event = canOpen(record.current.plan, this.user)
      ? { type: "changed", plan }
      : { type: "removed", plan_id: id };
    for (const listener of this.listeners) listener(event);
    return plan;
  }

  private list(): PlanSummary[] {
    return [...this.records.values()]
      .filter((r) => canOpen(r.current.plan, this.user))
      .map((r) => this.summary(r));
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener({ type: "list", plans: this.list() });
    return () => this.listeners.delete(listener);
  }

  private check(data: unknown): Plan {
    const result = parsePlan(data);
    if (result.ok) return result.plan;
    const text = result.problems.map((p) => `${p.path}: ${p.message}`).join("; ");
    return fail("invalid_plan", text);
  }

  private record(message: Message): Record_ {
    const record = this.records.get(String(message["plan_id"]));
    return record && canOpen(record.current.plan, this.user)
      ? record
      : fail("not_found", "There is no such plan");
  }

  /** Copies in and out, like a real connection. */
  async handle(message: Message): Promise<unknown> {
    if (message.type === "auth/sign_path" && message["path"] === BACKUP_PATH) {
      return { path: URL.createObjectURL(await makeBackup(this)) };
    }
    const answer = this.run(JSON.parse(JSON.stringify(message)) as Message);
    return answer === undefined ? undefined : (JSON.parse(JSON.stringify(answer)) as unknown);
  }

  private run(message: Message): unknown {
    const { is_admin } = this.user;
    const onlyAdmins = /\/(import|delete)$|^config\/auth/.test(message.type);
    const editors =
      /\/(save|restore|versions|export)$/.test(message.type) || message["revision"] !== undefined;
    if (!is_admin) {
      const isNew = message["plan_id"] === undefined;
      const canWrite = !isNew && canEdit(this.record(message).current.plan, this.user);
      if (onlyAdmins || (editors && !canWrite)) fail("unauthorized", "Unauthorized");
    }
    switch (message.type) {
      case "exo_floor_planner/plan/list":
        return this.list();
      case "exo_floor_planner/plan/get": {
        const { id, current, history } = this.record(message);
        const revision = message["revision"] ?? current.revision;
        const found = [current, ...history].find((v) => v.revision === revision);
        if (!found) return fail("not_found", "This version is not stored any more");
        return { id, ...found, ...planFor(found.plan, this.user, this.inArea) };
      }
      case "exo_floor_planner/plan/versions": {
        const { current, history } = this.record(message);
        return [current, ...history].map(({ plan: _plan, ...rest }) => rest);
      }
      case "exo_floor_planner/plan/export":
        return this.record(message).current.plan;
      case "exo_floor_planner/plan/import":
        return this.add(this.check(message["data"]), "Demo");
      case "exo_floor_planner/plan/save": {
        const plan = this.check(message["plan"]);
        if (message["plan_id"] === undefined) return this.add(plan, "Demo");
        const record = this.record(message);
        if (record.current.revision !== message["base_revision"]) {
          fail("revision_conflict", "The plan was changed in the meantime");
        }
        record.history = [record.current, ...record.history].slice(0, 10);
        const kept = is_admin && !message["keep"] ? plan : keepRights(record.current.plan, plan);
        record.current = this.version(record.current.revision + 1, kept, this.user.name);
        return this.changed(record.id);
      }
      case "exo_floor_planner/plan/restore": {
        const record = this.record(message);
        const old =
          record.history.find((v) => v.revision === message["revision"]) ??
          fail("not_found", "This version is not stored any more");
        return this.run({
          type: "exo_floor_planner/plan/save",
          plan_id: record.id,
          base_revision: message["base_revision"],
          plan: old.plan,
          keep: true,
        });
      }
      case "exo_floor_planner/plan/delete": {
        const { id } = this.record(message);
        this.records.delete(id);
        this.write();
        for (const listener of this.listeners) listener({ type: "removed", plan_id: id });
        return null;
      }
      case "config/auth/list":
        return [
          ...USERS.map(({ id, name, is_admin: admin }) => ({
            id,
            name,
            is_owner: admin,
            is_active: true,
            system_generated: false,
            group_ids: [admin ? "system-admin" : "system-users"],
          })),
          // Home Assistant makes such users for itself.
          {
            id: "content",
            name: "Home Assistant Content",
            is_owner: false,
            is_active: true,
            system_generated: true,
            group_ids: ["system-read-only"],
          },
        ];
      case "auth/sign_path": {
        const path = String(message["path"]);
        return { path: this.images.get(path.split("/").pop()!) ?? path };
      }
      default:
        return fail("unknown_command", "Unknown command.");
    }
  }

  current(): { summary: PlanSummary; plan: Plan }[] {
    return [...this.records.values()].map((r) => ({
      summary: this.summary(r),
      plan: r.current.plan,
    }));
  }

  put(id: string, plan: Plan): PlanSummary {
    const record = this.records.get(id);
    if (record) {
      record.history = [record.current, ...record.history].slice(0, 10);
      record.current = this.version(record.current.revision + 1, plan, "Demo");
    } else this.records.set(id, { id, current: this.version(1, plan, "Demo"), history: [] });
    return this.changed(id);
  }

  async backup(action: string, form: FormData): Promise<Response> {
    if (!this.user.is_admin) return new Response("401: Unauthorized", { status: 401 });
    try {
      const file = form.get("file") as File;
      return Response.json(
        action === "check"
          ? await checkBackup(this, file)
          : await restoreBackup(this, file, JSON.parse(String(form.get("plans"))) as string[]),
      );
    } catch (error) {
      return Response.json({ message: (error as Error).message }, { status: 400 });
    }
  }

  async upload(form: FormData): Promise<Response> {
    const file = form.get("file");
    const edits = [...this.records.values()].some((r) => canEdit(r.current.plan, this.user));
    if (!edits && !this.user.is_admin) {
      return new Response("401: Unauthorized", { status: 401 });
    }
    if (!(file instanceof File))
      return Response.json({ message: "The form has no file" }, { status: 400 });
    const image_id = Array.from({ length: 32 }, () => ((Math.random() * 16) | 0).toString(16)).join(
      "",
    );
    const head = await file.slice(0, 4).text();
    if (head === "glTF") {
      const model = new Blob([file], { type: "model/gltf-binary" });
      this.images.set(image_id, URL.createObjectURL(model));
      return Response.json({ image_id });
    }
    const bitmap = await createImageBitmap(file);
    this.images.set(image_id, URL.createObjectURL(file));
    return Response.json({ image_id, width: bitmap.width, height: bitmap.height });
  }
}
