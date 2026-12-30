"use client";

import { useState } from "react";
import { TIRE_NAMES } from "@/game/race-messages";
import type { DriverCard, Rival } from "@/game/race-view";
import { SWAP_GAP } from "@/sim/race";
import { ALL_COMPOUNDS } from "@/sim/tires";
import type { Compound, Pace } from "@/sim/types";
import { DriverStrategy } from "./driver-strategy";
import styles from "./race.module.css";
import type { RaceStore } from "./race-store";
import { Switch } from "./switch";
import { Tire, TIRE_LABELS } from "./tire";

const PACES: [Pace, string][] = [
  ["save", "Save"],
  ["hold", "Hold"],
  ["push", "Push"],
  ["defend", "Defend"],
];
/** The gap to another car, and how it changes. */
function Gap({
  label,
  rival,
  chasing,
}: {
  label: string;
  rival: Rival | null;
  /** A shrinking gap is good news. */
  chasing: boolean;
}) {
  if (!rival) {
    return (
      <div>
        <dt>{label}</dt>
        <dd className={styles.muted}>Nobody</dd>
      </div>
    );
  }
  const { trend } = rival;
  const change = trend === null ? null : Math.round(trend * 10) / 10;
  const good = change !== null && change !== 0 && change < 0 === chasing;
  const bad = change !== null && change !== 0 && !good;
  return (
    <div>
      <dt title={rival.name}>
        {label} <strong>{rival.code}</strong>
      </dt>
      <dd>
        <strong>
          {rival.gap}
          {!rival.gap.includes("lap") && " s"}
        </strong>
        <span
          className={styles.trend}
          data-news={good ? "good" : bad ? "bad" : undefined}
        >
          {rival.inPits
            ? "In the pits"
            : change === null
              ? "\u00a0"
              : change === 0
                ? "Steady"
                : `${change > 0 ? "+" : "−"}${Math.abs(change).toFixed(1)} a lap`}
        </span>
      </dd>
    </div>
  );
}

/** The latest lap time, and how much it differs from the lap before. */
function LastLap({ lap }: { lap: DriverCard["lastLap"] }) {
  const change = lap?.change ?? null;
  const rounded = change === null ? null : Math.round(change * 10) / 10;
  return (
    <div>
      <dt>Last lap</dt>
      <dd>
        <strong>{lap?.time ?? "–"}</strong>
        <span
          className={styles.trend}
          data-news={rounded ? (rounded < 0 ? "good" : "bad") : undefined}
        >
          {rounded === null
            ? "\u00a0"
            : rounded === 0
              ? "Same"
              : `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(1)} s`}
          {rounded !== null && (
            <span className={styles.hidden}> compared with the lap before</span>
          )}
        </span>
      </dd>
    </div>
  );
}

function stopLine({ box, boxLap, boxThisLap, nextStop }: DriverCard): string {
  if (box) {
    const when = box.thisLap ? "this lap" : `on lap ${box.lap}`;
    return `Boxing ${when} for ${TIRE_NAMES[box.tires]}. You can change the tires until the pit lane.`;
  }
  if (boxLap === null) return nextStop;
  const call = boxThisLap
    ? "Box now to stop at the end of this lap."
    : "In the last sector, so a call now means one more lap.";
  return `${nextStop}. ${call}`;
}

