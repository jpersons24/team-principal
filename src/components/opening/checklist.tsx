"use client";

import { useMemo } from "react";
import { RUNNING_COST_PER_RACE } from "@/data/economy";
import { formatMoney } from "@/game/money";
import { createOffers } from "@/game/offers";
import {
  budget,
  choose,
  chosen,
  isComplete,
  type Opening,
} from "@/game/opening";
import { buildingById, type BuildingId } from "../campus/buildings";
import { CampusLayout, type DockItem } from "../campus/campus-layout";
import { leaveBuilding } from "../campus/use-building";
import styles from "../game.module.css";
import { RestartButton } from "./restart-button";
import { DirectorStep, DriverStep, EngineStep, SponsorStep } from "./steps";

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
    help: "Each seat has its own five candidates.",
    Step: DriverStep,
  },
] as const;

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
  const offers = useMemo(() => createOffers(opening.seed), [opening.seed]);
  const picks = chosen(opening, offers);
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

  const { lines, balance, racesFunded } = budget(opening, offers);
  const start = isComplete(opening, offers) && (
    <div className={styles.actions}>
      {racesFunded < 1 && (
        <p className={styles.short}>
          You cannot pay for the first race. Swap something for a cheaper
          option.
        </p>
      )}
      <button
        type="button"
        className={styles.primary}
        disabled={racesFunded < 1}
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
        text: "Your crew practices in a pit box marked out in the car park. There is nothing to sign here before the season starts.",
        body: null,
      };
    }
    const { task, help, Step } = STEPS[index];
    const next = progress.findIndex((p, i) => !p.done && i !== index);
    return {
      title: task,
      text: help,
      body: (
        <>
          <Step
            opening={opening}
            offers={offers}
            onChoose={(change) => onChange(choose(opening, change, offers))}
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
      teamName={opening.teamName}
      balance={balance}
      racesFunded={racesFunded}
      dockLabel="Pre-season checklist"
      items={items}
      mapTitle={start ? "Your team is ready" : "Welcome to your campus"}
      mapText={
        start
          ? "Everyone is signed. You can still change your mind until the season starts."
          : "Four jobs to do before the first race, each in its own building. Pick a building to go in."
      }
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
              Running the team costs {formatMoney(RUNNING_COST_PER_RACE)} a
              race. The estimate leaves out prize money and new sponsors.
            </p>
          </section>
        </>
      }
      corner={<RestartButton onRestart={onRestart} />}
    />
  );
}
