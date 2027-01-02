"use client";

import { useMemo, useState, type ReactNode } from "react";
import { DRIVER_TYPES, DRIVER_POOL_TYPES } from "@/data/economy";
import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import { moodFor, moodMeans } from "@/game/mood";
import {
  costPerRace,
  directorBoost,
  trainedConsistency,
} from "@/game/facilities";
import {
  LEARNED_RATINGS,
  outlook,
  overall,
  RATING_NAMES,
} from "@/game/driver-form";
import { racesFunded } from "@/game/opening";
import { championship, racesToGo } from "@/game/settle";
import { openMessage } from "@/game/events";
import { needsRescue } from "@/game/rescue";
import { sponsorTalks } from "@/game/sponsors";
import type {
  CarPart,
  Driver,
  DriverForm,
  FacilityId,
  LearnedRating,
  MoraleChange,
  MoraleGroup,
  Rating,
  RescueTerms,
  SaveGame,
  StaffRole,
  TrainedRating,
} from "@/sim/types";
import styles from "../game.module.css";
import { MoneyLines } from "../money-lines";
import { MoraleReasons } from "../morale-changes";
import { Ratings } from "../opening/option-card";
import { ratingList } from "../opening/steps";
import { skyAfter } from "./backdrop";
import { FACILITY_IN, levelsOf, type BuildingId } from "./buildings";
import { CampusLayout, DEPARTMENTS } from "./campus-layout";
import { CarBlueprint } from "./car-blueprint";
import { FacilityPanel, facilityStatus } from "./facility-panel";
import { longDate, NextRace, RaceArt } from "./next-race";
import { partName, PartsPanel } from "./parts-panel";
import { SeasonArt, SeasonReview } from "./season-review";
import { Schedule } from "./schedule";
import { ordinal } from "../ordinal";
import { signed } from "../rating-changes";
import { DriverSwap } from "./driver-swap";
import { Inbox, InboxNews } from "./inbox";
import { RescueDeal, RescueStatus } from "./rescue-deal";
import { CrewTraining, StaffPanel } from "./staff-panel";
import { SponsorNews, SponsorPanel } from "./sponsor-panel";
import { TrainingPanel } from "./training-panel";
import { Standings } from "../standings";
import { Helmet, Portrait } from "../ui/art";
import { Card, Figures, MoodFace, ProfileCard } from "../ui/pieces";
import { BalanceChart } from "./balance-chart";
import { WinterWarning } from "./winter-warning";

/** A mood as it is shown in a building. */
interface MoodInfo {
  label: string;
  score: Rating;
  /** What it does now, or null if it does nothing. */
  effect: string | null;
  /** What the last race did to it. */
  change?: MoraleChange;
}

/** A score with a bar, what it says about how people feel, and why. */
function MoodMeter({ label, score, effect, change }: MoodInfo) {
  const { word, meaning } = moodFor(score);
  return (
    <div className={styles.mood} data-low={score < 40 || undefined}>
      <div className={styles.moodHead}>
        <MoodFace score={score} />
        <div>
          <Ratings items={[[label, score]]} />
          <p>
            <strong>{word}.</strong> {meaning} {effect}
          </p>
        </div>
      </div>
      {change && (
        <div className={styles.lastMood}>
          <h4>
            After the last race:{" "}
            {change.by === 0 ? "no change" : signed(change.by)}
          </h4>
          <MoraleReasons change={change} />
        </div>
      )}
    </div>
  );
}

