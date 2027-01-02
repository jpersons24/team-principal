"use client";

import { useEffect, useSyncExternalStore } from "react";
import { surname } from "@/game/race-messages";
import type { RaceReport } from "@/sim/race-types";
import type { RaceRecord, SaveGame } from "@/sim/types";
import { ConditionsBar } from "./conditions";
import { Decision } from "./decision";
import { PitWallCard } from "./pit-wall";
import styles from "./race.module.css";
import { RaceResults } from "./race-results";
import { RaceTimeline } from "./race-timeline";
import { SPEEDS, type RaceStore } from "./race-store";
import { StartLightsPanel } from "./start-lights";
import { TeamMark } from "./team-mark";
import { Tire } from "./tire";
import { TrackMap } from "./track-map";

const FLAGS = {
  green: "Racing",
  "safety-car": "Safety car",
  finished: "Checkered flag",
};

/** The live race. The clock only runs while this screen is open. */
export function RaceScreen({
  store,
  save,
  onFinish,
  onLeave,
}: {
  store: RaceStore;
  save: SaveGame;
  /** Called when the race is over, to make it count. */
  onFinish: (round: number, report: RaceReport, record: RaceRecord) => void;
  onLeave: () => void;
}) {
  const view = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  useEffect(() => {
    window.scrollTo({ top: 0 });
    return store.run();
  }, [store]);

  const over = view.results !== null;
  useEffect(() => {
    if (over) onFinish(store.round, store.report(), store.record());
  }, [over, store, onFinish]);

  const { track } = store.setup;
  if (view.results) {
    return (
      <RaceResults
        setup={store.setup}
        results={view.results}
        save={save}
        round={store.round}
        onLeave={onLeave}
      />
    );
  }

  const [decision] = view.decisions;
  const { doubt } = view;
  const onGrid = typeof view.lights === "number";
  return (
    <div
      className={styles.race}
      data-deciding={decision || doubt ? true : undefined}
    >
      <header className={styles.raceBar}>
        <div>
          <h1>{track.grandPrix}</h1>
          <a href="#campus" className={styles.back}>
            Campus
          </a>
        </div>
        <p className={styles.lap}>
          Lap <strong>{view.lap}</strong> of {view.laps}
        </p>
        <p className={styles.flag} data-flag={view.flag} role="status">
          {onGrid ? "On the grid" : FLAGS[view.flag]}
        </p>
        <div className={styles.speeds} role="group" aria-label="Game speed">
          <button
            type="button"
            aria-pressed={view.paused}
            onClick={() => store.setPaused(!view.paused)}
          >
            {view.paused ? "Resume" : "Pause"}
          </button>
          {SPEEDS.map((speed) => (
            <button
              key={speed}
              type="button"
              aria-pressed={!view.paused && view.speed === speed}
              aria-label={`${speed} times speed`}
              onClick={() => store.setSpeed(speed)}
            >
              {speed}×
            </button>
          ))}
        </div>
      </header>

      <div className={styles.weather}>
        <ConditionsBar conditions={view.conditions} />
        <div className={styles.forecast}>
          <RaceTimeline
            forecast={view.forecast}
            laps={view.laps}
            now={view.lap - 1}
            plans={view.drivers.map((driver) => ({
              id: driver.driverId,
              name: surname(driver.name),
              stints: driver.tireHistory,
            }))}
          />
        </div>
      </div>

      <section className={styles.board} aria-label="Running order">
        <p className={styles.boardHead} aria-hidden>
          <span>Ahead</span>
          <span>Leader</span>
        </p>
        <ol>
          {view.board.map((row) => (
            <li
              key={row.driverId}
              data-own={row.isPlayer || undefined}
              data-status={row.status}
            >
              <span className={styles.position}>{row.position}</span>
              <TeamMark teamId={row.teamId} />
              <span title={row.name}>{row.code}</span>
              <Tire compound={row.tires} />
              <span className={styles.gap}>
                {row.interval && (
                  <span className={styles.hidden}>To the car ahead </span>
                )}
                {row.interval}
              </span>
              <span className={styles.gap}>
                {row.interval && (
                  <span className={styles.hidden}>, to the leader </span>
                )}
                {row.gap}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <main className={styles.trackStage}>
        <TrackMap store={store} caution={view.flag === "safety-car"} />
        <StartLightsPanel lights={view.lights} />
        {doubt && (
          <Decision
            key={doubt.title}
            card={doubt}
            more={0}
            onAnswer={store.answerDoubt}
          />
        )}
        {decision && !doubt && (
          <Decision
            key={decision.id}
            card={decision}
            more={view.decisions.length - 1}
            onAnswer={(option) => store.answer(decision.id, option)}
          />
        )}
      </main>

      <section className={styles.radio} aria-label="Team radio">
        <ol aria-live="polite">
          {view.messages.slice(0, 30).map((message) => (
            <li key={message.id} data-own={message.own || undefined}>
              <span className={styles.muted}>Lap {message.lap}</span>
              <span>{message.text}</span>
            </li>
          ))}
          {view.messages.length === 0 && (
            <li>
              <span className={styles.muted}>Lap 1</span>
              <span>
                {onGrid
                  ? "Radio check: loud and clear."
                  : "Lights out. Go, go, go!"}
              </span>
            </li>
          )}
        </ol>
      </section>

      <div className={styles.pitWall}>
        {view.drivers.map((driver) => (
          <PitWallCard key={driver.driverId} driver={driver} store={store} />
        ))}
      </div>

      {view.bothOut && (
        <div className={styles.curtain} role="status">
          <p>
            <strong>Both cars are out</strong>
            <span>Running the race to the end</span>
          </p>
        </div>
      )}
    </div>
  );
}
