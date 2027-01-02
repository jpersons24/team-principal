"use client";

import { useEffect, useRef, useState } from "react";
import { CALENDAR_2026 } from "@/data/tracks";
import {
  addRun,
  deleteRun,
  MOST_RUNS,
  renameRun,
  useDraft,
  useRuns,
  writeDraft,
  type LabDraft,
} from "@/db/local-lab";
import {
  cleanBatch,
  describeChanges,
  gameSettings,
  cleanSweep,
  LARGEST_SEED,
  MOST,
  MOST_SEASONS,
  MOST_STEPS,
  sameBatch,
  settingsFor,
  sweepSettings,
  sweepValues,
  usualSweep,
  withUnit,
  type Batch,
  type LabSettings,
  type Mode,
  type Sweep,
} from "@/lab/settings";
import { metricsOf } from "@/lab/stats";
import styles from "./lab.module.css";
import { NumberField } from "./number-field";
import { runQueue, singleQueue, sweepQueue, type Progress } from "./queue";
import { Results, sizeOf, type KeptSamples } from "./results";
import { SettingsPanel } from "./settings-panel";
import { SweepResults } from "./sweep-results";

/** Enough to say something, and done in a minute or so. */
const USUAL_COUNT: Record<Mode, number> = {
  races: 500,
  seasons: 25,
  games: 25,
};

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
  const {
    settings: chosen,
    batch,
    sweep,
  }: LabDraft = draft ?? {
    settings: gameSettings(),
    batch: cleanBatch(null),
    sweep: null,
  };
  const settings = settingsFor(batch.mode, chosen);
  const list = runs ?? [];
  const shown = list.find((r) => r.id === shownId) ?? list[0] ?? null;
  const other =
    list.find((r) => r.id === otherId && r.id !== shown?.id) ?? null;
  const changes = describeChanges(settings);

  const sweepable = sweepSettings(batch.mode);
  const swept = sweepable.find((s) => s.id === sweep?.setting);
  const values = sweep && swept ? sweepValues(sweep, swept.step) : [];
  const together = shown?.sweep
    ? list.filter((r) => r.sweep?.id === shown.sweep!.id)
    : [];

  const setBatch = (part: Partial<Batch>) => {
    const next = cleanBatch({ ...batch, ...part });
    writeDraft({
      settings: chosen,
      batch: next,
      sweep: cleanSweep(sweep, next.mode),
    });
  };
  // All choices are kept, also those for another kind of run.
  const setSettings = (next: LabSettings) =>
    writeDraft({ settings: next, batch, sweep });
  const setSweep = (next: Sweep | null) =>
    writeDraft({ settings: chosen, batch, sweep: next });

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
    const isSweep = sweep !== null && swept !== undefined;
    const queue = isSweep
      ? sweepQueue(swept, values, settings)
      : singleQueue(settings, withGame && !compared);

    try {
      await runQueue(
        queue,
        batch,
        abort.signal,
        setProgress,
        (run, samples) => {
          addRun(run);
          setKept((all) => ({ ...all, [run.id]: metricsOf(samples) }));
          if (isSweep || run.settings === settings) {
            setShownId(run.id);
            setOtherId(isSweep || changes.length === 0 ? null : compared);
          } else {
            compared = run.id;
          }
        },
      );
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
              setBatch({ mode, count: USUAL_COUNT[mode], seasons: 5 });
            }}
          >
            <option value="seasons">Seasons</option>
            <option value="races">Single races</option>
            <option value="games">Full games</option>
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
        {batch.mode === "games" && (
          <label>
            Seasons in each
            <NumberField
              value={batch.seasons}
              min={1}
              max={MOST_SEASONS}
              step={1}
              onChange={(seasons) => setBatch({ seasons })}
            />
          </label>
        )}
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
        {!swept && (
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={withGame}
              onChange={(event) => setWithGame(event.target.checked)}
            />
            Compare with today’s game
          </label>
        )}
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
            Run {swept && `${values.length} × `}
            {batch.count.toLocaleString("en-US")}{" "}
            {batch.count === 1 ? batch.mode.slice(0, -1) : batch.mode}
          </button>
        )}
        <div className={styles.sweep}>
          <label>
            Try several values of
            <select
              value={sweep?.setting ?? ""}
              onChange={(event) =>
                setSweep(usualSweep(batch.mode, event.target.value))
              }
            >
              <option value="">Nothing, run once</option>
              {sweepable.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {sweep && swept && (
            <>
              {(["from", "to"] as const).map((end) => (
                <label key={end}>
                  {end === "from" ? "From" : "To"}
                  <NumberField
                    value={sweep[end]}
                    min={swept.min}
                    max={swept.max}
                    step={swept.step}
                    onChange={(value) => setSweep({ ...sweep, [end]: value })}
                  />
                </label>
              ))}
              <label>
                Values
                <NumberField
                  value={sweep.steps}
                  min={2}
                  max={MOST_STEPS}
                  step={1}
                  onChange={(steps) => setSweep({ ...sweep, steps })}
                />
              </label>
              <p className={styles.note}>
                {values.map((v) => withUnit(v, swept.unit)).join(", ")} (today{" "}
                {withUnit(swept.game, swept.unit)})
              </p>
            </>
          )}
        </div>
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
          <SettingsPanel
            mode={batch.mode}
            settings={chosen}
            onChange={setSettings}
          />
        </section>

        <div className={styles.output}>
          {shown && together.length > 1 && (
            <SweepResults
              runs={together}
              shown={shown}
              onShow={(id) => {
                setShownId(id);
                setOtherId(null);
              }}
            />
          )}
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
                The last {MOST_RUNS} are kept in this browser.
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
                      {sizeOf(run.batch)}, {new Date(run.at).toLocaleString()}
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
                            sweep: null,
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
