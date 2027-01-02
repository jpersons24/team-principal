import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import type { RaceSetup } from "@/sim/race-types";
import { createEntries } from "@/sim/season";
import { estimatePlan, isLegal, timePlan } from "@/sim/strategy";
import { fastestByStops, fastestRest, rivalStops } from "./fastest";
import {
  answer,
  callIn,
  carOf,
  currentPlan,
  hasShown,
  letPast,
  openDecisions,
  playOn,
  startRace,
  strategyChoices,
  underSafetyCar,
  type LiveRace,
} from "./race-day";
import { raceView } from "./race-view";
import { weatherOutlook } from "./weather-outlook";

const ids = SAMPLE_PLAYER_TEAM.driverIds;
const [id] = ids;
const setup = (seed: number, round = 0): RaceSetup => ({
  seed,
  track: CALENDAR_2026[round],
  entries: createEntries(
    [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
    [...RACE_DRIVERS, ...DRIVER_POOL],
  ),
  playerDriverIds: [...ids],
});

function step(race: LiveRace, seconds: number) {
  playOn(race, seconds);
  for (const i of openDecisions(race)) answer(race, i.id, i.advice!);
}

describe("the fastest strategy", () => {
  it("is legal, covers the race and beats every plan and small change", () => {
    CALENDAR_2026.forEach((track, round) => {
      const race = setup(round + 1, round);
      const outlook = weatherOutlook(race);
      const options = fastestByStops(race, id, outlook);
      const best = options.filter((o) => o.fastest);
      expect(best).toHaveLength(1);
      const [{ stints, slower }] = best;
      expect(slower).toBe(0);
      expect(isLegal(stints.map((s) => s.compound))).toBe(true);
      expect(stints.at(-1)!.endLap).toBe(track.laps);
      for (const option of options) {
        expect(option.stints).toHaveLength(option.stops + 1);
        expect(option.stints.at(-1)!.endLap).toBe(track.laps);
        expect(isLegal(option.stints.map((s) => s.compound))).toBe(true);
        expect(option.slower).toBeGreaterThanOrEqual(0);
      }
      if (outlook.phases[0].tires !== "slicks") return;
      expect(options.map((o) => o.stops)).toEqual([1, 2, 3]);
      const entry = race.entries.find((e) => e.driver.id === id)!;
      const lasts = (list: typeof stints) =>
        estimatePlan(track, entry, list, outlook.wetness).wear.every(
          (worn) => worn <= 1,
        );
      expect(lasts(stints)).toBe(true);
      const time = (list: typeof stints) =>
        timePlan(track, entry, list, outlook.wetness, { lap: 0, wear: 0 });
      for (const by of [-3, -1, 1, 3]) {
        const moved = stints.map((s, i) =>
          i === 0 ? { ...s, endLap: s.endLap + by } : s,
        );
        if (!lasts(moved)) continue;
        expect(time(moved)).toBeGreaterThanOrEqual(time(stints) - 1e-6);
      }
      for (const plan of Object.values(strategyChoices(race)[id])) {
        if (!lasts(plan.stints)) continue;
        expect(time(plan.stints)).toBeGreaterThanOrEqual(time(stints) - 1e-6);
      }
    });
  });

  it("speaks of rivals in general only", () => {
    const text = rivalStops(setup(3, 6));
    expect(text).toMatch(/^(Most rivals|Rivals are split)/);
    for (const { driver } of setup(3).entries) {
      expect(text).not.toContain(driver.name.split(" ").at(-1));
    }
  });

  it("follows the race, and waits while a called stop is coming", () => {
    const race = startRace(setup(3), {});
    let told = 0;
    while (!race.over && !carOf(race, id).retired) {
      step(race, 40);
      const guide = fastestRest(race, id, currentPlan(race, id));
      if (!guide) continue;
      told++;
      expect(guide.text).toMatch(/^Stop (now|around lap \d+) for|^Stay out/);
      expect(guide.slower).toBeGreaterThanOrEqual(0);
    }
    expect(told).toBeGreaterThan(30);

    const other = startRace(setup(3), {});
    playOn(other, 81 * 5);
    callIn(other, id, "hard");
    expect(fastestRest(other, id, currentPlan(other, id))).toBeNull();
  });

  it("counts a stop under the safety car as cheap", () => {
    let now = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const race = startRace(setup(seed, seed % 23), {});
      while (!race.over && !underSafetyCar(race)) {
        playOn(race, 20);
        // The question about this safety car stays open, as for the player.
        if (underSafetyCar(race)) break;
        for (const i of openDecisions(race)) answer(race, i.id, i.advice!);
      }
      if (race.over || carOf(race, id).retired) continue;
      const guide = fastestRest(race, id, currentPlan(race, id));
      if (guide?.text.startsWith("Stop now")) now++;
    }
    expect(now).toBeGreaterThan(1);
  });
});

