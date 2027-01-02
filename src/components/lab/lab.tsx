"use client";

import { useEffect, useRef, useState } from "react";
import { CALENDAR_2026 } from "@/data/tracks";
import {
  addRun,
  deleteRun,
  renameRun,
  useDraft,
  useRuns,
  writeDraft,
  type LabDraft,
  type LabRun,
} from "@/db/local-lab";
import { runBatch } from "@/lab/run-batch";
import {
  cleanBatch,
  describeChanges,
  gameSettings,
  LARGEST_SEED,
  MOST,
  sameBatch,
  type Batch,
  type LabSettings,
  type Mode,
} from "@/lab/settings";
import { combine, metricsOf } from "@/lab/stats";
import styles from "./lab.module.css";
import { NumberField } from "./number-field";
import { Results, type KeptSamples } from "./results";
import { SettingsPanel } from "./settings-panel";

const GAME_NAME = "Today’s game";

function nameFor(settings: LabSettings): string {
  const [first, ...rest] = describeChanges(settings);
  if (!first) return GAME_NAME;
  const short = first.replace(/ \(was .*\)$/, "");
  return rest.length > 0 ? `${short}, and ${rest.length} more` : short;
}

interface Progress {
  name: string;
  done: number;
  total: number;
  secondsLeft: number | null;
}

