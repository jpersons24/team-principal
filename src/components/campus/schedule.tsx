import { CIRCUITS } from "@/data/circuits";
import { CALENDAR_2026 } from "@/data/tracks";
import { raceDate } from "@/game/race-date";
import { total } from "@/game/settle";
import type { CompletedRace, SaveGame } from "@/sim/types";
import styles from "../game.module.css";
import { signed } from "../money-lines";
import { ordinal } from "../ordinal";

/** "14th and out", in the order they finished. */
function placesIn(race: CompletedRace, teamId: string): string {
  return race.results
    .filter((row) => row.teamId === teamId)
    .map((row) => (row.retired ? "out" : ordinal(row.position)))
    .join(" and ");
}

const dayOf = (date: string, season: number) =>
  raceDate(date, season).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** Every race of the season: how it went, or when it is. */
export function Schedule({ save }: { save: SaveGame }) {
  const names = new Map(save.drivers.map((d) => [d.id, d.name]));
  return (
    <ol className={styles.schedule}>
      {CALENDAR_2026.map((track, i) => {
        const race = save.races.at(i);
        const next = i === save.racesCompleted;
        return (
          <li key={track.id} data-next={next || undefined}>
            <span>{i + 1}</span>
            <svg
              viewBox={`-40 -40 1080 ${CIRCUITS[track.id].height + 80}`}
              aria-hidden
            >
              <polygon points={CIRCUITS[track.id].outline} />
            </svg>
            <span>
              <strong>{track.grandPrix.replace(" Grand Prix", "")}</strong>
              <span className={styles.scheduleNote}>{track.circuit}</span>
            </span>
            <span>
              {dayOf(track.date, save.season)}
              <span className={styles.scheduleNote}>{track.laps} laps</span>
            </span>
            <span>
              {race ? placesIn(race, save.playerTeamId) : next && "Next race"}
              {race && (
                <span className={styles.scheduleNote}>
                  {names.get(race.results[0].driverId)} won. Your money:{" "}
                  <span className={styles.whole}>
                    {signed(total(race.money))}
                  </span>
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
