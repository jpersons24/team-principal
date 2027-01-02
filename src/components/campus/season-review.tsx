import { useMemo } from "react";
import { CALENDAR_2026 } from "@/data/tracks";
import { LEARNED_RATINGS, RATING_NAMES } from "@/game/driver-form";
import { formatMoney } from "@/game/money";
import { total, type Championship } from "@/game/settle";
import { leftForNextSeason, placeMoney } from "@/game/winter";
import type { SaveGame } from "@/sim/types";
import styles from "../game.module.css";
import { signed as signedMoney } from "../money-lines";
import { ordinal } from "../ordinal";
import panels from "./panels.module.css";
import { signed } from "../rating-changes";

/** The place in the championship, large. The summary says it in words. */
export function SeasonArt({ place, teams }: { place: number; teams: number }) {
  return (
    <div className={panels.seasonArt} aria-hidden>
      <strong>{ordinal(place)}</strong>
      <span>of {teams} teams</span>
    </div>
  );
}

/** How the season went, and the way to the next one. */
export function SeasonReview({
  save,
  table,
  onContinue,
}: {
  save: SaveGame;
  table: Championship;
  onContinue: () => void;
}) {
  const { driverIds, name } = save.teams.find(
    (t) => t.id === save.playerTeamId,
  )!;
  const team = table.teams[table.place - 1];
  const names = new Map(save.drivers.map((d) => [d.id, d.name]));
  const finishes = save.races.flatMap(({ trackId, results }) =>
    results
      .filter((r) => r.teamId === save.playerTeamId && !r.retired)
      .map((r) => ({ ...r, trackId })),
  );
  const best = finishes.toSorted((a, b) => a.position - b.position).at(0);
  const track = best && CALENDAR_2026.find((t) => t.id === best.trackId)!;
  const made = save.races.reduce((sum, { money }) => sum + total(money), 0);
  const left = useMemo(() => leftForNextSeason(save), [save]);
  return (
    <div className={styles.briefing}>
      <section>
        <h3>Your Season</h3>
        <p>
          {ordinal(table.place)} of {table.teams.length} teams, with{" "}
          {team.points} {team.points === 1 ? "point" : "points"}
        </p>
        {best && track && (
          <p>
            Best finish: {names.get(best.driverId)}, {ordinal(best.position)} at
            the {track.grandPrix}
          </p>
        )}
        <p>{signedMoney(made)} from the races</p>
      </section>
      <section>
        <h3>Your Drivers</h3>
        {driverIds.map((id) => {
          const place = table.drivers.findIndex((d) => d.id === id) + 1;
          const { change } = save.driverForm[id];
          const moved = LEARNED_RATINGS.filter((r) => change[r] !== 0);
          return (
            <p key={id}>
              {names.get(id)}: {ordinal(place)}
              {moved.length > 0 &&
                `. ${moved.map((r) => `${signed(change[r])} ${RATING_NAMES[r]}`).join(", ")}`}
            </p>
          );
        })}
      </section>
      <section>
        <h3>Championship Payout</h3>
        <p>
          {formatMoney(placeMoney(table.place))} for finishing{" "}
          {ordinal(table.place)}
        </p>
        {save.balance < 0 && (
          <p>
            Your debt of {formatMoney(-save.balance)} comes out of it first.
          </p>
        )}
        {left < 0 && (
          <p className={styles.debt}>
            Even the cheapest team for {save.season + 1} costs{" "}
            {formatMoney(-left)} more than you have. This was the last season
            for {name}.
          </p>
        )}
      </section>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={onContinue}>
          {left < 0 ? "Roll the Credits" : `Continue to ${save.season + 1}`}{" "}
          <span aria-hidden>&gt;&gt;</span>
        </button>
      </div>
    </div>
  );
}
