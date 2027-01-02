"use client";

import { useMemo, type ReactNode } from "react";
import type { Offers } from "@/game/offers";
import type { Choices } from "@/sim/types";
import { formatMoney } from "@/game/money";
import { createOffers } from "@/game/offers";
import {
  budget,
  choose,
  chosen,
  isComplete,
  newTeamCost,
  shortfall,
  type Budget,
  type Opening,
} from "@/game/opening";
import { buildingById, type BuildingId } from "../campus/buildings";
import type { Sky } from "../campus/backdrop";
import { CampusLayout, type DockItem } from "../campus/campus-layout";
import { leaveBuilding } from "../campus/use-building";
import styles from "../game.module.css";
import { RestartButton } from "./restart-button";
import {
  DirectorStep,
  DriverStep,
  EngineStep,
  SponsorStep,
  type StepProps,
} from "./steps";

const STEPS = [
  {
    building: "hq",
    task: "Sign a primary sponsor",
    help: "They pay you after every race. Miss the target and they leave when the deal ends, which hurts your reputation.",
    Step: SponsorStep,
  },
  {
    building: "development",
    task: "Pick an engine supplier",
    help: "You pay for the whole season now. Power counts most on long straights; reliability gets you to the flag.",
    Step: EngineStep,
  },
  {
    building: "staff",
    task: "Hire a technical director",
    help: "They design your first car and lead every upgrade after it.",
    Step: DirectorStep,
  },
  {
    building: "drivers",
    task: "Sign two drivers",
    help: "Pick any two of these ten.",
    Step: DriverStep,
  },
] as const;

/** The jobs before a season, each in its own building, and what they cost. */
export function SigningChecklist({
  teamName,
  choices,
  offers,
  season,
  now,
  shortBy,
  budget: { lines, balance, racesFunded },
  costPerRace,
  research,
  help: otherHelp,
  label,
  welcome,
  onChoose,
  onStart,
  sky = "dusk",
  levels,
  corner,
}: Pick<
  StepProps,
  "choices" | "offers" | "season" | "now" | "shortBy" | "onChoose"
> & {
  teamName: string;
  budget: Budget;
  costPerRace: number;
  research?: number;
  /** Text for some jobs, in place of the usual one. */
  help?: Partial<Record<BuildingId, string>>;
  label: string;
  welcome: { title: string; text: string };
  onStart: () => void;
  sky?: Sky;
  /** How far each building has been built up. */
  levels?: Partial<Record<BuildingId, number>>;
  corner: ReactNode;
}) {
  const picks = chosen(choices, offers);
  const signed = picks.drivers.flatMap((o) => (o ? [o.driver.name] : []));
  const progress = [
    { done: Boolean(picks.sponsor), pick: picks.sponsor?.id },
    { done: Boolean(picks.engine), pick: picks.engine?.supplier },
    { done: Boolean(picks.director), pick: picks.director?.name },
    { done: signed.length === 2, pick: signed.join(", ") },
  ];
  const items = STEPS.map(({ building, task }, i): DockItem => ({
    building,
    title: task,
    detail: progress[i].pick || buildingById(building).name,
    done: progress[i].done,
  }));

  const broke = balance < 0 || racesFunded < 1;
  const start = isComplete(choices, offers) && (
    <div className={styles.actions}>
      {broke && (
        <p className={styles.short}>
          {balance < 0
            ? `You are ${formatMoney(-balance)} over budget.`
            : "You cannot pay for the first race."}{" "}
          Swap something for a cheaper option.
        </p>
      )}
      <button
        type="button"
        className={styles.primary}
        disabled={broke}
        onClick={() => {
          leaveBuilding();
          onStart();
          window.scrollTo({ top: 0 });
        }}
      >
        Start the season
      </button>
    </div>
  );

  const renderBuilding = (id: BuildingId) => {
    const index = STEPS.findIndex((s) => s.building === id);
    if (index < 0) {
      return {
        title: "The pit crew",
        text: now
          ? "Your crew stays with you. There is nothing to sign here before the season starts."
          : "Your crew practices in a pit box marked out in the car park. There is nothing to sign here before the season starts.",
        body: null,
      };
    }
    const { task, help, Step } = STEPS[index];
    const next = progress.findIndex((p, i) => !p.done && i !== index);
    return {
      title: task,
      text: otherHelp?.[id] ?? help,
      body: (
        <>
          <Step
            choices={choices}
            offers={offers}
            season={season}
            now={now}
            shortBy={shortBy}
            onChoose={onChoose}
          />
          {start ||
            (progress[index].done && (
              <div className={styles.actions}>
                <a href={`#${STEPS[next].building}`} className={styles.primary}>
                  Next: {STEPS[next].task}
                </a>
              </div>
            ))}
        </>
      ),
    };
  };

  return (
    <CampusLayout
      teamName={teamName}
      balance={balance}
      racesFunded={racesFunded}
      research={research}
      dockLabel={label}
      items={items}
      mapTitle={start ? "Your team is ready" : welcome.title}
      mapText={
        start
          ? "Everyone is signed. You can still change your mind until the season starts."
          : welcome.text
      }
      sky={sky}
      levels={levels}
      renderBuilding={renderBuilding}
      mapExtra={
        <>
          {start}
          <section className={styles.ledger} aria-label="Budget">
            <dl>
              {lines.map((line) => (
                <div key={line.label}>
                  <dt>{line.label}</dt>
                  <dd>{formatMoney(line.amount)}</dd>
                </div>
              ))}
            </dl>
            <p>
              Running the team costs {formatMoney(costPerRace)} a race. The
              estimate leaves out prize money and new sponsors.
            </p>
          </section>
        </>
      }
      corner={corner}
    />
  );
}

export function Checklist({
  opening,
  onChange,
  onStart,
  onRestart,
}: {
  opening: Opening;
  onChange: (opening: Opening) => void;
  onStart: () => void;
  onRestart: () => void;
}) {
  const offers: Offers = useMemo(
    () => createOffers(opening.seed),
    [opening.seed],
  );
  return (
    <SigningChecklist
      teamName={opening.teamName}
      choices={opening}
      offers={offers}
      season={2026}
      shortBy={(change: Partial<Choices>) => shortfall(opening, change, offers)}
      budget={budget(opening, offers)}
      costPerRace={newTeamCost()}
      label="Pre-season checklist"
      welcome={{
        title: "Welcome to your campus",
        text: "Four jobs to do before the first race, each in its own building. Pick a building to go in.",
      }}
      onChoose={(change) => onChange(choose(opening, change, offers))}
      onStart={onStart}
      corner={<RestartButton onRestart={onRestart} />}
    />
  );
}
