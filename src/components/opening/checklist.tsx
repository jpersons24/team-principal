"use client";

import { useMemo, useRef, useState } from "react";
import { RUNNING_COST_PER_RACE } from "@/data/economy";
import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import { createOffers } from "@/game/offers";
import {
  budget,
  choose,
  chosen,
  isComplete,
  type Opening,
} from "@/game/opening";
import styles from "./opening.module.css";
import { RestartButton } from "./restart-button";
import { DirectorStep, DriverStep, EngineStep, SponsorStep } from "./steps";

const STEPS = [
  {
    building: "HQ",
    task: "Sign a primary sponsor",
    help: "They pay you after every race. Miss the renewal target and they walk away when the deal ends.",
    Step: SponsorStep,
  },
  {
    building: "Development building",
    task: "Pick an engine supplier",
    help: "You pay for the whole season now. Power counts most on long straights; reliability gets you to the flag.",
    Step: EngineStep,
  },
  {
    building: "Staff building",
    task: "Hire a technical director",
    help: "They design your first car and lead every upgrade after it.",
    Step: DirectorStep,
  },
  {
    building: "Driver building",
    task: "Sign two drivers",
    help: "Each seat has its own five candidates.",
    Step: DriverStep,
  },
];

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

  const firstOpen = progress.findIndex((p) => !p.done);
  const [current, setCurrent] = useState(Math.max(0, firstOpen));
  const heading = useRef<HTMLHeadingElement>(null);
  const { building, task, help, Step } = STEPS[current];
  const { lines, balance, racesFunded } = budget(opening, offers);
  const complete = isComplete(opening, offers);
  const next = progress.findIndex((p, i) => !p.done && i !== current);

  const goTo = (step: number) => {
    setCurrent(step);
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  };

  return (
    <div className={styles.shell}>
      <header className={styles.bar}>
        <h1>{opening.teamName}</h1>
        <dl aria-live="polite">
          <div>
            <dt>Balance</dt>
            <dd>{formatMoney(balance)}</dd>
          </div>
          <div data-low={racesFunded < 10 || undefined}>
            <dt>Money lasts</dt>
            <dd>
              {racesFunded} of {CALENDAR_2026.length} races
            </dd>
          </div>
        </dl>
      </header>

      <div className={styles.columns}>
        <aside className={styles.side}>
          <nav aria-label="Pre-season checklist">
            <ol>
              {STEPS.map((step, i) => (
                <li key={step.building}>
                  <button
                    type="button"
                    aria-current={i === current ? "step" : undefined}
                    onClick={() => goTo(i)}
                  >
                    <span
                      className={styles.check}
                      data-done={progress[i].done || undefined}
                      aria-hidden
                    >
                      {progress[i].done && "✓"}
                    </span>
                    <span>
                      <strong>{step.task}</strong>
                      <span>{progress[i].pick || step.building}</span>
                    </span>
                    {progress[i].done && (
                      <span className={styles.hidden}>Done</span>
                    )}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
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
          <RestartButton onRestart={onRestart} />
        </aside>

        <main className={styles.panel}>
          <p className={styles.building}>{building}</p>
          <h2 ref={heading} tabIndex={-1}>
            {task}
          </h2>
          <p className={styles.help}>{help}</p>
          <Step
            opening={opening}
            offers={offers}
            onChoose={(change) => onChange(choose(opening, change, offers))}
          />
          <div className={styles.actions}>
            {complete && racesFunded < 1 && (
              <p className={styles.short}>
                You cannot pay for the first race. Swap something for a cheaper
                option.
              </p>
            )}
            {complete ? (
              <button
                type="button"
                className={styles.primary}
                disabled={racesFunded < 1}
                onClick={() => {
                  onStart();
                  window.scrollTo({ top: 0 });
                }}
              >
                Start the season
              </button>
            ) : (
              <button
                type="button"
                className={styles.primary}
                disabled={!progress[current].done}
                onClick={() => goTo(next)}
              >
                {next >= 0 ? `Next: ${STEPS[next].task}` : "Sign both drivers"}
              </button>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