function Rows({
  title,
  art,
  role,
  score,
  scoreLabel,
  ratings,
  rows = [],
  mood,
  children,
}: {
  title?: string;
  /** A picture of the person this is about. */
  art?: ReactNode;
  /** What they do, and how good they are at it overall. */
  role?: string;
  score?: number;
  scoreLabel?: string;
  ratings?: [string, number][];
  rows?: [string, string][];
  mood?: MoodInfo;
  children?: ReactNode;
}) {
  const body = (
    <>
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
      {mood && <MoodMeter {...mood} />}
      {children}
    </>
  );
  return (
    <div className={styles.rows}>
      {art && title ? (
        <ProfileCard
          art={art}
          title={title}
          role={role}
          score={score}
          scoreLabel={scoreLabel}
        >
          {body}
        </ProfileCard>
      ) : (
        <Card title={title}>{body}</Card>
      )}
    </div>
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

type HqPage = "money" | "inbox" | "sponsors" | "standings" | "schedule";

const HQ_PAGES: Record<HqPage, { tab: string; title: string; text: string }> = {
  money: {
    tab: "Money",
    title: "Money",
    text: "After the last race, your championship place pays out. That and your savings have to cover next season. If they cannot, your team is over.",
  },
  inbox: {
    tab: "Inbox",
    title: "Your inbox",
    text: "People write to you between races. What you answer has a price, one way or another.",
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
    text: "Every race of the season, and how you did so far.",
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

type CarPage = "car" | "parts" | "workshop";

const CAR_PAGES: Record<CarPage, { tab: string; title: string; text: string }> =
  {
    car: {
      tab: "Car",
      title: "The car",
      text: "Rivals improve their cars all season. New parts and a better workshop let you do the same.",
    },
    parts: {
      tab: "Parts",
      title: "Car parts",
      text: "Spend research points and money to make the car better. The better it is, the less there is left to find.",
    },
    workshop: {
      tab: "Workshop",
      title: "The workshop",
      text: "A better workshop develops parts faster, bigger and with fewer failures.",
    },
  };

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
  onDevelop,
  onSign,
  onHire,
  onTrainCrew,
  onSwap,
  onRescue,
  onAnswer,
  onContinue,
  start,
  corner,
}: {
  save: SaveGame;
  onUpgrade: (id: FacilityId) => void;
  onTrain: (driverId: string, rating: TrainedRating) => void;
  onDevelop: (part: CarPart, rushed: boolean) => void;
  onHire: (role: StaffRole, name: string) => void;
  onTrainCrew: () => void;
  onSwap: (oldId: string, newId: string) => void;
  onRescue: (kind: RescueTerms["kind"]) => void;
  /** Answers the message that waits in the inbox. */
  onAnswer: (choice: number) => void;
  /** Leaves the finished season behind. */
  onContinue: () => void;
  onSign: (talksId: string, offerId: string) => void;
  /** The way to the next race. */
  start: ReactNode;
  corner: ReactNode;
}) {
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  const [hqPage, setHqPage] = useState<HqPage>("money");
  const [carPage, setCarPage] = useState<CarPage>("car");
  const [driverPage, setDriverPage] = useState<DriverPage>("drivers");
  const toGo = racesToGo(save);
  const race = CALENDAR_2026.at(save.racesCompleted);
  const last = save.races.at(-1);
  const table = useMemo(() => championship(save), [save]);
  const funded = useMemo(
    () => racesFunded(save.balance, save.sponsors, toGo, costPerRace(save)),
    [save, toGo],
  );
  const talks = useMemo(() => sponsorTalks(save), [save]);
  const { simulator } = save.facilities;
  const boost = directorBoost(save.technicalDirector.skill);
  const facility = (id: FacilityId) => (
    <FacilityPanel id={id} save={save} onUpgrade={onUpgrade} />
  );
  const mood = (
    group: MoraleGroup,
    label = "Mood",
    driverId?: string,
  ): MoodInfo => {
    const score =
      group === "driver" ? save.morale.drivers[driverId!] : save.morale[group];
    return {
      label,
      score,
      effect: moodMeans(group, score),
      change: last?.moraleChanges?.find(
        (c) => c.group === group && c.driverId === driverId,
      ),
    };
  };
  const { drivers: driverMoods, raceTeam, office } = save.morale;
  const moods: Partial<Record<BuildingId, Rating[]>> = {
    development: [save.morale.development],
    staff: [raceTeam, office],
    drivers: team.driverIds.map((id) => driverMoods[id]),
    practice: [save.morale.pitCrew],
  };

  const money = (
    <>
      <div className={styles.rows}>
        <Card title="Budget">
          <Figures
            items={[
              {
                label: "Balance",
                value: formatMoney(save.balance),
                low: save.balance < 0,
              },
              ...(toGo > 0
                ? [
                    {
                      label: "Money lasts",
                      value: `${funded} of the ${toGo} races left`,
                      low: funded < Math.min(10, toGo),
                    },
                  ]
                : []),
              {
                label: "Running costs",
                value: `${formatMoney(costPerRace(save))} a race`,
              },
              { label: "Reputation", value: save.reputation },
            ]}
          />
          <BalanceChart save={save} />
        </Card>
      </div>
      {needsRescue(save) && (
        <p className={styles.debt}>
          You are in debt. Before you can race again, an investor has to step
          in. <a href="#campus">See their offers</a>
        </p>
      )}
      {save.rescue && <RescueStatus save={save} rescue={save.rescue} />}
      <WinterWarning save={save} />
      {last && (
        <div className={styles.rows}>
          <Card title="Money from the last race">
            <MoneyLines
              money={last.money}
              balance={last.balance}
              now={save.balance}
            />
          </Card>
        </div>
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
          {hqPage === "standings" && (
            <>
              <Standings save={save} table={table} />
              {save.history.length > 0 && (
                <Rows
                  title="Past seasons"
                  rows={save.history.map(({ season, place, points }) => [
                    String(season),
                    `${ordinal(place)}, ${points} ${points === 1 ? "point" : "points"}`,
                  ])}
                />
              )}
            </>
          )}
          {hqPage === "schedule" && <Schedule save={save} />}
          {hqPage === "money" && money}
          {hqPage === "inbox" && <Inbox save={save} onAnswer={onAnswer} />}
          {hqPage === "sponsors" && (
            <SponsorPanel save={save} talks={talks} onSign={onSign} />
          )}
        </>
      ),
    },
    development: {
      title: CAR_PAGES[carPage].title,
      text: CAR_PAGES[carPage].text,
      body: (
        <>
          <Tabs
            label="Development building pages"
            pages={(Object.keys(CAR_PAGES) as CarPage[]).map((page) => [
              page,
              CAR_PAGES[page].tab,
            ])}
            value={carPage}
            onChange={setCarPage}
          />
          {carPage === "car" && (
            <Rows
              ratings={[
                ["Aero", Math.round(team.car.aero)],
                ["Engine", Math.round(team.car.engine)],
                ["Reliability", Math.round(team.car.reliability)],
              ]}
              rows={[
                ["Engine supplier", team.engineSupplier],
                [
                  "Parts under way",
                  save.partBuilds
                    .map(({ part }) => partName(part))
                    .join(" and ") || "None",
                ],
              ]}
              mood={mood("development", "Workshop mood")}
            />
          )}
          {carPage === "parts" && (
            <>
              <CarBlueprint save={save} />
              <PartsPanel save={save} onDevelop={onDevelop} />
            </>
          )}
          {carPage === "workshop" && facility("development")}
        </>
      ),
    },
    staff: {
      title: "Your people",
      text: "You start with a basic crew. Better people cost more, and bring more.",
      body: (
        <>
          <Rows
            art={<Portrait name={save.technicalDirector.name} />}
            title={save.technicalDirector.name}
            role="Technical director"
            score={save.technicalDirector.skill}
            scoreLabel="Skill"
            rows={[
              ["Temperament", save.technicalDirector.temperament],
              [
                "Research",
                `+${Math.round(boost * 100)}% points from every race`,
              ],
              [
                "Experience",
                `${Math.round((save.technicalDirector.experience ?? 0) * 100)}% of the way to ${save.technicalDirector.skill + 1}`,
              ],
            ]}
          />
          <StaffPanel
            save={save}
            roles={["strategist", "engineer-1", "engineer-2"]}
            onHire={onHire}
          />
          <Rows title="Race team" mood={mood("raceTeam")} />
          <Rows title="Office" mood={mood("office")} />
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
                  art={<Helmet id={id} />}
                  role={DRIVER_TYPES[DRIVER_POOL_TYPES[id]].label}
                  score={Math.round(overall(driver.ratings))}
                  ratings={ratingList({
                    ...driver.ratings,
                    consistency: trainedConsistency(
                      driver.ratings.consistency,
                      simulator,
                    ),
                  })}
                  rows={[
                    [
                      "Status",
                      contract.status === "number-one" ? "Number one" : "Equal",
                    ],
                    ["Contract", seasons(contract.seasonsLeft)],
                    ...formRows(driver, save.driverForm[id]),
                  ]}
                  mood={mood("driver", "Mood", id)}
                >
                  <DriverSwap save={save} driverId={id} onSwap={onSwap} />
                </Rows>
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
          <StaffPanel save={save} roles={["pit-crew"]} onHire={onHire} />
          <Rows title="How they feel" mood={mood("pitCrew")} />
          <CrewTraining save={save} onTrain={onTrainCrew} />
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
        const id = FACILITY_IN[item.building];
        if (id === "development" && save.partBuilds.length > 0) {
          const [{ part, racesLeft }] = save.partBuilds;
          return {
            ...item,
            detail: `${partName(part)} ready in ${racesLeft} ${racesLeft === 1 ? "race" : "races"}`,
          };
        }
        if (id) return { ...item, detail: facilityStatus(save, id) };
        if (item.building !== "hq") return item;
        if (openMessage(save)) return { ...item, detail: "New message" };
        return talks.length > 0
          ? { ...item, detail: "Sponsor offers waiting" }
          : item;
      })}
      research={save.research}
      sky={skyAfter(save.racesCompleted)}
      levels={levelsOf(save)}
      moods={moods}
      trackId={race?.id}
      building={(Object.keys(FACILITY_IN) as BuildingId[]).filter((place) =>
        save.builds.some((b) => b.facility === FACILITY_IN[place]),
      )}
      mapTitle={
        race
          ? `Next Race: ${race.grandPrix}`
          : `The ${save.season} season is over`
      }
      mapText={
        race &&
        `Race ${save.racesCompleted + 1} of ${CALENDAR_2026.length} | ${longDate(race.date, save.season)}`
      }
      mapArt={
        race ? (
          <RaceArt save={save} />
        ) : (
          <SeasonArt place={table.place} teams={table.teams.length} />
        )
      }
      mapExtra={
        race ? (
          <>
            {needsRescue(save) ? (
              <RescueDeal save={save} onAccept={onRescue} />
            ) : (
              start
            )}
            <NextRace
              save={save}
              place={table.place}
              news={
                <>
                  <InboxNews save={save} onOpen={() => setHqPage("inbox")} />
                  <SponsorNews
                    talks={talks}
                    onOpen={() => setHqPage("sponsors")}
                  />
                </>
              }
            />
          </>
        ) : (
          <>
            <SeasonReview save={save} table={table} onContinue={onContinue} />
            {save.rescue && <RescueStatus save={save} rescue={save.rescue} />}
          </>
        )
      }
      corner={corner}
      renderBuilding={(id) => places[id]}
    />
  );
}
