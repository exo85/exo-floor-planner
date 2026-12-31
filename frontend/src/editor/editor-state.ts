/** What is being edited, with undo. Knows nothing about the screen. */
import { followBalconies } from "../core/balcony.ts";
import {
  findFloor,
  findItem,
  sameRef,
  updateFloor,
  type Clipboard,
  type ItemRef,
} from "../core/ops.ts";
import { layRoofWindows } from "../core/roof-windows.ts";
import type { Floor, Plan } from "../core/types.ts";

interface Snapshot {
  readonly plan: Plan;
  readonly floorId: string;
  readonly selection: readonly ItemRef[];
}

const MAX_UNDO = 200;
/** Typing in one field is one undo step, as long as there is no long pause. */
const MERGE_MS = 1500;

export class EditorState {
  floorId: string;
  selection: readonly ItemRef[] = [];
  clipboard: Clipboard | null = null;
  /** Metres between grid lines, and whether drawing snaps at all. */
  grid = 0.05;
  snapping = true;
  showBelow = true;
  showPicture = true;

  private current: Plan;
  private savedPlan: Plan;
  private draft: Floor | null = null;
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];
  private lastMerge = { key: "", time: 0 };
  private readonly listeners = new Set<() => void>();

  constructor(
    plan: Plan,
    options: { saved?: Plan | undefined; floorId?: string | undefined } = {},
  ) {
    this.current = plan;
    this.savedPlan = options.saved ?? plan;
    const wanted = plan.floors.find((f) => f.id === options.floorId);
    this.floorId = (wanted ?? plan.floors[0]!).id;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  get plan(): Plan {
    return this.current;
  }

  /** The floor as it is shown: with the change that is being dragged right now. */
  get floor(): Floor {
    return this.draft ?? this.committedFloor;
  }

  get committedFloor(): Floor {
    return findFloor(this.current, this.floorId) ?? this.current.floors[0]!;
  }

  get floorBelow(): Floor | null {
    const i = this.current.floors.findIndex((f) => f.id === this.floorId);
    return i > 0 ? this.current.floors[i - 1]! : null;
  }

  get dirty(): boolean {
    return this.current !== this.savedPlan;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** The one selected thing, or null when nothing or more is selected. */
  get single(): ItemRef | null {
    return this.selection.length === 1 ? this.selection[0]! : null;
  }

  isSelected(ref: ItemRef): boolean {
    return this.selection.some((r) => sameRef(r, ref));
  }

  // -------------------------------------------------------------------------------------
  // Changes

  /** Shows a change while something is dragged. Nothing is saved until `commitFloor`. */
  preview(floor: Floor | null): void {
    const plan = floor && this.follow(updateFloor(this.current, this.floorId, () => floor));
    this.draft = (plan && findFloor(plan, this.floorId)) || null;
    this.notify();
  }

  /** Some things hang on others: windows on their roof, and railings on their balcony. */
  private follow(plan: Plan): Plan {
    return layRoofWindows(followBalconies(this.current, plan));
  }

  commitFloor(floor: Floor, options: { select?: readonly ItemRef[]; merge?: string } = {}): void {
    this.draft = null;
    this.commit(
      updateFloor(this.current, this.floorId, () => floor),
      options,
    );
  }

  /**
   * Makes a change that can be undone. Changes with the same `merge` key shortly after
   * each other are one step.
   */
  commit(
    changed: Plan,
    options: { select?: readonly ItemRef[]; merge?: string; floorId?: string } = {},
  ): void {
    this.draft = null;
    const plan = changed === this.current ? changed : this.follow(changed);
    const { merge, select, floorId } = options;
    if (plan !== this.current) {
      const now = Date.now();
      const same =
        merge !== undefined &&
        merge === this.lastMerge.key &&
        now - this.lastMerge.time < MERGE_MS &&
        this.past.length > 0;
      if (!same) this.past = [...this.past.slice(1 - MAX_UNDO), this.snapshot()];
      this.lastMerge = { key: merge ?? "", time: now };
      this.future = [];
      this.current = plan;
    }
    if (floorId) this.floorId = floorId;
    this.selection = this.existing(select ?? this.selection);
    this.notify();
  }

  private snapshot(): Snapshot {
    return { plan: this.current, floorId: this.floorId, selection: this.selection };
  }

  private restore({ plan, floorId, selection }: Snapshot): void {
    this.draft = null;
    this.lastMerge = { key: "", time: 0 };
    this.current = plan;
    this.floorId = findFloor(plan, floorId)?.id ?? plan.floors[0]!.id;
    this.selection = this.existing(selection);
    this.notify();
  }

  undo(): void {
    const last = this.past[this.past.length - 1];
    if (!last) return;
    this.past = this.past.slice(0, -1);
    this.future = [...this.future, this.snapshot()];
    this.restore(last);
  }

  redo(): void {
    const next = this.future[this.future.length - 1];
    if (!next) return;
    this.future = this.future.slice(0, -1);
    this.past = [...this.past, this.snapshot()];
    this.restore(next);
  }

  /** The given plan is on the server now. It can be older than what is shown. */
  markSaved(plan: Plan): void {
    this.savedPlan = plan;
    this.notify();
  }

  // -------------------------------------------------------------------------------------
  // Selection and options

  /** Only things that are still there. */
  private existing(refs: readonly ItemRef[]): readonly ItemRef[] {
    const floor = this.committedFloor;
    const left = refs.filter((r) => findItem(floor, r));
    return left.length === refs.length ? refs : left;
  }

  select(refs: readonly ItemRef[]): void {
    this.selection = this.existing(refs);
    this.lastMerge = { key: "", time: 0 };
    this.notify();
  }

  toggle(ref: ItemRef): void {
    this.select(
      this.isSelected(ref)
        ? this.selection.filter((r) => !sameRef(r, ref))
        : [...this.selection, ref],
    );
  }

  showFloor(id: string): void {
    if (id === this.floorId || !findFloor(this.current, id)) return;
    this.draft = null;
    this.floorId = id;
    this.selection = [];
    this.notify();
  }

  set(
    options: Partial<Pick<EditorState, "grid" | "snapping" | "showBelow" | "showPicture">>,
  ): void {
    Object.assign(this, options);
    this.notify();
  }
}