describe("letting a teammate past", () => {
  const placeOf = (race: LiveRace, driverId: string) =>
    race.state.order.findIndex((c) => c.entry.driver.id === driverId);

  /** Plays on until the player's cars are close together, on a green track. */
  function closeTogether(seed: number) {
    const race = startRace(setup(seed, seed % 23), {});
    while (!race.over && race.state.lap < race.state.setup.track.laps - 5) {
      step(race, 40);
      if (race.state.lap < 4 || underSafetyCar(race)) continue;
      const { drivers } = raceView(race);
      const order = drivers.find((d) => d.letPast?.close);
      const free = drivers.every((d) => !d.box && !d.out);
      if (order && !order.letPast!.ordered && free) {
        return { race, front: order.driverId };
      }
    }
    return null;
  }

  it("swaps the places, says so, and keeps them for a while", () => {
    let [ordered, swapped] = [0, 0];
    for (let seed = 1; seed <= 40; seed++) {
      const found = closeTogether(seed);
      if (!found) continue;
      const { race, front } = found;
      const rear = ids.find((n) => n !== front)!;
      ordered++;
      letPast(race, front, true);
      const { lap } = race.state;
      while (!race.over && race.state.lap < lap + 2) step(race, 5);
      const swap = race.state.swaps.find((s) => s.driverId === front);
      if (!swap) continue;
      swapped++;
      expect(swap.teammateId).toBe(rear);
      while (!race.over && !hasShown(race, front, swap.lap)) step(race, 5);
      expect(
        raceView(race).messages.some((m) => m.text.includes("through.")),
      ).toBe(true);
      const calm = race.state.pitStops.every(
        (s) => s.lap < swap.lap || !ids.includes(s.driverId),
      );
      const running = ids.every((n) => !carOf(race, n).retired);
      if (calm && running) {
        expect(placeOf(race, rear)).toBeLessThan(placeOf(race, front));
      }
    }
    expect(ordered).toBeGreaterThan(15);
    expect(swapped / ordered).toBeGreaterThan(0.8);
  });

  it("can be taken back", () => {
    const { race, front } = [1, 2, 3, 4, 5, 6, 7, 8, 9]
      .map(closeTogether)
      .find((f) => f !== null)!;
    letPast(race, front, true);
    const card = () =>
      raceView(race).drivers.find((d) => d.driverId === front)!;
    expect(card().letPast?.ordered).toBe(true);
    letPast(race, front, false);
    expect(card().letPast?.ordered ?? false).toBe(false);
    expect(race.state.swaps).toEqual([]);
  });
});

describe("the last lap", () => {
  it("shows the time and the change from the lap before", () => {
    const race = startRace(setup(3), {});
    let checked = 0;
    while (!race.over) {
      step(race, 60);
      for (const { driverId, lastLap } of raceView(race).drivers) {
        const done = race.legs[driverId].filter(
          (l) => l.end <= race.clock && l.stoppedAt === null,
        );
        if (done.length < 2) continue;
        const [a, b] = done.slice(-2).map((l) => l.end - l.start);
        // After a sector of the next lap, the change is about that one.
        if (lastLap!.sector === 0) {
          expect(lastLap!.change).toBeCloseTo(b - a, 6);
          checked++;
        }
        expect(lastLap!.time).toMatch(/^[0-9]:[0-5][0-9][.][0-9]$/);
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});
