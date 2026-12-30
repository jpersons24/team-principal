import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import { createReport } from "@/sim/race";
import type { RaceSetup } from "@/sim/race-types";
import { createEntries } from "@/sim/season";
import { isDry } from "@/sim/tires";
import type { RacePlan, Stint } from "@/sim/types";
import { createWeather } from "@/sim/weather";
import {
  addStop,
  canStartOn,
  moveStop,
  removeStint,
  reviewPlan,
  setTires,
} from "./plan-editor";
import {
  answer,
  callIn,
  openDecisions,
  playOn,
  startRace,
  strategyChoices,
  switchPlan,
  type LiveRace,
} from "./race-day";
import { raceView } from "./race-view";
import { weatherOutlook } from "./weather-outlook";

const [id] = SAMPLE_PLAYER_TEAM.driverIds;
const entries = createEntries(
  [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
  [...RACE_DRIVERS, ...DRIVER_POOL],
);
const setup = (seed: number, round = 0): RaceSetup => ({
  seed,
  track: CALENDAR_2026[round],
  entries,
  playerDriverIds: [...SAMPLE_PLAYER_TEAM.driverIds],
});
const plan = (stints: Stint[]): RacePlan => ({
  style: "balanced",
  stints,
  custom: true,
});
const SOFTS: Stint[] = [
  { compound: "soft", endLap: 16 },
  { compound: "soft", endLap: 32 },
  { compound: "medium", endLap: 58 },
];

/** Plays on, staying out whenever that is an option. */
function play(race: LiveRace, until = () => false) {
  while (!race.over && !until()) {
    playOn(race, 20);
    for (const i of openDecisions(race)) {
      answer(race, i.id, i.options.includes("hold") ? "hold" : i.advice!);
    }
  }
  return race;
}
const ownStops = (race: LiveRace) =>
  race.state.pitStops
    .filter((s) => s.driverId === id)
    .map(({ lap, to }) => ({ lap, to }));

describe("editing a plan", () => {
  it("swaps the tires of one stint", () => {
    expect(setTires(SOFTS, 2, "hard")).toEqual([
      SOFTS[0],
      SOFTS[1],
      { compound: "hard", endLap: 58 },
    ]);
  });

  it("turns two soft stints into one hard one", () => {
    expect(setTires(removeStint(SOFTS, 1), 0, "hard")).toEqual([
      { compound: "hard", endLap: 32 },
      { compound: "medium", endLap: 58 },
    ]);
    // The same, whichever of the two is removed.
    expect(removeStint(SOFTS, 0)).toEqual(removeStint(SOFTS, 1));
  });

  it("always covers the race, in order", () => {
    expect(removeStint(SOFTS, 2)).toEqual([
      SOFTS[0],
      { compound: "soft", endLap: 58 },
    ]);
    expect(addStop(SOFTS).map((s) => s.endLap)).toEqual([16, 32, 45, 58]);
    expect(moveStop(SOFTS, 0, 20)[0].endLap).toBe(20);
    expect(moveStop(SOFTS, 0, 50)[0].endLap).toBe(31);
    expect(moveStop(SOFTS, 1, 0)[1].endLap).toBe(17);
  });
});

describe("the strategist's view of an edited plan", () => {
  const race = setup(3);
  const outlook = weatherOutlook(race);
  const other = plan(SOFTS);
  const review = (stints: Stint[]) =>
    reviewPlan(race, id, stints, outlook, other);

  it("compares it with the plan it came from", () => {
    expect(review(SOFTS)).toMatchObject({ problem: null, slower: 0 });
    const extraStop = [{ compound: "soft" as const, endLap: 8 }, ...SOFTS];
    expect(review(extraStop).slower).toBeGreaterThan(8);
  });

  it("points out broken rules and worn tires", () => {
    const allSoft = review(setTires(SOFTS, 2, "soft"));
    expect(allSoft.problem).toContain("two different");
    const long = review([
      { compound: "soft", endLap: 40 },
      { compound: "medium", endLap: 58 },
    ]);
    expect(long.stints[0].warning).toContain("Too long");
    expect(long.slower).toBeNull();
  });

  it("only allows the right tires for a wet start", () => {
    const seed = Array.from({ length: 300 }, (_, i) => i + 1).find(
      (n) => createWeather(n, CALENDAR_2026[0])[0].wetness > 0.3,
    )!;
    const wet = weatherOutlook(setup(seed));
    expect(canStartOn(wet, "soft")).toBe(false);
    expect(canStartOn(wet, wet.phases[0].tires as "wet")).toBe(true);
  });
});

describe("racing on an edited plan", () => {
  it("stops when and for what the player chose", () => {
    let followed = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const own = plan([
        { compound: "hard", endLap: 30 },
        { compound: "medium", endLap: 58 },
      ]);
      const race = play(startRace(setup(seed), { [id]: own }));
      const trouble =
        race.state.replans.some((r) => r.driverId === id) ||
        race.state.cars.find((c) => c.entry.driver.id === id)!.retired;
      if (trouble) continue;
      expect(ownStops(race)).toEqual([{ lap: 30, to: "medium" }]);
      followed++;
    }
    expect(followed).toBeGreaterThan(10);
  });

  it("keeps the tires after a wet start, whenever the track dries", () => {
    let kept = 0;
    let races = 0;
    for (let seed = 1; seed <= 1200; seed++) {
      const race = setup(seed, seed % 23);
      const { laps } = race.track;
      if (createWeather(seed, race.track)[0].wetness < 0.3) continue;
      const { stints } = strategyChoices(race)[id].balanced;
      const dry = stints.findIndex((s) => isDry(s.compound));
      if (dry < 1 || laps - stints[dry - 1].endLap < 15) continue;
      const own = [
        ...stints.slice(0, dry),
        { compound: "hard" as const, endLap: laps },
      ];
      const { state } = play(startRace(race, { [id]: plan(own) }));
      const slicks = state.pitStops.find(
        (s) => s.driverId === id && isDry(s.to),
      );
      if (!slicks) continue;
      races++;
      if (slicks.to === "hard") kept++;
      // Nobody is sent out on slicks while the track is still wet.
      expect(state.weather[slicks.lap + 1].wetness).toBeLessThan(0.185);
    }
    expect(races).toBeGreaterThan(15);
    expect(kept / races).toBeGreaterThan(0.75);
  });

  it("uses the player's next tires when called in early", () => {
    const own = plan([
      { compound: "soft", endLap: 14 },
      { compound: "hard", endLap: 58 },
    ]);
    const race = startRace(setup(3), { [id]: own });
    play(race, () => race.state.lap >= 10);
    callIn(race, id, "hard");
    play(race, () => ownStops(race).length > 0);
    const car = race.state.cars.find((c) => c.entry.driver.id === id)!;
    expect(ownStops(race)).toEqual([{ lap: 10, to: "hard" }]);
    expect(car.plan.custom).toBe(true);
    expect(race.state.replans).toEqual([]);
  });

  it("can go back to one of the strategist's plans", () => {
    const race = startRace(setup(3), { [id]: plan(SOFTS) });
    const card = () => raceView(race).drivers.find((d) => d.driverId === id)!;
    expect(card().plan).toBeNull();
    expect(card().plan).toBeNull();
    expect(card().stints[0].endLap).toBe(16);
    expect(card().stints[1].compound).toBe("soft");
    switchPlan(race, id, "balanced");
    expect(card().plan).toBe("balanced");
    // A second click changes nothing.
    switchPlan(race, id, "balanced");
    expect(card().plan).toBe("balanced");
    switchPlan(race, id, "safe");
    play(race);
    expect(createReport(race.state).results).toHaveLength(24);
  });
});
