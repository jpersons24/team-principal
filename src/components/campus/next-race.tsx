import type { ReactNode } from "react";
import { RATING_NAMES } from "@/game/driver-form";
import { FACILITIES, FACILITY_LIST } from "@/data/facilities";
import { CALENDAR_2026 } from "@/data/tracks";
import { raceDate } from "@/game/race-date";
import { researchTotal } from "@/game/facilities";
import type { FacilityId, SaveGame } from "@/sim/types";
import styles from "../game.module.css";
import { ordinal } from "../ordinal";
import { RatingChanges } from "../rating-changes";
import { effect, races } from "./facility-panel";
import { partName, partNews } from "./parts-panel";
import { WinterWarning } from "./winter-warning";

const BUILDING_OF: Record<FacilityId, string> = {
  development: "Development Building",
  simulator: "Driver Building",
  practice: "Pit Crew Practice Center",
};

const longDate = (date: string, season: number) =>
  raceDate(date, season).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

/** Where the season stands, next to the button that starts the next race. */
export function NextRace({
  save,
  place,
  sponsors,
}: {
  save: SaveGame;
  place: number;
  /** Sponsor offers that are waiting, if any. */
  sponsors: ReactNode;
}) {
  const race = CALENDAR_2026.at(save.racesCompleted);
  return (
    <div className={styles.briefing}>
      {race && (
        <section>
          <p>{race.circuit}</p>
          <p>
            Race {save.racesCompleted + 1} of {CALENDAR_2026.length} |{" "}
            {longDate(race.date, save.season)}
          </p>
        </section>
      )}
      <WinterWarning save={save} />
      <LastRace save={save} place={place} />
      {sponsors}
      <DriverNews save={save} />
      <Training save={save} />
      <Parts save={save} />
      <Upgrades save={save} />
    </div>
  );
}

function LastRace({ save, place }: { save: SaveGame; place: number }) {
  const last = save.races.at(-1);
  if (!last) return null;
  const track = CALENDAR_2026.find((t) => t.id === last.trackId)!;
  const names = new Map(save.drivers.map((d) => [d.id, d.name]));
  return (
    <section>
      <h3>Last Race: {track.grandPrix}</h3>
      <p>{track.circuit}</p>
      <p>
        {last.results
          .filter((row) => row.teamId === save.playerTeamId)
          .map(
            (row) =>
              `${names.get(row.driverId)}: ${row.retired ? "out" : ordinal(row.position)}`,
          )
          .join(" | ")}
      </p>
      <p>{researchTotal(last.research)} research points earned</p>
      <p>{ordinal(place)} in the championship</p>
    </section>
  );
}

/** Driver ratings that the last race changed. */
function DriverNews({ save }: { save: SaveGame }) {
  const changes = save.races.at(-1)?.ratingChanges ?? [];
  if (changes.length === 0) return null;
  return (
    <section>
      <h3>Driver Ratings</h3>
      <RatingChanges changes={changes} drivers={save.drivers} />
    </section>
  );
}

/** Driver training under way. */
function Training({ save }: { save: SaveGame }) {
  if (save.training.length === 0) return null;
  const names = new Map(save.drivers.map((d) => [d.id, d.name]));
  return (
    <section>
      <h3>Driver Training</h3>
      {save.training.map(({ driverId, rating, racesLeft }) => (
        <p key={driverId}>
          {names.get(driverId)}: {RATING_NAMES[rating]}, {races(racesLeft)} left
        </p>
      ))}
    </section>
  );
}

/** Car parts that were just finished, and the ones under way. */
function Parts({ save }: { save: SaveGame }) {
  const done = save.races.at(-1)?.partResults ?? [];
  if (done.length + save.partBuilds.length === 0) return null;
  return (
    <section>
      <h3>Car Parts</h3>
      {done.map((result) => (
        <p key={result.part}>{partNews(result)}</p>
      ))}
      {save.partBuilds.map(({ part, racesLeft }) => (
        <p key={`${part}-build`}>
          {partName(part)}: ready in {races(racesLeft)}
        </p>
      ))}
    </section>
  );
}

/** Building work under way, and what the last race saw finished. */
function Upgrades({ save }: { save: SaveGame }) {
  const news = save.races.at(-1)?.facilityNews ?? [];
  const done = FACILITY_LIST.filter(({ name }) =>
    news.some((text) => text.startsWith(`${name}:`)),
  );
  return (
    <>
      {done.map(({ id, levels }) => {
        const level = save.facilities[id];
        const built = levels[level].name;
        return (
          <section key={`${id}-done`}>
            <h3>
              {BUILDING_OF[id]} Level {level} Upgrade Complete
            </h3>
            <p>
              {id === "simulator"
                ? `Driver Simulator ${built.toLowerCase()}`
                : built}{" "}
              is ready
            </p>
          </section>
        );
      })}
      {save.builds.map(({ facility: id, racesLeft }) => {
        const level = save.facilities[id] + 1;
        return (
          <section key={id}>
            <h3>
              {BUILDING_OF[id]} Level {level} Upgrade Ongoing
            </h3>
            <p>
              {FACILITIES[id].levels[level].name}: {effect(id, level)}
            </p>
            <p>{races(racesLeft)} until complete</p>
          </section>
        );
      })}
    </>
  );
}
