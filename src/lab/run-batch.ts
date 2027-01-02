import type { Batch, LabSettings, Mode } from "./settings.ts";
import type { Sample } from "./stats.ts";
import type { Job, JobResult } from "./worker.ts";

/** Samples in one job: about a third of a second of work, or one full game. */
const JOB_SIZE: Record<Mode, number> = { races: 20, seasons: 1, games: 1 };

const createWorker = () =>
  new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

/**
 * Runs a batch on all processor cores but one, so the page stays quick. The
 * result does not depend on how the work was split.
 */
export function runBatch(
  settings: LabSettings,
  batch: Batch,
  onProgress: (done: number) => void,
  signal: AbortSignal,
): Promise<Sample[]> {
  return new Promise((resolve, reject) => {
    const size = JOB_SIZE[batch.mode];
    const jobs = Math.ceil(batch.count / size);
    const cores = (navigator.hardwareConcurrency || 4) - 1;
    const workers = Array.from(
      { length: Math.max(1, Math.min(cores, jobs, 16)) },
      createWorker,
    );
    const parts: Sample[][] = [];
    let next = 0;
    let done = 0;

    const stop = () => {
      workers.forEach((worker) => worker.terminate());
      signal.removeEventListener("abort", cancel);
    };
    const cancel = () => {
      stop();
      reject(signal.reason);
    };
    const give = (worker: Worker) => {
      if (next >= jobs) return;
      const from = next++ * size;
      const to = Math.min(batch.count, from + size);
      worker.postMessage({ settings, batch, from, to } satisfies Job);
    };

    if (signal.aborted) return cancel();
    signal.addEventListener("abort", cancel);
    for (const worker of workers) {
      worker.onmessage = ({ data }: MessageEvent<JobResult>) => {
        parts[data.from / size] = data.samples;
        done += data.samples.length;
        onProgress(done);
        if (done < batch.count) return give(worker);
        stop();
        resolve(parts.flat());
      };
      worker.onerror = (event) => {
        stop();
        reject(new Error(event.message || "The simulation could not start."));
      };
      give(worker);
    }
  });
}