/** Pick the tires, then call the driver in. */
function BoxControl({
  driver,
  store,
}: {
  driver: DriverCard;
  store: RaceStore;
}) {
  const { driverId: id, box, boxLap, suggested } = driver;
  const [picked, setPicked] = useState<Compound | null>(null);
  const tires = box?.tires ?? picked ?? suggested;
  return (
    <>
      <div className={styles.control} role="group" aria-label="Next tires">
        <span className={styles.controlLabel}>Tires</span>
        <div className={styles.pitButtons}>
          {ALL_COMPOUNDS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={tires === option}
              title={TIRE_LABELS[option]}
              onClick={() =>
                box ? store.callIn(id, option) : setPicked(option)
              }
            >
              <Tire compound={option} />
            </button>
          ))}
        </div>
      </div>
      {box ? (
        <button
          type="button"
          className={styles.box}
          data-coming
          disabled={!box.canCancel}
          onClick={() => store.cancelCall(id)}
        >
          {box.canCancel ? "Cancel the stop" : "Coming in"}
        </button>
      ) : (
        <button
          type="button"
          className={styles.box}
          disabled={boxLap === null}
          onClick={() => {
            setPicked(null);
            store.callIn(id, tires);
          }}
        >
          Box now for {TIRE_NAMES[tires]}
        </button>
      )}
    </>
  );
}

/** One driver as seen from the pit wall, with the orders that can be given. */
export function PitWallCard({
  driver,
  store,
}: {
  driver: DriverCard;
  store: RaceStore;
}) {
  const id = driver.driverId;
  const [open, setOpen] = useState(false);
  const gained = driver.grid - driver.position;
  const active = !driver.out && !driver.home;
  return (
    <section
      className={styles.driver}
      aria-label={driver.name}
      data-out={driver.out ? true : undefined}
    >
      <header>
        <span className={styles.bigPosition}>{driver.position}</span>
        <div>
          <h2>{driver.name}</h2>
          <p className={styles.muted}>
            {driver.out ??
              (gained === 0
                ? `Started ${driver.grid}`
                : `Started ${driver.grid}, ${gained > 0 ? "up" : "down"} ${Math.abs(gained)}`)}
          </p>
        </div>
        {active && (
          <button
            type="button"
            className={styles.strategyToggle}
            aria-expanded={open}
            aria-controls={`strategy-${id}`}
            onClick={() => setOpen(!open)}
          >
            Strategy
          </button>
        )}
      </header>
      {active && open && <DriverStrategy driver={driver} store={store} />}

      {active && (
        <>
          <dl className={styles.gaps}>
            <Gap label="Ahead" rival={driver.ahead} chasing />
            <Gap label="Behind" rival={driver.behind} chasing={false} />
            <Gap label="Leader" rival={driver.leader} chasing />
            <LastLap lap={driver.lastLap} />
          </dl>
          <div
            className={styles.tireLife}
            data-low={driver.tireLife < 25 || undefined}
          >
            <Tire compound={driver.tires} />
            <span className={styles.lifeBar} aria-hidden>
              <span style={{ width: `${driver.tireLife}%` }} />
            </span>
            <span>
              {driver.tireLife}% <span className={styles.muted}>left</span>
            </span>
          </div>
          {driver.damage > 0 && (
            <p className={styles.warning}>
              Losing {driver.damage.toFixed(1)} seconds a lap to a wounded car
            </p>
          )}
          <Switch
            label="Pace"
            options={PACES}
            value={driver.pace}
            onChange={(pace) => store.setPace(id, pace)}
          />
          <BoxControl driver={driver} store={store} />
          <p
            className={styles.nextStop}
            data-called={driver.box ? true : undefined}
          >
            {stopLine(driver)}
          </p>
          {driver.letPast && (
            <div className={styles.teamOrder}>
              <button
                type="button"
                className={styles.order}
                aria-pressed={driver.letPast.ordered}
                onClick={() => store.letPast(id, !driver.letPast!.ordered)}
              >
                {driver.letPast.ordered ? "Letting" : "Let"}{" "}
                {driver.letPast.name} past
              </button>
              {driver.letPast.ordered && !driver.letPast.close && (
                <p className={styles.muted}>
                  {driver.letPast.name} goes through once within {SWAP_GAP}{" "}
                  seconds.
                </p>
              )}
            </div>
          )}
        </>
      )}
      {driver.home && <p>Finished {driver.position}.</p>}
    </section>
  );
}
