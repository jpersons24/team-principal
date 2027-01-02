import type { LabRun } from "@/db/local-lab";
import { runBatch } from "@/lab/run-batch";
import {
  describeChanges,
  gameSettings,
  withUnit,
  type Batch,
  type LabSettings,
  type SweepSetting,
} from "@/lab/settings";
import { combine, type Sample } from "@/lab/stats";

const GAME_NAME = "Today’s game";

function nameFor(settings: LabSettings): string {
  const [first, ...rest] = describeChanges(settings);
  if (!first) return GAME_NAME;
  const short = first.replace(/ \(was .*\)$/, "");
  return rest.length > 0 ? `${short}, and ${rest.length} more` : short;
}

export interface QueuedRun {
  name: string;
  settings: LabSettings;
  sweep?: LabRun["sweep"];
}

/** One run, after today's game if that is asked for and differs. */
export function singleQueue(
  settings: LabSettings,
  withGame: boolean,
): QueuedRun[] {
  const own = { name: nameFor(settings), settings };
  return withGame && describeChanges(settings).length > 0
    ? [{ name: GAME_NAME, settings: gameSettings() }, own]
    : [own];
}

export function sweepQueue(
  { label, unit, apply }: SweepSetting,
  values: number[],
  settings: LabSettings,
): QueuedRun[] {
  const id = crypto.randomUUID();
  return values.map((value) => ({
    name: `${label}: ${withUnit(value, unit)}`,
    settings: apply(settings, value),
    sweep: { id, label, unit, value },
  }));
}

export interface Progress {
  name: string;
  done: number;
  total: number;
  secondsLeft: number | null;
}

/** Runs one after the other, and hands each over as soon as it is done. */
export async function runQueue(
  queue: QueuedRun[],
  batch: Batch,
  signal: AbortSignal,
  onProgress: (progress: Progress) => void,
  onRun: (run: LabRun, samples: Sample[]) => void,
): Promise<void> {
  const total = queue.length * batch.count;
  const began = performance.now();
  for (const [i, { name, settings, sweep }] of queue.entries()) {
    const from = performance.now();
    const report = (ready: number) => {
      const done = i * batch.count + ready;
      const passed = (performance.now() - began) / 1000;
      const secondsLeft = done > 0 ? (passed / done) * (total - done) : null;
      onProgress({ name, done, total, secondsLeft });
    };
    report(0);
    const samples = await runBatch(settings, batch, report, signal);
    onRun(
      {
        id: crypto.randomUUID(),
        name,
        at: Date.now(),
        seconds: (performance.now() - from) / 1000,
        settings,
        batch,
        summary: combine(samples),
        ...(sweep && { sweep }),
      },
      samples,
    );
  }
}
