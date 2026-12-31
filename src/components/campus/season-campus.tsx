"use client";

import { useMemo, useState, type ReactNode } from "react";
import { DRIVER_TYPES, DRIVER_POOL_TYPES } from "@/data/economy";
import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import { moodFor } from "@/game/mood";
import {
  costPerRace,
  directorBoost,
  practicedCrew,
  trainedConsistency,
  trainedEngineer,
} from "@/game/facilities";
import { LEARNED_RATINGS, outlook, RATING_NAMES } from "@/game/driver-form";
import { racesFunded } from "@/game/opening";
import { championship, racesToGo } from "@/game/settle";
import { sponsorTalks } from "@/game/sponsors";
import type {
  Driver,
  DriverForm,
  FacilityId,
  LearnedRating,
  Rating,
  SaveGame,
  TrainedRating,
} from "@/sim/types";
import styles from "../game.module.css";
import { MoneyLines } from "../money-lines";
import { Ratings } from "../opening/option-card";
import { ratingList } from "../opening/steps";
import type { BuildingId } from "./buildings";
import { CampusLayout, DEPARTMENTS } from "./campus-layout";
import { FacilityPanel, facilityStatus } from "./facility-panel";
import { NextRace } from "./next-race";
import { Schedule } from "./schedule";
import { ordinal } from "../ordinal";
import { signed } from "../rating-changes";
import { SponsorNews, SponsorPanel } from "./sponsor-panel";
import { TrainingPanel } from "./training-panel";
import { Standings } from "../standings";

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

