interface Job {
  priority: number;
  run: () => Promise<void>;
  cancel: () => void;
}

export function abortError(): DOMException {
  return new DOMException('The analysis was cancelled.', 'AbortError');
}

export const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError';

/** Runs jobs strictly one after another; higher priority first, then first come first served. */
export class AnalysisQueue {
  private jobs: Job[] = [];
  private running = false;

  enqueue<T>(task: () => Promise<T>, { priority = 0, signal }: { priority?: number; signal?: AbortSignal } = {}): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (signal?.aborted) {
        reject(abortError());
        return;
      }
      const onAbort = () => {
        const index = this.jobs.indexOf(job);
        // A running job is responsible for its own cancellation.
        if (index === -1) return;
        this.jobs.splice(index, 1);
        reject(abortError());
      };
      const job: Job = {
        priority,
        run: async () => {
          signal?.removeEventListener('abort', onAbort);
          await task().then(resolve, reject);
        },
        cancel: () => {
          signal?.removeEventListener('abort', onAbort);
          reject(abortError());
        },
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      const position = this.jobs.findIndex((other) => other.priority < priority);
      this.jobs.splice(position === -1 ? this.jobs.length : position, 0, job);
      void this.drain();
    });
  }

  clear(): void {
    for (const job of this.jobs.splice(0)) job.cancel();
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    for (let job = this.jobs.shift(); job; job = this.jobs.shift()) await job.run();
    this.running = false;
  }
}
