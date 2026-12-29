"use client";

import { useMemo } from "react";
import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import { createSaveGame, isComplete, type Opening } from "@/game/opening";
import { createOffers } from "@/game/offers";
import styles from "./opening.module.css";
import { RestartButton } from "./restart-button";
import { describeTarget } from "./steps";

export function SeasonReady({
  opening,
  onRestart,
}: {
  opening: Opening;
  onRestart: () => void;
}) {
  const save = useMemo(
    () =>
      isComplete(opening, createOffers(opening.seed))
        ? createSaveGame(opening)
        : null,
    [opening],
  );
  if (!save) {
    return (
      <main className={styles.title}>
        <h1>{opening.teamName}</h1>
        <p className={styles.lead}>
          This team was saved by an older version of the game and can no longer
          be loaded.
        </p>
        <RestartButton onRestart={onRestart} />
      </main>
    );
  }

  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  const [sponsor] = save.sponsors;
  const [firstRace] = CALENDAR_2026;
  const date = new Date(`${firstRace.date}T12:00:00Z`).toLocaleDateString(
    "en-US",
    { month: "long", day: "numeric", timeZone: "UTC" },
  );
  const rows: [string, string][] = [
    [
      "Drivers",
      team.driverIds
        .map((id) => save.drivers.find((d) => d.id === id)!.name)
        .join(" and "),
    ],
    ["Technical director", save.technicalDirector.name],
    ["Engine", team.engineSupplier],
    [
      "Car",
      `Aero ${team.car.aero}, engine ${team.car.engine}, reliability ${team.car.reliability}`,
    ],
    [
      "Primary sponsor",
      `${sponsor.sponsor}, ${sponsor.lengthInRaces} races. To renew: ${describeTarget(sponsor.renewalCondition).toLowerCase()}`,
    ],
    ["Balance", formatMoney(save.balance)],
  ];

  return (
    <main className={styles.title}>
      <h1>{team.name}</h1>
      <p className={styles.lead}>
        Your team is signed and entered. First up: the {firstRace.grandPrix} at{" "}
        {firstRace.circuit} on {date}.
      </p>
      <dl className={styles.summary}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.help}>
        The campus and race day are still being built. Your team is saved in
        this browser.
      </p>
      <RestartButton onRestart={onRestart} />
    </main>
  );
}
