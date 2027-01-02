"use client";

import {
  cleanBatch,
  cleanSettings,
  type Batch,
  type LabSettings,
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
}

/** Older runs make way for new ones. */
export const MOST_RUNS = 30;

const store = createLocalStore<LabRun[]>("team-principal:lab:v1", (value) =>
  Array.isArray(value)
    ? (value as LabRun[])
        .filter((run) => run?.id && run.summary?.metrics && run.summary.teams)
        .map((run) => ({
          ...run,
          settings: cleanSettings(run.settings),
          batch: cleanBatch(run.batch),
        }))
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
}

const draft = createLocalStore<LabDraft>(
  "team-principal:lab-draft:v1",
  (value) => {
    if (typeof value !== "object" || value === null) return null;
    const { settings, batch } = value as LabDraft;
    return { settings: cleanSettings(settings), batch: cleanBatch(batch) };
  },
);

export const useDraft = draft.useValue;
export const writeDraft = draft.write;
