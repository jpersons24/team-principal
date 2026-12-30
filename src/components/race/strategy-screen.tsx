"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { strategyChoices, tireLives } from "@/game/race-day";
import { surname, TIRE_NAMES } from "@/game/race-messages";
import { weatherOutlook } from "@/game/weather-outlook";
import { createRace } from "@/sim/race";
import type { RaceSetup } from "@/sim/race-types";
import { isDry } from "@/sim/tires";
import type { PlanStyle, RacePlan } from "@/sim/types";
import styles from "./race.module.css";
import { RaceTimeline } from "./race-timeline";
import { TeamMark } from "./team-mark";
import { CircuitMap } from "./track-map";
import { Tire, TIRE_LABELS } from "./tire";

const PLANS: { style: PlanStyle; label: string; text: string }[] = [
  { style: "safe", label: "Safe", text: "Tires with plenty in reserve" },
  { style: "balanced", label: "Balanced", text: "The strategist’s best guess" },
  {
    style: "aggressive",
    label: "Aggressive",
    text: "More stops, fresher tires",
  },
];

function Stints({ plan, laps }: { plan: RacePlan; laps: number }) {
  return (
    <span className={styles.stints}>
      {plan.stints.map(({ compound, endLap }, i) => {
        const from = plan.stints[i - 1]?.endLap ?? 0;
        return (
          <span
            key={endLap}
            data-tire={compound}
            style={{ flexGrow: (endLap - from) / laps }}
          >
            {compound === "intermediate" ? "Inter" : TIRE_LABELS[compound]}
            <span className={styles.stintLaps}>{endLap - from} laps</span>
          </span>
        );
      })}
    </span>
  );
}

/** Qualifying is over: pick a plan for each driver and start the race. */
export function StrategyScreen({
  setup,
  onStart,
}: {
  setup: RaceSetup;
  onStart: (chosen: Record<string, PlanStyle>) => void;
}) {
  const { track, entries } = setup;
  const heading = useRef<HTMLHeadingElement>(null);
  const [chosen, setChosen] = useState<Record<string, PlanStyle>>({});
  const choices = useMemo(() => strategyChoices(setup), [setup]);
  const grid = useMemo(() => createRace(setup), [setup]);
  const outlook = useMemo(() => weatherOutlook(setup), [setup]);
  const own = grid.order.filter((car) => car.isPlayer);
  const teamOf = new Map(entries.map((e) => [e.driver.id, e.teamId]));
  const startTires = grid.cars[0].compound;
  const wetStart = !isDry(startTires);
  const wetUntil = outlook.phases.findLast((p) => p.tires !== "slicks")?.endLap;

  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main className={styles.before}>
      <header className={styles.beforeHead}>
        <a href="#campus" className={styles.back}>
          Back to campus
        </a>
        <h1 ref={heading} tabIndex={-1}>
          {track.grandPrix}
        </h1>
        <p>
          {track.circuit}, {track.laps} laps of {track.lengthKm.toFixed(3)} km.{" "}
          {wetStart
            ? `The track is wet, so everyone starts on ${TIRE_NAMES[startTires]}. ${
                wetUntil === track.laps
                  ? "Your strategist expects it to stay wet to the end."
                  : `Your strategist expects it to be dry around lap ${wetUntil}.`
              }`
            : `Dry start, with a ${outlook.chanceOfRain}% chance of rain during the race.`}
        </p>
      </header>

      <div className={styles.beforeMap}>
        <CircuitMap trackId={track.id} label={`Map of ${track.circuit}`} />
      </div>

      <section className={styles.plans}>
        <h2>Pick a plan for each driver</h2>
        <RaceTimeline
          outlook={outlook}
          laps={track.laps}
          plans={own.map(({ entry }) => ({
            id: entry.driver.id,
            name: surname(entry.driver.name),
            plan: choices[entry.driver.id][
              chosen[entry.driver.id] ?? "balanced"
            ],
          }))}
        />
        {own.map(({ entry, grid: slot }) => {
          const { id, name } = entry.driver;
          return (
            <fieldset key={id} className={styles.planSet}>
              <legend>
                {name} <span className={styles.muted}>starts {slot}</span>
              </legend>
              {PLANS.map(({ style, label, text }) => {
                const plan = choices[id][style];
                const stops = plan.stints.length - 1;
                return (
                  <label key={style} className={styles.plan}>
                    <input
                      type="radio"
                      name={`plan-${id}`}
                      checked={(chosen[id] ?? "balanced") === style}
                      onChange={() => setChosen({ ...chosen, [id]: style })}
                    />
                    <span className={styles.planHead}>
                      <strong>{label}</strong>
                      <span>
                        {stops} {stops === 1 ? "stop" : "stops"}
                      </span>
                    </span>
                    <span className={styles.muted}>{text}</span>
                    <Stints plan={plan} laps={track.laps} />
                  </label>
                );
              })}
            </fieldset>
          );
        })}
        <div className={styles.tireGuide}>
          <h3>How long tires last here</h3>
          <dl>
            {tireLives(setup).map(({ compound, pushing, saving }) => (
              <div key={compound}>
                <dt>
                  <Tire compound={compound} />
                  <span aria-hidden>{TIRE_LABELS[compound]}</span>
                </dt>
                <dd>
                  {pushing}–{saving} laps
                </dd>
              </div>
            ))}
          </dl>
          <p className={styles.muted}>
            From pushing all the way to saving them, on the track they are made
            for. Worn tires get slower well before the end.
          </p>
        </div>
        <button
          type="button"
          className={styles.primary}
          onClick={() => onStart(chosen)}
        >
          Start the race
        </button>
      </section>

      <section className={styles.grid}>
        <h2>Starting grid</h2>
        <ol>
          {grid.order.map((car) => {
            const { id, name } = car.entry.driver;
            return (
              <li key={id} data-own={car.isPlayer || undefined}>
                <span className={styles.position}>{car.grid}</span>
                <TeamMark teamId={teamOf.get(id)!} />
                <span>{name}</span>
                <Tire compound={car.compound} />
              </li>
            );
          })}
        </ol>
      </section>
    </main>
  );
}
