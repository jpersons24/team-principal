"use client";

import { useState } from "react";
import { TIRE_NAMES } from "@/game/race-messages";
import type { Rejoin } from "@/game/fastest";
import type { DamageNote, DriverCard, Rival } from "@/game/race-view";
import { SWAP_GAP } from "@/sim/race";
import { ALL_COMPOUNDS } from "@/sim/tires";
import type { Compound, Pace } from "@/sim/types";
import { ordinal } from "../ordinal";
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
          {/\d$/.test(rival.gap) && " s"}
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

/**
 * The latest lap time, and how much it differs from the lap before. Once a sector
 * of the next lap is done, the difference is about that lap so far.
 */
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
          {lap && lap.sector > 0 && rounded !== null && (
            <>
              <span aria-hidden>S{lap.sector} </span>
              <span className={styles.hidden}>
                This lap, after sector {lap.sector}:{" "}
              </span>
            </>
          )}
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

/** Where a stop should put the driver, kept up to date all race. */
function AfterStop({ rejoin }: { rejoin: Rejoin | null }) {
  return (
    <div>
      <dt>After a stop</dt>
      <dd>
        <strong>{rejoin ? ordinal(rejoin.position) : "–"}</strong>
        <span className={styles.trend}>
          {!rejoin
            ? "\u00a0"
            : rejoin.behind
              ? `${rejoin.behind.gap} s to ${rejoin.behind.code}`
              : "In the lead"}
        </span>
      </dd>
    </div>
  );
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

function damageLine({ part, loss, after, tooLate }: DamageNote): string {
  const cost = `${loss.toFixed(1)} s a lap`;
  if (after === null) return `Patched ${part} still costs ${cost}.`;
  const fix = tooLate
    ? "Too few laps left to gain from a repair."
    : after === 0
      ? "A stop fits a new one."
      : `A stop cuts that to ${after.toFixed(1)}.`;
  return `${capital(part)} damage costs ${cost}. ${fix}`;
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
    <div className={styles.boxControl}>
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
    </div>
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
  const gained = driver.grid - driver.position;
  const active = !driver.out && !driver.home;
  const { letPast, tireAge } = driver;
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
          <div
            className={styles.tireLife}
            data-low={driver.tireLife < 25 || undefined}
          >
            <Tire compound={driver.tires} />
            <p>
              <strong>{driver.tireLife}% left</strong>{" "}
              <span className={styles.muted}>
                {tireAge} {tireAge === 1 ? "lap" : "laps"} old
              </span>
            </p>
            <span className={styles.lifeBar} aria-hidden>
              <span style={{ width: `${driver.tireLife}%` }} />
            </span>
          </div>
        )}
      </header>

      {active && (
        <div className={styles.driverBody}>
          <dl className={styles.gaps}>
            <Gap label="Ahead" rival={driver.ahead} chasing />
            <Gap label="Behind" rival={driver.behind} chasing={false} />
            <Gap label="Leader" rival={driver.leader} chasing />
            <LastLap lap={driver.lastLap} />
            <AfterStop rejoin={driver.rejoin} />
          </dl>
          <div className={styles.driverMain}>
            <div className={styles.orders}>
              <div className={styles.paceControl}>
                <Switch
                  label="Pace"
                  options={PACES}
                  value={driver.pace}
                  onChange={(pace) => store.setPace(driver.driverId, pace)}
                />
                {letPast && (
                  <div className={styles.teamOrder}>
                    <button
                      type="button"
                      className={styles.order}
                      aria-pressed={letPast.ordered}
                      onClick={() =>
                        store.letPast(driver.driverId, !letPast.ordered)
                      }
                    >
                      {letPast.ordered ? "Letting" : "Let"} {letPast.name} past
                    </button>
                    {letPast.ordered && !letPast.close && (
                      <p className={styles.muted}>
                        Goes through once within {SWAP_GAP} seconds.
                      </p>
                    )}
                  </div>
                )}
              </div>
              <BoxControl driver={driver} store={store} />
            </div>
            {driver.box && (
              <p className={styles.nextStop} data-called>
                Boxing{" "}
                {driver.box.thisLap ? "this lap" : `on lap ${driver.box.lap}`}{" "}
                for {TIRE_NAMES[driver.box.tires]}. Tires can change until the
                pit lane.
              </p>
            )}
            {driver.damage.map((note, i) => (
              <p key={i} className={styles.warning}>
                {damageLine(note)}
              </p>
            ))}
            <DriverStrategy driver={driver} store={store} />
          </div>
        </div>
      )}
      {driver.home && <p>Finished {driver.position}.</p>}
    </section>
  );
}