/** Buttons that switch between the pages of a building. */
function Tabs<T extends string>({
  label,
  pages,
  value,
  onChange,
}: {
  label: string;
  pages: [T, string][];
  value: T;
  onChange: (page: T) => void;
}) {
  return (
    <div className={styles.tabs} role="group" aria-label={label}>
      {pages.map(([page, name]) => (
        <button
          key={page}
          type="button"
          aria-pressed={page === value}
          onClick={() => onChange(page)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

type HqPage = "money" | "sponsors" | "standings" | "schedule";

const HQ_PAGES: Record<HqPage, { tab: string; title: string; text: string }> = {
  money: {
    tab: "Money",
    title: "Money",
    text: "Your financiers leave after the last race. By then, sponsors and results have to pay for everything.",
  },
  sponsors: {
    tab: "Sponsors",
    title: "Your sponsors",
    text: "Good results bring better offers. Missing a sponsor’s target hurts your reputation, which lowers the pay in later offers.",
  },
  standings: {
    tab: "Standings",
    title: "Championship standings",
    text: "The first ten in a race score points. Both drivers score for the team.",
  },
  schedule: {
    tab: "Schedule",
    title: "Race schedule",
    text: "Every race of the 2026 season, and how you did so far.",
  },
};

/** How a driver's ratings have moved, and where they are heading. */
function formRows(driver: Driver, form: DriverForm): [string, string][] {
  const list = (ratings: LearnedRating[]) => {
    const text = ratings.map((rating) => RATING_NAMES[rating]).join(", ");
    return text[0].toUpperCase() + text.slice(1);
  };
  const changed = LEARNED_RATINGS.filter((rating) => form.change[rating] !== 0);
  const { improving, slipping } = outlook(driver, form);
  const rows: [string, string][] = [
    [
      "This season",
      changed
        .map(
          (rating) => `${signed(form.change[rating])} ${RATING_NAMES[rating]}`,
        )
        .join(", ") || "No rating changes yet",
    ],
  ];
  if (improving.length > 0) rows.push(["Close to improving", list(improving)]);
  if (slipping.length > 0) rows.push(["Close to slipping", list(slipping)]);
  return rows;
}

type DriverPage = "drivers" | "training" | "simulator";

const DRIVER_PAGES: Record<
  DriverPage,
  { tab: string; title: string; text: string }
> = {
  drivers: {
    tab: "Drivers",
    title: "Your drivers",
    text: "Good races raise a driver’s ratings a point at a time, and bad ones lower them.",
  },
  training: {
    tab: "Training",
    title: "Driver training",
    text: "Each driver can work on one rating at a time, between races.",
  },
  simulator: {
    tab: "Simulator",
    title: "The simulator",
    text: "Practice in the simulator means fewer mistakes, and a car that is set up right.",
  },
};

const seasons = (count: number) =>
  count === 1 ? "This season" : `${count} seasons`;

export function SeasonCampus({
  save,
  onUpgrade,
  onTrain,
  onSign,
  start,
  corner,
}: {
  save: SaveGame;
  onUpgrade: (id: FacilityId) => void;
  onTrain: (driverId: string, rating: TrainedRating) => void;
  onSign: (talksId: string, offerId: string) => void;
  /** The way to the next race. */
  start: ReactNode;
  corner: ReactNode;
}) {
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  const [hqPage, setHqPage] = useState<HqPage>("money");
  const [driverPage, setDriverPage] = useState<DriverPage>("drivers");
  const toGo = racesToGo(save);
  const race = CALENDAR_2026.at(save.racesCompleted);
  const last = save.races.at(-1);
  const table = useMemo(() => championship(save), [save]);
  const funded = useMemo(
    () =>
      racesFunded(
        save.balance,
        save.sponsors,
        toGo,
        costPerRace(save.facilities),
      ),
    [save, toGo],
  );
  const talks = useMemo(() => sponsorTalks(save), [save]);
  const { simulator, practice } = save.facilities;
  const boost = directorBoost(save.technicalDirector.skill);
  const facility = (id: FacilityId) => (
    <FacilityPanel id={id} save={save} onUpgrade={onUpgrade} />
  );
  /** Where each facility is, for the dock and the cranes on the map. */
  const sites: Partial<Record<BuildingId, FacilityId>> = {
    development: "development",
    drivers: "simulator",
    practice: "practice",
  };

  const money = (
    <>
      <Rows
        title="Budget"
        rows={[
          ["Balance", formatMoney(save.balance)],
          ...(toGo > 0
            ? [
                ["Money lasts", `${funded} of the ${toGo} races left`] as [
                  string,
                  string,
                ],
              ]
            : []),
          [
            "Running costs",
            `${formatMoney(costPerRace(save.facilities))} a race`,
          ],
          ["Reputation", String(save.reputation)],
        ]}
      />
      {save.balance < 0 && toGo > 0 && (
        <p className={styles.debt}>
          You are in debt. Your financiers will cover it, but only until the
          last race.
        </p>
      )}
      {last && (
        <section className={styles.rows}>
          <h3>Money from the last race</h3>
          <MoneyLines
            money={last.money}
            balance={last.balance}
            now={save.balance}
          />
        </section>
      )}
    </>
  );

  const places: Record<
    BuildingId,
    { title: string; text: string; body: ReactNode }
  > = {
    hq: {
      title: HQ_PAGES[hqPage].title,
      text: HQ_PAGES[hqPage].text,
      body: (
        <>
          <Tabs
            label="HQ pages"
            pages={(Object.keys(HQ_PAGES) as HqPage[]).map((page) => [
              page,
              HQ_PAGES[page].tab,
            ])}
            value={hqPage}
            onChange={setHqPage}
          />
          {hqPage === "standings" && <Standings save={save} table={table} />}
          {hqPage === "schedule" && <Schedule save={save} />}
          {hqPage === "money" && money}
          {hqPage === "sponsors" && (
            <SponsorPanel save={save} talks={talks} onSign={onSign} />
          )}
        </>
      ),
    },
    development: {
      title: "The car",
      text: "Rivals improve their cars all season. A better workshop lets you do the same.",
      body: (
        <>
          <Rows
            ratings={[
              ["Aero", Math.round(team.car.aero)],
              ["Engine", team.car.engine],
              ["Reliability", team.car.reliability],
            ]}
            rows={[["Engine supplier", team.engineSupplier]]}
            mood={["Workshop mood", save.morale.development]}
          />
          {facility("development")}
        </>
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
            rows={[
              ["Temperament", save.technicalDirector.temperament],
              [
                "Research",
                `+${Math.round(boost * 100)}% points from every race`,
              ],
            ]}
          />
          <Rows
            title="Race team"
            ratings={[
              ["Strategist", team.staff.strategist],
              [
                "Race engineer 1",
                trainedEngineer(team.staff.raceEngineers[0], simulator),
              ],
              [
                "Race engineer 2",
                trainedEngineer(team.staff.raceEngineers[1], simulator),
              ],
            ]}
            mood={["Mood", save.morale.raceTeam]}
          />
          <Rows title="Office" mood={["Mood", save.morale.office]} />
        </>
      ),
    },
    drivers: {
      title: DRIVER_PAGES[driverPage].title,
      text: DRIVER_PAGES[driverPage].text,
      body: (
        <>
          <Tabs
            label="Driver building pages"
            pages={(Object.keys(DRIVER_PAGES) as DriverPage[]).map((page) => [
              page,
              DRIVER_PAGES[page].tab,
            ])}
            value={driverPage}
            onChange={setDriverPage}
          />
          {driverPage === "drivers" &&
            team.driverIds.map((id) => {
              const driver = save.drivers.find((d) => d.id === id)!;
              const contract = save.driverContracts[id];
              return (
                <Rows
                  key={id}
                  title={driver.name}
                  ratings={ratingList({
                    ...driver.ratings,
                    consistency: trainedConsistency(
                      driver.ratings.consistency,
                      simulator,
                    ),
                  })}
                  rows={[
                    ["Signed as", DRIVER_TYPES[DRIVER_POOL_TYPES[id]].label],
                    [
                      "Status",
                      contract.status === "number-one" ? "Number one" : "Equal",
                    ],
                    ["Contract", seasons(contract.seasonsLeft)],
                    ...formRows(driver, save.driverForm[id]),
                  ]}
                  mood={["Mood", save.morale.drivers[id]]}
                />
              );
            })}
          {driverPage === "training" && (
            <TrainingPanel
              drivers={team.driverIds.map((id) =>
                save.drivers.find((d) => d.id === id)!,
              )}
              save={save}
              onTrain={onTrain}
            />
          )}
          {driverPage === "simulator" && facility("simulator")}
        </>
      ),
    },
    practice: {
      title: "The pit crew",
      text: "Skilled crews are quicker and make fewer mistakes.",
      body: (
        <>
          <Rows
            ratings={[["Skill", practicedCrew(team.staff.pitCrew, practice)]]}
            mood={["Mood", save.morale.pitCrew]}
          />
          {facility("practice")}
        </>
      ),
    },
  };

  return (
    <CampusLayout
      teamName={team.name}
      balance={save.balance}
      racesFunded={funded}
      racesToGo={toGo}
      dockLabel="Campus"
      items={DEPARTMENTS.map((item) => {
        const id = sites[item.building];
        if (id) return { ...item, detail: facilityStatus(save, id) };
        return item.building === "hq" && talks.length > 0
          ? { ...item, detail: "Sponsor offers waiting" }
          : item;
      })}
      research={save.research}
      building={(Object.keys(sites) as BuildingId[]).filter((place) =>
        save.builds.some((b) => b.facility === sites[place]),
      )}
      mapTitle={race ? `Next Race: ${race.grandPrix}` : "The season is over"}
      mapText={
        race
          ? undefined
          : `Your team finished ${ordinal(table.place)} of ${table.teams.length} with ${table.teams[table.place - 1].points} points. Next season is still being built, so this is as far as the game goes for now.`
      }
      mapExtra={
        <>
          <NextRace
            save={save}
            place={table.place}
            sponsors={
              <SponsorNews talks={talks} onOpen={() => setHqPage("sponsors")} />
            }
          />
          {start}
        </>
      }
      corner={corner}
      renderBuilding={(id) => places[id]}
    />
  );
}
