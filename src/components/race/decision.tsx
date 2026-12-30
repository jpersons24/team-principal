"use client";

import { useEffect, useRef } from "react";
import type { DecisionCard } from "@/game/race-messages";
import type { DecisionOption } from "@/sim/race-types";
import styles from "./race.module.css";

/** The race stands still until the player picks one of these. */
export function Decision({
  card,
  more,
  onAnswer,
}: {
  card: DecisionCard;
  /** Decisions still to come after this one. */
  more: number;
  onAnswer: (option: DecisionOption) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Not the first button: a click or key meant for something else could hit it.
  useEffect(() => heading.current?.focus(), []);
  return (
    <section
      className={styles.decision}
      role="alertdialog"
      aria-labelledby="decision-title"
      aria-describedby="decision-text"
    >
      <h2 id="decision-title" ref={heading} tabIndex={-1}>
        {card.title}
      </h2>
      <p id="decision-text" className={styles.muted}>
        {card.text}
        {more > 0 && ` ${more} more to decide.`}
      </p>
      <div className={styles.choices}>
        {card.choices.map(({ option, label, effect, advised }) => (
          <button
            key={option}
            type="button"
            data-advised={advised || undefined}
            onClick={() => onAnswer(option)}
          >
            <strong>{label}</strong>
            <span>{effect}</span>
            {advised && (
              <span className={styles.advice}>{card.adviser}’s advice</span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
