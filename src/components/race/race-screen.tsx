"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ConditionsBar } from "./conditions";
import { Decision } from "./decision";
import { PitWallCard } from "./pit-wall";
import styles from "./race.module.css";
import { RaceResults } from "./race-results";
import { SPEEDS, type RaceStore } from "./race-store";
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
  onAgain,
}: {
  store: RaceStore;
  onAgain: () => void;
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

  const { track } = store.setup;
  if (view.results) {
    return (
      <RaceResults
        setup={store.setup}
        results={view.results}
        onAgain={onAgain}
      />
    );
  }

  const [decision] = view.decisions;
  const { secondStop } = view;
  return (
    <div
      className={styles.race}
      data-deciding={decision || secondStop ? true : undefined}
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
          {FLAGS[view.flag]}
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

      <ConditionsBar conditions={view.conditions} />

      <section className={styles.board} aria-label="Running order">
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
              <span className={styles.gap}>{row.gap}</span>
            </li>
          ))}
        </ol>
      </section>

      <main className={styles.trackStage}>
        <TrackMap store={store} caution={view.flag === "safety-car"} />
        {secondStop && (
          <Decision
            key={secondStop.id}
            card={secondStop}
            more={0}
            onAnswer={store.answerSecondStop}
          />
        )}
        {decision && !secondStop && (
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
              <span>Lights out. Radio check: loud and clear.</span>
            </li>
          )}
        </ol>
      </section>

      <div className={styles.pitWall}>
        {view.drivers.map((driver) => (
          <PitWallCard key={driver.driverId} driver={driver} store={store} />
        ))}
      </div>
    </div>
  );
}
