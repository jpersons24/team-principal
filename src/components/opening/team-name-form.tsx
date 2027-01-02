"use client";

import { useState } from "react";
import { STARTING_BUDGET } from "@/data/economy";
import { formatMoney } from "@/game/money";
import { teamNameProblem } from "@/game/opening";
import { Backdrop } from "../campus/backdrop";
import { CampusView } from "../campus-3d/campus-view";
import styles from "../game.module.css";

export function TeamNameForm({
  onSubmit,
}: {
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <div className={styles.front}>
      <Backdrop sky="dusk" />
      <main className={`${styles.title} ${styles.withCampus}`}>
        <div className={styles.titleCampus} inert aria-hidden>
          <CampusView
            sky="dusk"
            labels={false}
            teamName={name || "Your team"}
          />
        </div>
        <h1>Team Principal</h1>
        <p className={styles.lead}>
          You have the newest team on the grid and the smallest budget. Your
          financiers are putting in {formatMoney(STARTING_BUDGET)} for one last
          season. When it ends, their money ends with it.
        </p>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const found = teamNameProblem(name);
            setProblem(found);
            if (!found) onSubmit(name);
          }}
        >
          <label htmlFor="team-name">Name your team</label>
          <div className={styles.nameRow}>
            <input
              id="team-name"
              value={name}
              autoComplete="off"
              aria-invalid={problem !== null}
              aria-describedby="team-name-problem"
              onChange={(event) => {
                setName(event.target.value);
                setProblem(null);
              }}
            />
            <button type="submit" className={styles.primary}>
              Enter the season
            </button>
          </div>
          <p id="team-name-problem" className={styles.problem} role="alert">
            {problem}
          </p>
        </form>
      </main>
    </div>
  );
}
