import type { Batch, LabSettings } from "./settings.ts";
import { simulateSamples } from "./simulate.ts";
import type { Sample } from "./stats.ts";

export interface Job {
  settings: LabSettings;
  batch: Batch;
  from: number;
  to: number;
}

export interface JobResult {
  from: number;
  samples: Sample[];
}

self.onmessage = ({ data }: MessageEvent<Job>) => {
  const { settings, batch, from, to } = data;
  const samples = simulateSamples(settings, batch, from, to);
  self.postMessage({ from, samples } satisfies JobResult);
};
