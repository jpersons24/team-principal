"use client";

import { TIRE_NAMES } from "@/game/race-messages";
import type { DriverCard } from "@/game/race-view";
import { ALL_COMPOUNDS } from "@/sim/tires";
import type { Pace, PlanStyle } from "@/sim/types";
import styles from "./race.module.css";
import type { RaceStore } from "./race-store";
import { Tire, TIRE_LABELS } from "./tire";

const PACES: [Pace, string][] = [
  ["save", "Save"],
  ["hold", "Hold"],
  ["push", "Push"],
];
const STYLES: [PlanStyle, string][] = [
  ["safe", "Safe"],
  ["balanced", "Balanced"],
  ["aggressive", "Aggressive"],
];

/** A row of buttons of which one is on. */
function Switch<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [T, string][];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.control} role="group" aria-label={label}>
      <span className={styles.controlLabel}>{label}</span>
      <div className={styles.switch}>
        {options.map(([option, text]) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function stopLine(driver: DriverCard): string {
  if (driver.stoppingFor) {
    return `Stopping at the end of this lap, for ${TIRE_NAMES[driver.stoppingFor]}`;
  }
  if (driver.calledIn) return "Called in: stops at the end of the next lap";
  return driver.nextStop;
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
      </header>

      {active && (
        <>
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
          <Switch
            label="Plan"
            options={STYLES}
            value={driver.plan}
            onChange={(style) => store.switchPlan(id, style)}
          />
          <div className={styles.control} role="group" aria-label="Pit for">
            <span className={styles.controlLabel}>Pit for</span>
            <div className={styles.pitButtons}>
              {ALL_COMPOUNDS.map((tires) => {
                const on = (driver.calledIn ?? driver.stoppingFor) === tires;
                return (
                  <button
                    key={tires}
                    type="button"
                    aria-pressed={on}
                    disabled={!driver.canCallIn}
                    title={TIRE_LABELS[tires]}
                    onClick={() => store.callIn(id, on ? null : tires)}
                  >
                    <Tire compound={tires} />
                  </button>
                );
              })}
            </div>
          </div>
          <p
            className={styles.nextStop}
            data-called={
              driver.calledIn || driver.stoppingFor ? true : undefined
            }
          >
            {stopLine(driver)}
          </p>
          {driver.teammateBehind && (
            <button
              type="button"
              className={styles.order}
              aria-pressed={driver.lettingPast}
              onClick={() => store.letPast(id, !driver.lettingPast)}
            >
              Let {driver.teammateBehind} past
            </button>
          )}
        </>
      )}
      {driver.home && <p>Finished {driver.position}.</p>}
    </section>
  );
}
