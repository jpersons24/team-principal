"use client";

import {
  cleanBatch,
  cleanSettings,
  cleanSweep,
  type Batch,
  type LabSettings,
  type Sweep,
} from "../lab/settings.ts";
import type { Summary } from "../lab/stats.ts";
import { createLocalStore } from "./local-store.ts";

/** A finished run in the lab. */
export interface LabRun {
  id: string;
  name: string;
  /** When it was finished, in milliseconds. */
  at: number;
  seconds: number;
  settings: LabSettings;
  batch: Batch;
  summary: Summary;
  /** For a run that tried one of several values of a setting. */
  sweep?: {
    /** Shared by the runs that belong together. */
    id: string;
    label: string;
    unit?: string;
    value: number;
  };
}

/** Older runs make way for new ones. */
export const MOST_RUNS = 60;

const store = createLocalStore<LabRun[]>("team-principal:lab:v1", (value) =>
  Array.isArray(value)
    ? (value as LabRun[])
        .filter((run) => run?.id && run.summary?.metrics && run.summary.teams)
        .map((run) => {
          const batch = cleanBatch(run.batch);
          const { summary } = run;
          // Runs from before full games did not count their seasons.
          const seasons =
            summary.seasons ?? (batch.mode === "seasons" ? summary.samples : 0);
          return {
            ...run,
            settings: cleanSettings(run.settings),
            batch,
            summary: { ...summary, seasons },
          };
        })
    : null,
);

export const useRuns = store.useValue;

export const addRun = (run: LabRun) =>
  store.write([run, ...(store.read() ?? [])].slice(0, MOST_RUNS));

export const renameRun = (id: string, name: string) =>
  store.write(
    (store.read() ?? []).map((run) => (run.id === id ? { ...run, name } : run)),
  );

export const deleteRun = (id: string) =>
  store.write((store.read() ?? []).filter((run) => run.id !== id));

/** What is set up for the next run. */
export interface LabDraft {
  settings: LabSettings;
  batch: Batch;
  sweep: Sweep | null;
}

const draft = createLocalStore<LabDraft>(
  "team-principal:lab-draft:v1",
  (value) => {
    if (typeof value !== "object" || value === null) return null;
    const from = value as LabDraft;
    const batch = cleanBatch(from.batch);
    return {
      settings: cleanSettings(from.settings),
      batch,
      sweep: cleanSweep(from.sweep, batch.mode),
    };
  },
);

export const useDraft = draft.useValue;
export const writeDraft = draft.write;
