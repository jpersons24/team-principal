"use client";

import { useMemo, type ReactNode } from "react";
import { DRIVER_TYPES, DRIVER_POOL_TYPES } from "@/data/economy";
import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import { racesFunded } from "@/game/opening";
import type { Rating, SaveGame } from "@/sim/types";
import styles from "../game.module.css";
import { describeTarget } from "../opening/steps";
import type { BuildingId } from "./buildings";
import { CampusLayout, DEPARTMENTS } from "./campus-layout";

function mood(score: Rating): string {
  if (score >= 70) return `${score}, happy`;
  return score >= 40 ? `${score}, uneasy` : `${score}, unhappy`;
}

function Rows({ title, rows }: { title?: string; rows: [string, string][] }) {
  return (
    <section className={styles.rows}>
      {title && <h3>{title}</h3>}
      <dl className={styles.summary}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const seasons = (count: number) =>
  count === 1 ? "This season" : `${count} seasons`;

export function SeasonCampus({
  save,
  aside,
}: {
  save: SaveGame;
  aside: ReactNode;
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
          rows={[
            ["Aero", String(team.car.aero)],
            ["Engine", `${team.car.engine}, from ${team.engineSupplier}`],
            ["Reliability", String(team.car.reliability)],
            ["Workshop mood", mood(save.morale.development)],
          ]}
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
            rows={[
              ["Skill", String(save.technicalDirector.skill)],
              ["Temperament", save.technicalDirector.temperament],
            ]}
          />
          <Rows
            title="Race team"
            rows={[
              ["Strategist", String(team.staff.strategist)],
              ["Race engineers", team.staff.raceEngineers.join(" and ")],
              ["Mood", mood(save.morale.raceTeam)],
            ]}
          />
          <Rows title="Office" rows={[["Mood", mood(save.morale.office)]]} />
        </>
      ),
    },
    drivers: {
      title: "Your drivers",
      text: "The simulator here is a basic desktop one, but it is a start.",
      body: team.driverIds.map((id) => {
        const driver = save.drivers.find((d) => d.id === id)!;
        const contract = save.driverContracts[id];
        const { ratings } = driver;
        return (
          <Rows
            key={id}
            title={driver.name}
            rows={[
              ["Signed as", DRIVER_TYPES[DRIVER_POOL_TYPES[id]].label],
              ["Mood", mood(save.morale.drivers[id])],
              ["Pace", String(ratings.pace)],
              ["Consistency", String(ratings.consistency)],
              ["Tires", String(ratings.tireManagement)],
              ["Wet", String(ratings.wetWeather)],
              ["Feedback", String(ratings.feedback)],
              [
                "Status",
                contract.status === "number-one" ? "Number one" : "Equal",
              ],
              ["Contract", seasons(contract.seasonsLeft)],
            ]}
          />
        );
      }),
    },
    practice: {
      title: "The pit crew",
      text: "Practice happens in a pit box marked out in the car park. Skilled crews are quicker and make fewer mistakes.",
      body: (
        <Rows
          rows={[
            ["Skill", String(team.staff.pitCrew)],
            ["Mood", mood(save.morale.pitCrew)],
          ]}
        />
      ),
    },
  };

  return (
    <CampusLayout
      teamName={team.name}
      balance={save.balance}
      racesFunded={funded}
      listLabel="Campus"
      items={DEPARTMENTS}
      aside={aside}
      mapTitle={`Next: ${race.grandPrix}`}
      mapText={`${race.circuit}, ${raceDate}, ${race.laps} laps. Race day is still being built, but you can look around your campus.`}
      renderBuilding={(id) => places[id]}
    />
  );
}
