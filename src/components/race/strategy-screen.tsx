"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fastestByStops, rivalStops, type FastPlan } from "@/game/fastest";
import { reviewPlan, samePlan } from "@/game/plan-editor";
import { tireLives, type PlanChoice } from "@/game/race-day";
import { surname, TIRE_NAMES } from "@/game/race-messages";
import { weatherOutlook } from "@/game/weather-outlook";
import { createRace } from "@/sim/race";
import type { RaceSetup } from "@/sim/race-types";
import { isDry } from "@/sim/tires";
import type { Stint } from "@/sim/types";
import { PlanEditor } from "./plan-editor";
import styles from "./race.module.css";
import { RaceTimeline } from "./race-timeline";
import { TeamMark } from "./team-mark";
import { CircuitMap } from "./track-map";
import { Tire, TIRE_LABELS } from "./tire";

const countStops = (stops: number) =>
  stops === 0 ? "No stops" : stops === 1 ? "1 stop" : `${stops} stops`;

const delta = ({ fastest, slower }: FastPlan) =>
  fastest ? "Fastest" : slower === 0 ? "Just as fast" : `+${slower} s`;

function Stints({ stints, laps }: { stints: Stint[]; laps: number }) {
  return (
    <span className={styles.stints}>
      {stints.map(({ compound, endLap }, i) => {
        const from = stints[i - 1]?.endLap ?? 0;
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
  /** The number of stops picked for each driver. The fastest until then. */
  const [picked, setPicked] = useState<Record<string, number>>({});
  /** Changes to each plan of each driver, so that none are lost by looking around. */
  const [edits, setEdits] = useState<Record<string, Record<number, Stint[]>>>(
    {},
  );
  const grid = useMemo(() => createRace(setup), [setup]);
  const outlook = useMemo(() => weatherOutlook(setup), [setup]);
  const own = grid.order.filter((car) => car.isPlayer);
  const guides = useMemo(
    () =>
      Object.fromEntries(
        setup.playerDriverIds!.map((id) => [
          id,
          fastestByStops(setup, id, outlook),
        ]),
      ),
    [setup, outlook],
  );
  const rivals = useMemo(() => rivalStops(setup), [setup]);
  const guideFor = own[0].entry.driver;
  const teamOf = new Map(entries.map((e) => [e.driver.id, e.teamId]));
  const startTires = grid.cars[0].compound;
  const wetStart = !isDry(startTires);
  const wetUntil = outlook.phases.findLast((p) => p.tires !== "slicks")?.endLap;

  const plans = own.map(({ entry: { driver }, grid: slot }) => {
    const { id, name } = driver;
    const options = guides[id];
    const fastest = options.find((o) => o.fastest)!;
    const option = options.find((o) => o.stops === picked[id]) ?? fastest;
    const stintsOf = ({ stops, stints }: FastPlan) =>
      edits[id]?.[stops] ?? stints;
    const stints = stintsOf(option);
    return {
      id,
      name,
      slot,
      options,
      option,
      stints,
      stintsOf,
      edited: stints !== option.stints,
      review: reviewPlan(setup, id, stints, outlook, fastest.stints),
      change: (next: Stint[]) => {
        const changed = { ...edits[id], [option.stops]: next };
        if (samePlan(next, option.stints)) delete changed[option.stops];
        setEdits({ ...edits, [id]: changed });
      },
    };
  });
  const broken = plans.find((p) => p.review.problem);
  const firstTires = new Map(plans.map((p) => [p.id, p.stints[0].compound]));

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
        <div className={styles.timeline}>
          <h3>Weather and tires over the race</h3>
          <RaceTimeline
            forecast={outlook}
            laps={track.laps}
            plans={plans.map(({ id, name, stints }) => ({
              id,
              name: surname(name),
              stints,
            }))}
          />
          <p className={styles.muted}>
            {outlook.chanceOfRain === null
              ? "This is your strategist’s best guess. Where the colors fade into each other, the change could come on any of those laps. If the track dries sooner or later, the stops can move with it."
              : "Where the colors fade into each other, rain could start or stop on any of those laps. It can also miss the forecast, and rain may not come at all. The plans are for a dry race; if rain comes, your strategist makes a new one."}
          </p>
        </div>
        <section className={styles.fastest}>
          <h3>Fastest strategies on paper</h3>
          <ol>
            {guides[guideFor.id].map((option) => (
              <li key={option.stops} data-fastest={option.fastest || undefined}>
                <p className={styles.planHead}>
                  <strong>{countStops(option.stops)}</strong>
                  <span className={styles.delta}>{delta(option)}</span>
                </p>
                <Stints stints={option.stints} laps={track.laps} />
              </li>
            ))}
          </ol>
          <p className={styles.muted}>
            {rivals} The times are for {surname(guideFor.name)} with the usual
            traffic. Safety cars and rain can change them.
          </p>
        </section>
        {plans.map((plan) => (
          <fieldset key={plan.id} className={styles.planSet}>
            <legend>
              {plan.name}{" "}
              <span className={styles.muted}>starts {plan.slot}</span>
            </legend>
            {plan.options.map((option) => (
              <label key={option.stops} className={styles.plan}>
                <input
                  type="radio"
                  name={`plan-${plan.id}`}
                  checked={option === plan.option}
                  onChange={() =>
                    setPicked({ ...picked, [plan.id]: option.stops })
                  }
                />
                <span className={styles.planHead}>
                  <strong>{countStops(option.stops)}</strong>
                  <span
                    className={styles.delta}
                    data-fastest={option.fastest || undefined}
                  >
                    {delta(option)}
                  </span>
                </span>
                <span className={styles.planTires}>
                  {plan.stintsOf(option).map(({ compound, endLap }) => (
                    <Tire key={endLap} compound={compound} />
                  ))}
                  {plan.stintsOf(option) !== option.stints && (
                    <span className={styles.muted}>Edited</span>
                  )}
                </span>
              </label>
            ))}
            <PlanEditor
              driver={plan.name}
              title={`${countStops(plan.option.stops)}${plan.edited ? ", edited" : ""}`}
              stints={plan.stints}
              laps={track.laps}
              outlook={outlook}
              review={plan.review}
              isFastest={plan.option.fastest && !plan.edited}
              onChange={plan.change}
              onReset={
                plan.edited ? () => plan.change(plan.option.stints) : undefined
              }
            />
          </fieldset>
        ))}
      </section>

      <div className={styles.side}>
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
                  <Tire compound={firstTires.get(id) ?? car.compound} />
                </li>
              );
            })}
          </ol>
        </section>
        <div className={styles.start}>
          <button
            type="button"
            className={styles.primary}
            disabled={broken !== undefined}
            onClick={() =>
              onStart(
                Object.fromEntries(
                  plans.map(({ id, stints, edited }) => [
                    id,
                    // The strategist only keeps an eye on plans as they came.
                    {
                      style: "balanced",
                      stints,
                      ...(edited && { custom: true }),
                    },
                  ]),
                ),
              )
            }
          >
            Start the race
          </button>
          {broken && (
            <p className={styles.warning}>
              Change the plan for {broken.name} first. {broken.review.problem}
            </p>
          )}
          <div className={styles.tireGuide}>
            <h2>How long tires last here</h2>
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
              From pushing all the way to saving them, on the track they are
              made for. Worn tires get slower well before the end.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
