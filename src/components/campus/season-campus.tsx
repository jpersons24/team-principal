"use client";

import { useMemo, type ReactNode } from "react";
import { DRIVER_TYPES, DRIVER_POOL_TYPES } from "@/data/economy";
import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import { moodFor } from "@/game/mood";
import { racesFunded } from "@/game/opening";
import type { Rating, SaveGame } from "@/sim/types";
import styles from "../game.module.css";
import { Ratings } from "../opening/option-card";
import { describeTarget, ratingList } from "../opening/steps";
import type { BuildingId } from "./buildings";
import { CampusLayout, DEPARTMENTS } from "./campus-layout";

/** A score with a bar, and what it says about how people feel. */
function MoodMeter({ label, score }: { label: string; score: Rating }) {
  const { word, meaning } = moodFor(score);
  return (
    <div className={styles.mood} data-low={score < 40 || undefined}>
      <Ratings items={[[label, score]]} />
      <p>
        <strong>{word}.</strong> {meaning}
      </p>
    </div>
  );
}

function Rows({
  title,
  ratings,
  rows = [],
  mood,
}: {
  title?: string;
  ratings?: [string, number][];
  rows?: [string, string][];
  mood?: [label: string, score: Rating];
}) {
  return (
    <section className={styles.rows}>
      {title && <h3>{title}</h3>}
      {ratings && <Ratings items={ratings} />}
      {rows.length > 0 && (
        <dl className={styles.summary}>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {mood && <MoodMeter label={mood[0]} score={mood[1]} />}
    </section>
  );
}

const seasons = (count: number) =>
  count === 1 ? "This season" : `${count} seasons`;

export function SeasonCampus({
  save,
  extra,
}: {
  save: SaveGame;
  extra: ReactNode;
}) {
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  const race = CALENDAR_2026[save.racesCompleted];
  const funded = useMemo(
    () => racesFunded(save.balance, save.sponsors[0]),
    [save],
  );
  const raceDate = new Date(`${race.date}T12:00:00Z`).toLocaleDateString(
    "en-US",
    { month: "long", day: "numeric", timeZone: "UTC" },
  );

  const places: Record<
    BuildingId,
    { title: string; text: string; body: ReactNode }
  > = {
    hq: {
      title: "Money and sponsors",
      text: "Your financiers leave after the last race. By then, sponsors and results have to pay for everything.",
      body: (
        <>
          <Rows
            title="Budget"
            rows={[
              ["Balance", formatMoney(save.balance)],
              ["Money lasts", `${funded} of ${CALENDAR_2026.length} races`],
              ["Reputation", String(save.reputation)],
            ]}
          />
          {save.sponsors.map((sponsor) => (
            <Rows
              key={sponsor.sponsor}
              title={sponsor.sponsor}
              rows={[
                ["Pays", `${formatMoney(sponsor.payPerRace)} a race`],
                [
                  "Races left",
                  `${sponsor.racesLeft} of ${sponsor.lengthInRaces}`,
                ],
                ["To renew", describeTarget(sponsor.renewalCondition)],
              ]}
            />
          ))}
        </>
      ),
    },
    development: {
      title: "The car",
      text: "A small workshop for now. This is where new parts will be designed and built.",
      body: (
        <Rows
          ratings={[
            ["Aero", team.car.aero],
            ["Engine", team.car.engine],
            ["Reliability", team.car.reliability],
          ]}
          rows={[["Engine supplier", team.engineSupplier]]}
          mood={["Workshop mood", save.morale.development]}
        />
      ),
    },
    staff: {
      title: "Your people",
      text: "You start with a basic crew. Better people cost more, and bring more.",
      body: (
        <>
          <Rows
            title={`${save.technicalDirector.name}, technical director`}
            ratings={[["Skill", save.technicalDirector.skill]]}
            rows={[["Temperament", save.technicalDirector.temperament]]}
          />
          <Rows
            title="Race team"
            ratings={[
              ["Strategist", team.staff.strategist],
              ["Race engineer 1", team.staff.raceEngineers[0]],
              ["Race engineer 2", team.staff.raceEngineers[1]],
            ]}
            mood={["Mood", save.morale.raceTeam]}
          />
          <Rows title="Office" mood={["Mood", save.morale.office]} />
        </>
      ),
    },
    drivers: {
      title: "Your drivers",
      text: "The simulator here is a basic desktop one, but it is a start.",
      body: team.driverIds.map((id) => {
        const driver = save.drivers.find((d) => d.id === id)!;
        const contract = save.driverContracts[id];
        return (
          <Rows
            key={id}
            title={driver.name}
            ratings={ratingList(driver.ratings)}
            rows={[
              ["Signed as", DRIVER_TYPES[DRIVER_POOL_TYPES[id]].label],
              [
                "Status",
                contract.status === "number-one" ? "Number one" : "Equal",
              ],
              ["Contract", seasons(contract.seasonsLeft)],
            ]}
            mood={["Mood", save.morale.drivers[id]]}
          />
        );
      }),
    },
    practice: {
      title: "The pit crew",
      text: "Practice happens in a pit box marked out in the car park. Skilled crews are quicker and make fewer mistakes.",
      body: (
        <Rows
          ratings={[["Skill", team.staff.pitCrew]]}
          mood={["Mood", save.morale.pitCrew]}
        />
      ),
    },
  };

  return (
    <CampusLayout
      teamName={team.name}
      balance={save.balance}
      racesFunded={funded}
      dockLabel="Campus"
      items={DEPARTMENTS}
      mapExtra={extra}
      mapTitle={`Next: ${race.grandPrix}`}
      mapText={`${race.circuit}, ${raceDate}, ${race.laps} laps.`}
      renderBuilding={(id) => places[id]}
    />
  );
}