export function Lab() {
  const draft = useDraft();
  const runs = useRuns();
  const [kept, setKept] = useState<KeptSamples>({});
  const [shownId, setShownId] = useState<string | null>(null);
  const [otherId, setOtherId] = useState<string | null>(null);
  const [withGame, setWithGame] = useState(true);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => running.current?.abort(), []);

  if (draft === undefined || runs === undefined) {
    return <main className={styles.lab} aria-busy />;
  }
  const { settings, batch }: LabDraft = draft ?? {
    settings: gameSettings(),
    batch: cleanBatch(null),
  };
  const list = runs ?? [];
  const shown = list.find((r) => r.id === shownId) ?? list[0] ?? null;
  const other =
    list.find((r) => r.id === otherId && r.id !== shown?.id) ?? null;
  const changes = describeChanges(settings);

  const setBatch = (part: Partial<Batch>) =>
    writeDraft({ settings, batch: cleanBatch({ ...batch, ...part }) });
  const setSettings = (next: LabSettings) =>
    writeDraft({ settings: next, batch });

  async function start() {
    if (running.current) return;
    const abort = new AbortController();
    running.current = abort;
    setProblem(null);

    // Only one from this visit: the game's numbers may have changed since.
    let compared =
      list.find(
        (r) =>
          kept[r.id] &&
          sameBatch(r.batch, batch) &&
          describeChanges(r.settings).length === 0,
      )?.id ?? null;
    const needsGame = withGame && changes.length > 0 && !compared;
    const queue = [...(needsGame ? [gameSettings()] : []), settings];
    const total = queue.length * batch.count;
    const began = performance.now();

    try {
      for (const [i, next] of queue.entries()) {
        const name = nameFor(next);
        const from = performance.now();
        const report = (done: number) => {
          const all = i * batch.count + done;
          const passed = (performance.now() - began) / 1000;
          const secondsLeft = all > 0 ? (passed / all) * (total - all) : null;
          setProgress({ name, done: all, total, secondsLeft });
        };
        report(0);
        const samples = await runBatch(next, batch, report, abort.signal);
        const run: LabRun = {
          id: crypto.randomUUID(),
          name,
          at: Date.now(),
          seconds: (performance.now() - from) / 1000,
          settings: next,
          batch,
          summary: combine(samples),
        };
        addRun(run);
        setKept((all) => ({ ...all, [run.id]: metricsOf(samples) }));
        if (i < queue.length - 1) {
          compared = run.id;
          continue;
        }
        setShownId(run.id);
        setOtherId(changes.length > 0 ? compared : null);
      }
    } catch (error) {
      if (!abort.signal.aborted) {
        setProblem(error instanceof Error ? error.message : String(error));
      }
    } finally {
      running.current = null;
      setProgress(null);
    }
  }

  return (
    <main className={styles.lab}>
      <header className={styles.head}>
        <h1>Simulation lab</h1>
        <p>
          Change the numbers, run races in bulk and see what happens. Nothing
          here touches the game or your saved team.
        </p>
      </header>

      <form
        className={styles.batch}
        onSubmit={(event) => {
          event.preventDefault();
          void start();
        }}
      >
        <label>
          Run
          <select
            value={batch.mode}
            onChange={(event) => {
              const mode = event.target.value as Mode;
              setBatch({ mode, count: mode === "races" ? 500 : 25 });
            }}
          >
            <option value="seasons">Seasons</option>
            <option value="races">Single races</option>
          </select>
        </label>
        <label>
          How many
          <NumberField
            value={batch.count}
            min={1}
            max={MOST[batch.mode]}
            step={1}
            onChange={(count) => setBatch({ count })}
          />
        </label>
        {batch.mode === "races" && (
          <label>
            Circuit
            <select
              value={batch.trackId ?? ""}
              onChange={(event) =>
                setBatch({ trackId: event.target.value || null })
              }
            >
              <option value="">All, in turn</option>
              {CALENDAR_2026.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.grandPrix.replace(" Grand Prix", "")}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Seed
          <NumberField
            value={batch.seed}
            min={0}
            max={LARGEST_SEED}
            step={1}
            onChange={(seed) => setBatch({ seed })}
          />
        </label>
        <button
          type="button"
          className={styles.secondary}
          onClick={() =>
            setBatch({ seed: crypto.getRandomValues(new Uint32Array(1))[0] })
          }
        >
          New seed
        </button>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={withGame}
            onChange={(event) => setWithGame(event.target.checked)}
          />
          Compare with today’s game
        </label>
        {/* The keys stop a click on Cancel from submitting the form. */}
        {progress ? (
          <button
            key="cancel"
            type="button"
            className={styles.secondary}
            onClick={() => running.current?.abort()}
          >
            Cancel
          </button>
        ) : (
          <button key="run" type="submit" className={styles.primary}>
            Run {batch.count.toLocaleString("en-US")}{" "}
            {batch.count === 1 ? batch.mode.slice(0, -1) : batch.mode}
          </button>
        )}
      </form>

      {progress && (
        <div className={styles.progress}>
          <progress
            aria-label="Simulated so far"
            value={progress.done}
            max={progress.total}
          />
          <p className={styles.note}>
            {progress.name}: {progress.done.toLocaleString("en-US")} of{" "}
            {progress.total.toLocaleString("en-US")} {batch.mode}
            {progress.secondsLeft !== null &&
              `, about ${Math.ceil(progress.secondsLeft)} s left`}
          </p>
        </div>
      )}
      <p role="alert" className={styles.warning} hidden={!problem}>
        {problem && `The run stopped: ${problem}`}
      </p>

      <div className={styles.body}>
        <section className={styles.settings} aria-labelledby="settings-title">
          <header>
            <h2 id="settings-title">Settings</h2>
            {changes.length > 0 && (
              <button
                type="button"
                className={styles.link}
                onClick={() => setSettings(gameSettings())}
              >
                Reset all to today’s game
              </button>
            )}
          </header>
          <SettingsPanel settings={settings} onChange={setSettings} />
        </section>

        <div className={styles.output}>
          {shown ? (
            <Results
              run={shown}
              {...{ other, kept }}
              runs={list}
              onCompare={setOtherId}
            />
          ) : (
            <p className={styles.empty}>
              No runs yet. Change a setting, or run today’s game as it is to see
              where it stands.
            </p>
          )}

          {list.length > 0 && (
            <section aria-labelledby="runs-title" className={styles.runs}>
              <h2 id="runs-title">Earlier runs</h2>
              <p className={styles.note}>
                The last 30 are kept in this browser.
              </p>
              <ul>
                {list.map((run) => (
                  <li key={run.id} data-shown={run === shown || undefined}>
                    <input
                      aria-label="Name of this run"
                      value={run.name}
                      maxLength={80}
                      onChange={(event) =>
                        renameRun(run.id, event.target.value)
                      }
                    />
                    <span className={styles.note}>
                      {run.batch.count.toLocaleString("en-US")}{" "}
                      {run.batch.count === 1
                        ? run.batch.mode.slice(0, -1)
                        : run.batch.mode}
                      , {new Date(run.at).toLocaleString()}
                    </span>
                    <span className={styles.runActions}>
                      <button
                        type="button"
                        className={styles.link}
                        disabled={run === shown}
                        onClick={() => setShownId(run.id)}
                      >
                        Show
                      </button>
                      <button
                        type="button"
                        className={styles.link}
                        onClick={() =>
                          writeDraft({
                            settings: run.settings,
                            batch: run.batch,
                          })
                        }
                      >
                        Use its settings
                      </button>
                      <button
                        type="button"
                        className={styles.link}
                        onClick={() => deleteRun(run.id)}
                      >
                        Delete
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
