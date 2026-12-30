import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import { answer, callIn, openDecisions, playOn, startRace } from "./race-day";
import { raceView } from "./race-view";
import { advanceLap, copyRace, createRace } from "@/sim/race";
import type { RaceSetup } from "@/sim/race-types";
import { addWound, isWorthwhile } from "@/sim/repairs";
import { createEntries } from "@/sim/season";

const [id] = SAMPLE_PLAYER_TEAM.driverIds;
const setup = (seed: number): RaceSetup => ({
  seed,
  track: CALENDAR_2026[seed % CALENDAR_2026.length],
  entries: createEntries(
    [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
    [...RACE_DRIVERS, ...DRIVER_POOL],
  ),
  playerDriverIds: [...SAMPLE_PLAYER_TEAM.driverIds],
});

describe("repairs", () => {
  it("fits a new front wing and patches up a sidepod at any stop", () => {
    const state = createRace(setup(3));
    while (state.lap < 10) advanceLap(state);
    const damaged = (part: "front wing" | "sidepod") => {
      const race = copyRace(state);
      const car = race.cars.find((c) => c.entry.driver.id === id)!;
      addWound(car, { part, lap: 10, loss: 1 });
      advanceLap(race, { pit: { [id]: "hard" } });
      return { car, stop: race.pitStops.find((s) => s.driverId === id)! };
    };
    const wing = damaged("front wing");
    expect(wing.car.damage).toBe(0);
    expect(wing.stop.repairs).toEqual([{ part: "front wing", left: 0 }]);

    const sidepod = damaged("sidepod");
    expect(sidepod.car.damage).toBeCloseTo(0.4);
    expect(sidepod.car.wounds[0].patched).toBe(true);
    expect(sidepod.stop.stopTime).toBeLessThan(wing.stop.stopTime);
  });

  it("leaves no damage untouched after a stop, unless the race is nearly over", () => {
    let [full, partial] = [0, 0];
    for (let seed = 1; seed <= 60; seed++) {
      const state = createRace(setup(seed));
      while (!state.finished) {
        const from = state.pitStops.length;
        const before = copyRace(state);
        advanceLap(state);
        for (const stop of state.pitStops.slice(from)) {
          const index = state.cars.findIndex(
            (c) => c.entry.driver.id === stop.driverId,
          );
          const left = state.setup.track.laps - state.lap;
          const old = before.cars[index].wounds;
          if (isWorthwhile(old, left)) {
            expect(stop.repairs.length).toBeGreaterThan(0);
          }
          for (const { left: loss } of stop.repairs) {
            if (loss === 0) full++;
            else partial++;
          }
        }
      }
    }
    expect(full).toBeGreaterThan(5);
    expect(partial).toBeGreaterThan(5);
  });

  it("tells the player about the damage until the stop is over", () => {
    let [shown, told] = [0, 0];
    for (let seed = 1; seed <= 60; seed++) {
      const race = startRace(setup(seed), {});
      while (!race.over) {
        playOn(race, 30);
        for (const i of openDecisions(race)) {
          const carryOn = i.options.includes("carry-on");
          answer(race, i.id, carryOn ? "carry-on" : i.advice!);
        }
        for (const { damage } of raceView(race).drivers) {
          for (const { loss, after } of damage) {
            shown++;
            expect(loss).toBeGreaterThan(0);
            if (after !== null) expect(after).toBeLessThan(loss);
          }
        }
      }
      const { messages } = raceView(race);
      told += messages.filter((m) =>
        /patched up|New front wing/.test(m.text),
      ).length;
    }
    expect(shown).toBeGreaterThan(50);
    expect(told).toBeGreaterThan(3);
  });
});

describe("the place after a stop", () => {
  it("is known all race, also while a called stop is on its way", () => {
    const race = startRace(setup(3), {});
    const card = () => raceView(race).drivers.find((d) => d.driverId === id)!;
    playOn(race, 81 * 5);
    expect(card().rejoin?.position).toBeGreaterThan(0);
    callIn(race, id, "hard");
    expect(card().box).not.toBeNull();
    expect(card().rejoin?.position).toBeGreaterThan(0);
  });
});
