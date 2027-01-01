"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { paceGuide, rivalStops } from "@/game/fastest";
import { reviewPlan } from "@/game/plan-editor";
import { strategyChoices, tireLives, type PlanChoice } from "@/game/race-day";
import { surname, TIRE_NAMES } from "@/game/race-messages";
import { weatherOutlook } from "@/game/weather-outlook";
import { createRace } from "@/sim/race";
import type { RaceSetup } from "@/sim/race-types";
import { isDry } from "@/sim/tires";
import type { PlanStyle, RacePlan, Stint } from "@/sim/types";
import { PlanEditor } from "./plan-editor";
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

function Stints({
  plan,
  laps,
}: {
  plan: Pick<RacePlan, "stints">;
  laps: number;
}) {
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
  onStart: (chosen: Record<string, PlanChoice>) => void;
}) {
  const { track, entries } = setup;
  const heading = useRef<HTMLHeadingElement>(null);
  const [chosen, setChosen] = useState<Record<string, PlanStyle>>({});
  const [edits, setEdits] = useState<Record<string, Stint[]>>({});
  const choices = useMemo(() => strategyChoices(setup), [setup]);
  const grid = useMemo(() => createRace(setup), [setup]);
  const outlook = useMemo(() => weatherOutlook(setup), [setup]);
  const own = grid.order.filter((car) => car.isPlayer);
  const guides = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(choices).map(([id, plans]) => [
          id,
          paceGuide(setup, id, outlook, plans),
        ]),
      ),
    [setup, outlook, choices],
  );
  const rivals = useMemo(() => rivalStops(setup), [setup]);
  const guideFor = own[0].entry.driver;
  const teamOf = new Map(entries.map((e) => [e.driver.id, e.teamId]));
  const startTires = grid.cars[0].compound;
  const wetStart = !isDry(startTires);
  const wetUntil = outlook.phases.findLast((p) => p.tires !== "slicks")?.endLap;

  const styleFor = (id: string) => chosen[id] ?? "balanced";
  const planFor = (id: string): RacePlan => {
    const style = styleFor(id);
    const stints = edits[id];
    return stints ? { style, stints, custom: true } : choices[id][style];
  };
  const edit = (id: string, stints: Stint[]) =>
    setEdits({ ...edits, [id]: stints });
  const discard = (id: string) =>
    setEdits(
      Object.fromEntries(Object.entries(edits).filter(([key]) => key !== id)),
    );
  const reviews = Object.fromEntries(
    Object.entries(edits).map(([id, stints]) => [
      id,
      reviewPlan(setup, id, stints, outlook, choices[id][styleFor(id)]),
    ]),
  );
  const broken = own.find(({ entry }) => reviews[entry.driver.id]?.problem);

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
                  : `Your strategist thinks it could suit slicks around lap ${wetUntil}, give or take a few laps.`
              }`
            : `Dry start, with a ${outlook.chanceOfRain}% chance of rain during the race.`}
        </p>
      </header>

      <div className={styles.beforeMap}>
        <CircuitMap trackId={track.id} label={`Map of ${track.circuit}`} />
      </div>

      <section className={styles.plans}>
        <h2>Pick a plan for each driver</h2>
        <div
          className={styles.timeline}
          data-pinned={Object.keys(edits).length > 0 || undefined}
        >
          <h3>Weather and tires over the race</h3>
          <RaceTimeline
            forecast={outlook}
            laps={track.laps}
            plans={own.map(({ entry }) => ({
              id: entry.driver.id,
              name: surname(entry.driver.name),
              stints: planFor(entry.driver.id).stints,
            }))}
          />
          <p className={styles.muted}>
            {outlook.chanceOfRain === null
              ? "This is your strategist’s best guess. Where the colors fade into each other, the change could come on any of those laps. If the track dries sooner or later, the stops can move with it."
              : "Where the colors fade into each other, rain could start or stop on any of those laps. It can also miss the forecast, and rain with a percentage may not come at all. The plans are for a dry race; if rain comes, your strategist makes a new one."}
          </p>
        </div>
        <section className={styles.fastest}>
          <h3>Fastest strategy on paper</h3>
          <ol>
            {guides[guideFor.id].options.map(({ stints, slower }, i) => {
              const stops = stints.length - 1;
              return (
                <li key={stops}>
                  <p className={styles.planHead}>
                    <strong>
                      {stops === 0
                        ? "No stops"
                        : `${stops} ${stops === 1 ? "stop" : "stops"}`}
                    </strong>
                    <span>
                      {i === 0
                        ? "Fastest"
                        : slower === 0
                          ? "Just as fast"
                          : `+${slower} s`}
                    </span>
                  </p>
                  <Stints plan={{ stints }} laps={track.laps} />
                </li>
              );
            })}
          </ol>
          <p className={styles.muted}>
            {rivals} The times are for {surname(guideFor.name)} with the usual
            traffic. Safety cars and rain can change them.
          </p>
        </section>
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
                const slower = guides[id].styles[style];
                return (
                  <label key={style} className={styles.plan}>
                    <input
                      type="radio"
                      name={`plan-${id}`}
                      checked={!edits[id] && styleFor(id) === style}
                      onChange={() => {
                        setChosen({ ...chosen, [id]: style });
                        discard(id);
                      }}
                    />
                    <span className={styles.planHead}>
                      <strong>{label}</strong>
                      <span>
                        {stops} {stops === 1 ? "stop" : "stops"}
                      </span>
                    </span>
                    <span className={styles.muted}>
                      {text}.{" "}
                      {slower === 0
                        ? "As quick as the fastest"
                        : `About ${slower} s off the fastest`}
                    </span>
                    <Stints plan={plan} laps={track.laps} />
                  </label>
                );
              })}
              {edits[id] ? (
                <PlanEditor
                  driver={name}
                  planName={PLANS.find((p) => p.style === styleFor(id))!.label}
                  stints={edits[id]}
                  laps={track.laps}
                  outlook={outlook}
                  review={reviews[id]}
                  onChange={(stints) => edit(id, stints)}
                  onDiscard={() => discard(id)}
                />
              ) : (
                <button
                  type="button"
                  className={styles.editPlan}
                  onClick={() => edit(id, choices[id][styleFor(id)].stints)}
                >
                  Edit this plan
                </button>
              )}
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
          disabled={broken !== undefined}
          onClick={() =>
            onStart(
              Object.fromEntries(
                own.map(({ entry: { driver } }) => [
                  driver.id,
                  planFor(driver.id),
                ]),
              ),
            )
          }
        >
          Start the race
        </button>
        {broken && (
          <p className={styles.warning}>
            Change the plan for {broken.entry.driver.name} first.{" "}
            {reviews[broken.entry.driver.id].problem}
          </p>
        )}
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
                <Tire
                  compound={
                    car.isPlayer ? planFor(id).stints[0].compound : car.compound
                  }
                />
              </li>
            );
          })}
        </ol>
      </section>
    </main>
  );
}
