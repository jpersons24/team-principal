"use client";

import { useEffect, useRef } from "react";
import { DISQUALIFIED } from "@/sim/race";
import type { RaceSetup } from "@/sim/race-types";
import type { ResultRow, SaveGame } from "@/sim/types";
import { championship } from "@/game/settle";
import { partNews } from "../campus/parts-panel";
import { MoneyLines } from "../money-lines";
import { MoraleChanges } from "../morale-changes";
import { ordinal } from "../ordinal";
import { RatingChanges, signed } from "../rating-changes";
import { STAFF_ROLES } from "@/data/staff";
import { ResearchLines } from "../research-lines";
import { Standings } from "../standings";
import { Backdrop, skyAfter } from "../campus/backdrop";
import { Card } from "../ui/pieces";
import { OwnResults, Podium } from "./podium";
import styles from "./race.module.css";
import summary from "./results.module.css";
import { TeamMark } from "./team-mark";

function gap(row: ResultRow): string {
  if (row.retired === DISQUALIFIED) return DISQUALIFIED;
  if (row.retired) return `Out, ${row.retired.toLowerCase()}`;
  if (row.lapsDown > 0) {
    return `+${row.lapsDown} ${row.lapsDown === 1 ? "lap" : "laps"}`;
  }
  return row.position === 1 ? "Winner" : `+${row.gap.toFixed(1)} s`;
}

export function RaceResults({
  setup,
  results,
  save,
  round,
  onLeave,
}: {
  setup: RaceSetup;
  results: ResultRow[];
  save: SaveGame;
  round: number;
  onLeave: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const names = new Map(
    setup.entries.map(({ driver }) => [driver.id, driver.name]),
  );
  const own = (id: string) => setup.playerDriverIds!.includes(id);
  const points = results
    .filter((row) => own(row.driverId))
    .reduce((sum, row) => sum + row.points, 0);

  // Missing for a moment, until the race is saved.
  const race = save.races[round - 1];
  const latest = save.races.length === round;
  const table = championship(save);
  const { place, teams } = table;

  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className={summary.front}>
      <Backdrop sky={skyAfter(round - 1)} />
      <main className={styles.results}>
        <div className={summary.head}>
          <div className={summary.lead}>
            <h1 ref={heading} tabIndex={-1}>
              {names.get(results[0].driverId)} wins
            </h1>
            <p className={styles.resultLead}>
              {results
                .filter((row) => own(row.driverId))
                .map((row) =>
                  row.retired
                    ? `${names.get(row.driverId)} ${row.retired === DISQUALIFIED ? "was disqualified" : "did not finish"}.`
                    : `${names.get(row.driverId)} finished ${ordinal(row.position)}.`,
                )
                .join(" ")}{" "}
              {points === 0
                ? "No points this time."
                : `Your team scored ${points} ${points === 1 ? "point" : "points"}.`}
            </p>
            <div className={styles.resultActions}>
              <a href="#campus" className={styles.primary} onClick={onLeave}>
                Continue
              </a>
            </div>
            <OwnResults
              rows={results.filter((row) => own(row.driverId))}
              names={names}
            />
          </div>
          <Podium results={results} names={names} />
        </div>
        {race && latest && (
          <div className={summary.cards}>
            <Card title="Your money">
              <MoneyLines money={race.money} balance={race.balance} />
            </Card>
            <div className={summary.stack}>
              <Card title="Championship">
                <p>
                  Your team is {ordinal(place)} of {teams.length}, with{" "}
                  {teams[place - 1].points}{" "}
                  {teams[place - 1].points === 1 ? "point" : "points"}.
                </p>
                {race.sponsorNews.map((news) => (
                  <p key={news}>{news}</p>
                ))}
              </Card>
              <Card title="Your drivers">
                {race.ratingChanges.length > 0 ? (
                  <RatingChanges
                    changes={race.ratingChanges}
                    drivers={save.drivers}
                  />
                ) : (
                  <p>No rating changed after this race.</p>
                )}
              </Card>
            </div>
            <div className={summary.stack}>
              <Card title="Research points">
                <ResearchLines research={race.research} now={save.research} />
                {race.facilityNews.map((news) => (
                  <p key={news}>{news}</p>
                ))}
              </Card>
              {race.staffChanges && race.staffChanges.length > 0 && (
                <Card title="Your people" tone="good">
                  {race.staffChanges.map(({ role, by }) => (
                    <p key={role}>
                      {STAFF_ROLES[role].name}: {signed(by)} skill
                    </p>
                  ))}
                </Card>
              )}
              {race.partResults && race.partResults.length > 0 && (
                <Card
                  title="Car parts"
                  tone={
                    race.partResults.every(({ gain }) => gain > 0)
                      ? "good"
                      : "warning"
                  }
                >
                  {race.partResults.map((result) => (
                    <p key={result.part}>{partNews(result)}</p>
                  ))}
                </Card>
              )}
            </div>
          </div>
        )}
        {race && latest && race.moraleChanges && (
          <>
            <h2 className={styles.resultHead}>Morale</h2>
            <MoraleChanges
              changes={race.moraleChanges}
              morale={save.morale}
              drivers={save.drivers}
            />
          </>
        )}
        <h2 className={styles.resultHead}>Race result</h2>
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
                <tr
                  key={row.driverId}
                  data-own={own(row.driverId) || undefined}
                >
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
        {race && latest && (
          <>
            <h2 className={styles.resultHead}>
              Championship after {round} {round === 1 ? "race" : "races"}
            </h2>
            <Standings save={save} table={table} />
          </>
        )}
      </main>
    </div>
  );
}
