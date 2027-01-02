"use client";

import { useMemo } from "react";
import { CAR_KEEPS, RELEASE_SHARE } from "@/data/winter";
import { costPerRace } from "@/game/facilities";
import {
  nextAero,
  winterBudget,
  winterOffers,
  winterShortfall,
} from "@/game/winter";
import type { Choices, SaveGame } from "@/sim/types";
import { levelsOf } from "../campus/buildings";
import { SigningChecklist } from "./checklist";
import { RestartButton } from "./restart-button";

const share = (value: number) => (value === 0.5 ? "half" : `${value * 100}%`);

/** The jobs between two seasons. */
export function WinterChecklist({
  save,
  onChoose,
  onStart,
  onRestart,
}: {
  save: SaveGame;
  onChoose: (change: Partial<Choices>) => void;
  onStart: () => void;
  onRestart: () => void;
}) {
  const offers = useMemo(() => winterOffers(save), [save]);
  const season = save.season + 1;
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  return (
    <SigningChecklist
      teamName={team.name}
      choices={save.winter!}
      offers={offers}
      season={season}
      now={{
        engine: team.engineSupplier,
        director: save.technicalDirector.name,
        aero: (skill) => Math.round(nextAero(save, skill)),
      }}
      shortBy={(change) => winterShortfall(save, change, offers)}
      budget={winterBudget(save, offers)}
      costPerRace={costPerRace(save)}
      research={save.research}
      label="Winter checklist"
      sky="snow"
      levels={levelsOf(save)}
      help={{
        development: `Engines and prices change every year. Your new car keeps ${share(CAR_KEEPS)} of what you gained, but engine updates are lost if you change supplier.`,
        staff:
          "Keep your technical director for another year, or hire someone else. They design next season’s car and lead every upgrade after it.",
        drivers: `Keep your drivers, or sign someone new. A driver who still has a contract gets ${share(RELEASE_SHARE)} of their pay for each season left.`,
      }}
      welcome={{
        title: `Get ready for ${season}`,
        text: "Choose your engine, people and sponsor for the new season. Money, research, facilities and reputation come with you.",
      }}
      onChoose={onChoose}
      onStart={onStart}
      corner={<RestartButton onRestart={onRestart} />}
    />
  );
}
