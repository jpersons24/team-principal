"use client";

import { useEffect, useRef } from "react";
import type { RaceSetup, ResultRow } from "@/sim/race-types";
import styles from "./race.module.css";
import { TeamMark } from "./team-mark";

function ordinal(place: number): string {
  const teen = place > 10 && place < 14;
  const ending = teen ? "th" : (["th", "st", "nd", "rd"][place % 10] ?? "th");
  return `${place}${ending}`;
}

function gap(row: ResultRow): string {
  if (row.retired) return `Out, ${row.retired.toLowerCase()}`;
  if (row.lapsDown > 0) {
    return `+${row.lapsDown} ${row.lapsDown === 1 ? "lap" : "laps"}`;
  }
  return row.position === 1 ? "Winner" : `+${row.gap.toFixed(1)} s`;
}

export function RaceResults({
  setup,
  results,
  onAgain,
}: {
  setup: RaceSetup;
  results: ResultRow[];
  onAgain: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const names = new Map(
    setup.entries.map(({ driver }) => [driver.id, driver.name]),
  );
  const own = (id: string) => setup.playerDriverIds!.includes(id);
  const points = results
    .filter((row) => own(row.driverId))
    .reduce((sum, row) => sum + row.points, 0);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main className={styles.results}>
      <h1 ref={heading} tabIndex={-1}>
        {names.get(results[0].driverId)} wins
      </h1>
      <p className={styles.resultLead}>
        {results
          .filter((row) => own(row.driverId))
          .map((row) =>
            row.retired
              ? `${names.get(row.driverId)} did not finish.`
              : `${names.get(row.driverId)} finished ${ordinal(row.position)}.`,
          )
          .join(" ")}{" "}
        {points === 0
          ? "No points this time."
          : `Your team scored ${points} ${points === 1 ? "point" : "points"}.`}
      </p>
      <div className={styles.resultActions}>
        <a href="#campus" className={styles.primary}>
          Back to campus
        </a>
        <button type="button" className={styles.quiet} onClick={onAgain}>
          Run this race again
        </button>
      </div>
      <p className={styles.muted}>
        Races are for practice until prize money and the rest of the season are
        built, so this result is not kept.
      </p>
      <div className={styles.tableScroll}>
        <table>
          <thead>
            <tr>
              <th scope="col">Place</th>
              <th scope="col">Driver</th>
              <th scope="col">Grid</th>
              <th scope="col">Stops</th>
              <th scope="col">Time</th>
              <th scope="col">Points</th>
            </tr>
          </thead>
          <tbody>
            {results.map((row) => (
              <tr key={row.driverId} data-own={own(row.driverId) || undefined}>
                <td>{row.retired ? "–" : row.position}</td>
                <th scope="row">
                  <TeamMark teamId={row.teamId} />
                  {names.get(row.driverId)}
                </th>
                <td>{row.grid}</td>
                <td>{row.stops}</td>
                <td>{gap(row)}</td>
                <td>{row.points || ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
