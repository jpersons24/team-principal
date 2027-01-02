"use client";

import { useState } from "react";
import { HIGHEST_LEVEL } from "@/data/facilities";
import type { Sky } from "../campus/backdrop";
import { Backdrop } from "../campus/backdrop";
import { BUILDINGS, type BuildingId } from "../campus/buildings";
import { useBuilding } from "../campus/use-building";
import styles from "../simulator/simulator.module.css";
import { CampusView } from "./campus-view";

const SKIES: [sky: Sky, name: string][] = [
  ["dusk", "Dusk"],
  ["night", "Night"],
  ["dawn", "Dawn"],
  ["snow", "Winter"],
];
const LEVELS = Array.from({ length: HIGHEST_LEVEL + 1 }, (_, level) => level);
const GROWING: BuildingId[] = ["development", "drivers", "practice"];

/** The campus with every sky and level within reach, to judge the look. */
export function CampusTour() {
  const focus = useBuilding();
  const [sky, setSky] = useState<Sky>("dusk");
  const [level, setLevel] = useState(1);
  const [works, setWorks] = useState(false);
  const [teamName, setTeamName] = useState("Harbour Racing");

  return (
    <main className={styles.page} style={{ isolation: "isolate" }}>
      <Backdrop sky={sky} />
      <h1 style={{ position: "absolute", clipPath: "inset(50%)" }}>Campus</h1>
      <div className={styles.stage}>
        <CampusView
          stay
          sky={sky}
          focus={focus}
          levels={Object.fromEntries(GROWING.map((id) => [id, level]))}
          building={works ? GROWING : []}
          teamName={teamName}
        />
      </div>
      <div className={styles.controls}>
        <label>
          <span>Team name</span>
          <input
            className={styles.choice}
            value={teamName}
            maxLength={30}
            onChange={(event) => setTeamName(event.target.value)}
          />
        </label>
        <fieldset>
          <legend>Sky</legend>
          {SKIES.map(([value, name]) => (
            <button
              key={value}
              type="button"
              className={styles.choice}
              aria-pressed={sky === value}
              onClick={() => setSky(value)}
            >
              {name}
            </button>
          ))}
        </fieldset>
        <fieldset>
          <legend>Building level</legend>
          {LEVELS.map((value) => (
            <button
              key={value}
              type="button"
              className={styles.choice}
              aria-pressed={level === value}
              onClick={() => setLevel(value)}
            >
              {value}
            </button>
          ))}
        </fieldset>
        <button
          type="button"
          className={styles.choice}
          aria-pressed={works}
          onClick={() => setWorks(!works)}
        >
          Building work
        </button>
        <fieldset>
          <legend>Fly to</legend>
          <a
            href="#campus"
            className={styles.choice}
            aria-current={focus === null || undefined}
          >
            All
          </a>
          {BUILDINGS.map(({ id, short }) => (
            <a
              key={id}
              href={`#${id}`}
              className={styles.choice}
              aria-current={focus === id || undefined}
            >
              {short}
            </a>
          ))}
        </fieldset>
      </div>
    </main>
  );
}
