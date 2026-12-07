/**
 * Lightweight concurrency-limited, deduplicating async queue to prevent
 * rate-limit bursts when scrolling quickly through Telegram channels.
 */
export class RequestQueue {
  private active = 0;
  private readonly pending: Array<() => void> = [];
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(
    private readonly maxConcurrency = 6,
    private readonly spacingMs = 15,
  ) {}

  run<T>(dedupeKey: string, task: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(dedupeKey) as Promise<T> | undefined;
    if (existing) return existing;

    const promise = this.enqueue(task).finally(() => {
      this.inFlight.delete(dedupeKey);
    });
    this.inFlight.set(dedupeKey, promise);
    return promise;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const exec = () => {
        this.active++;
        task()
          .then(resolve, reject)
          .finally(() => {
            const release = () => {
              this.active--;
              const next = this.pending.shift();
              if (next) next();
            };
            if (this.spacingMs > 0) {
              setTimeout(release, this.spacingMs);
            } else {
              release();
            }
          });
      };

      if (this.active < this.maxConcurrency) {
        exec();
      } else {
        this.pending.push(exec);
      }
    });
  }
}
