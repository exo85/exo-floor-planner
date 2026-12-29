/** Talks to the worker that reads a drawing. */
import { ImportError } from "./files.ts";
import type { Answer, RequestKind, Requests } from "./worker.ts";

/** Nobody waits longer than this. Real files take a second. */
const MAX_SECONDS = 60;

interface Waiting {
  readonly resolve: (result: never) => void;
  readonly reject: (error: Error) => void;
  readonly progress: ((done: number) => void) | undefined;
  readonly timer: ReturnType<typeof setTimeout>;
}

export class DrawingReader {
  private readonly worker: Worker;
  private readonly waiting = new Map<number, Waiting>();
  private last = 0;

  constructor() {
    this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    this.worker.addEventListener("message", ({ data }: MessageEvent<Answer>) =>
      this.onAnswer(data),
    );
    this.worker.addEventListener("error", (event) => {
      console.error("Exo Floor Planner: the import stopped.", event.message);
      this.stop(new ImportError("error_damaged"));
    });
  }

  private onAnswer(answer: Answer): void {
    const waiting = this.waiting.get(answer.id);
    if (!waiting) return;
    if ("progress" in answer) {
      waiting.progress?.(answer.progress);
      return;
    }
    clearTimeout(waiting.timer);
    this.waiting.delete(answer.id);
    if ("error" in answer) waiting.reject(new ImportError(answer.error));
    else waiting.resolve(answer.result as never);
  }

  ask<K extends RequestKind>(
    kind: K,
    input: Requests[K]["in"],
    progress?: (done: number) => void,
  ): Promise<Requests[K]["out"]> {
    return new Promise((resolve, reject) => {
      const id = ++this.last;
      const timer = setTimeout(
        () => this.stop(new ImportError("error_timeout")),
        MAX_SECONDS * 1000,
      );
      this.waiting.set(id, { resolve, reject, progress, timer });
      this.worker.postMessage({ id, kind, input });
    });
  }

  /** Stops at once, also in the middle of the work. */
  private stop(error: Error): void {
    this.worker.terminate();
    for (const { reject, timer } of this.waiting.values()) {
      clearTimeout(timer);
      reject(error);
    }
    this.waiting.clear();
  }

  close(): void {
    this.stop(new ImportError("error_cancelled"));
  }
}
