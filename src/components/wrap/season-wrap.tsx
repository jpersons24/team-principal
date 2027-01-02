"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { seasonWrap } from "@/game/season-wrap";
import type { SaveGame } from "@/sim/types";
import { Backdrop } from "../campus/backdrop";
import game from "../game.module.css";
import styles from "./season-wrap.module.css";

/** Seconds each block of the credits adds to the roll. */
const SECONDS_PER_CREDIT = 2.4;

/** The end of a team: its last season rolls by like the credits of a film. */
export function SeasonWrap({
  save,
  onRestart,
}: {
  save: SaveGame;
  onRestart: () => void;
}) {
  const { title, tagline, credits } = useMemo(() => seasonWrap(save), [save]);
  const [rolling, setRolling] = useState(true);
  const end = useRef<HTMLHeadingElement>(null);
  const skip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (rolling) skip.current?.focus({ preventScroll: true });
    else end.current?.focus({ preventScroll: true });
  }, [rolling]);

  // Those who asked for less motion go straight to the page that stands still.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRolling(false);
    }
  }, []);

  const story = (
    <>
      <div className={styles.opening}>
        <p className={styles.tagline}>{save.season} season</p>
        <h1>{title}</h1>
        <p className={styles.tagline}>{tagline}</p>
      </div>
      {credits.map(({ role, lines, aside }) => (
        <section key={role} className={styles.credit}>
          <h2>{role}</h2>
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {aside && <p className={styles.aside}>{aside}</p>}
        </section>
      ))}
    </>
  );

  if (rolling) {
    return (
      <main className={styles.screen}>
        <Backdrop sky="night" />
        <div className={styles.frame}>
          <div
            className={styles.roll}
            style={{
              animationDuration: `${Math.round(6 + credits.length * SECONDS_PER_CREDIT)}s`,
            }}
            onAnimationEnd={() => setRolling(false)}
          >
            {story}
          </div>
        </div>
        <button
          ref={skip}
          type="button"
          className={styles.skip}
          onClick={() => setRolling(false)}
        >
          Skip
        </button>
      </main>
    );
  }
  return (
    <main className={styles.still}>
      <Backdrop sky="night" />
      <div className={styles.end}>
        <h1 ref={end} tabIndex={-1}>
          The End
        </h1>
        <p>
          {title} has run out of money, so there is no {save.season + 1} season.
          The garage is empty and the kettle is unplugged.
        </p>
        <div className={styles.actions}>
          <button type="button" className={game.primary} onClick={onRestart}>
            Start a new team
          </button>
          <button
            type="button"
            className={game.quiet}
            onClick={() => setRolling(true)}
          >
            Watch again
          </button>
        </div>
      </div>
      <details className={styles.again}>
        <summary>Read the credits</summary>
        <div>{story}</div>
      </details>
    </main>
  );
}
