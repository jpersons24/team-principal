import { describe, expect, it } from "vitest";
import { CIRCUITS } from "@/data/circuits";
import { RACE_DRIVERS, DRIVER_POOL } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM, TEAM_COLORS } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import type { RaceSetup } from "@/sim/race-types";
import { createReport, simulateRace } from "@/sim/race";
import { createEntries } from "@/sim/season";
import {
  answer,
  callIn,
  lapsDone,
  openDecisions,
  placeOf,
  playOn,
  recentStop,
  setPace,
  startRace,
  strategyChoices,
  tireLives,
  type LiveRace,
} from "./race-day";
import { describeSecondStop } from "./race-messages";
import { raceView } from "./race-view";

const setup = (seed: number, round = 0): RaceSetup => ({
  seed,
  track: CALENDAR_2026[round],
  entries: createEntries(
    [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
    [...RACE_DRIVERS, ...DRIVER_POOL],
  ),
  playerDriverIds: [...SAMPLE_PLAYER_TEAM.driverIds],
});

/** Plays to the end, taking the advice, and calls back after every step. */
function play(
  race: LiveRace,
  step = 7,
  each: (race: LiveRace) => void = () => {},
): LiveRace {
  for (let i = 0; !race.over; i++) {
    if (i > 100_000) throw new Error("The race never ends.");
    playOn(race, step);
    for (const incident of openDecisions(race)) {
      answer(race, incident.id, incident.advice!);
    }
    each(race);
  }
  return race;
}

describe("playing a race live", () => {
  it("gives the same result as simulating it in one go", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const race = play(startRace(setup(seed, seed), {}), 31);
      expect(createReport(race.state)).toEqual(simulateRace(setup(seed, seed)));
    }
  });

  it("does not depend on the size of the steps", () => {
    const results = [0.7, 40, 5000].map(
      (step) => raceView(play(startRace(setup(4), {}), step)).results,
    );
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
  });

  it("only moves cars forwards, and never by a jump", () => {
    for (const seed of [2, 5, 9]) {
      const race = startRace(setup(seed), {});
      const last = new Map<string, number>();
      let [shortest, longest] = [0, 0];
      play(race, 1, () => {
        for (const car of race.state.cars) {
          const { distance } = placeOf(race, car);
          const before = last.get(car.entry.driver.id) ?? distance;
          shortest = Math.min(shortest, distance - before);
          longest = Math.max(longest, distance - before);
          last.set(car.entry.driver.id, distance);
        }
      });
      expect(shortest).toBeGreaterThan(-1e-9);
      expect(longest).toBeGreaterThan(0);
      expect(longest).toBeLessThan(0.05);
    }
  });

  it("ends with the board in the order of the results", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const view = raceView(play(startRace(setup(seed, 5), {}), 20));
      const finished = view.results!.filter((r) => !r.retired);
      expect(
        view.board.slice(0, finished.length).map((r) => r.driverId),
      ).toEqual(finished.map((r) => r.driverId));
      const out = view.results!.filter((r) => r.retired);
      expect(view.board.filter((r) => r.gap === "Out")).toHaveLength(
        out.length,
      );
    }
  });

  it("waits for decisions, and does not report a lap early", () => {
    let waited = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const race = startRace(setup(seed), {});
      for (let i = 0; !race.over && i < 5000; i++) {
        playOn(race, 9);
        const view = raceView(race);
        for (const message of view.messages) {
          expect(message.lap).toBeLessThanOrEqual(lapsDone(race) + 1);
        }
        const [incident] = openDecisions(race);
        if (!incident) continue;
        waited++;
        const { clock } = race;
        playOn(race, 100);
        expect(race.clock).toBe(clock);
        expect(view.decisions[0].choices.filter((c) => c.advised)).toHaveLength(
          1,
        );
        for (const open of openDecisions(race)) {
          answer(race, open.id, open.options[0]);
        }
      }
      expect(race.over).toBe(true);
    }
    expect(waited).toBeGreaterThan(8);
  });

  it("shows a car stopping before saying it is out", () => {
    let seen = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const race = startRace(setup(seed), {});
      play(race, 3, () => {
        const { messages } = raceView(race);
        for (const { kind, driverIds, id } of race.state.incidents) {
          if (kind !== "crash" && kind !== "breakdown") continue;
          if (!messages.some((m) => m.id === `i${id}`)) continue;
          const car = race.state.cars.find(
            (c) => c.entry.driver.id === driverIds[0],
          )!;
          expect(placeOf(race, car).status).not.toBe("racing");
          seen++;
        }
      });
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("follows orders from the pit wall", () => {
    const [id] = SAMPLE_PLAYER_TEAM.driverIds;
    const race = startRace(setup(3), {});
    callIn(race, id, "hard");
    setPace(race, id, "save");
    expect(raceView(race).drivers[0]).toMatchObject({
      calledIn: "hard",
      pace: "save",
    });
    play(race);
    const { pitStops, laps } = createReport(race.state);
    expect(pitStops.find((s) => s.driverId === id)).toMatchObject({
      lap: 2,
      to: "hard",
    });
    expect(laps.find((l) => l.driverId === id && l.lap === 2)?.pace).toBe(
      "save",
    );
  });

  it("starts on the chosen plan", () => {
    const ids = SAMPLE_PLAYER_TEAM.driverIds;
    const race = startRace(setup(3), { [ids[0]]: "aggressive" });
    const choices = strategyChoices(setup(3));
    const planOf = (id: string) =>
      race.state.cars.find((c) => c.entry.driver.id === id)!.plan;
    expect(planOf(ids[0])).toEqual(choices[ids[0]].aggressive);
    expect(planOf(ids[1])).toEqual(choices[ids[1]].balanced);
  });
});

describe("a stop that has just been made", () => {
  const [id] = SAMPLE_PLAYER_TEAM.driverIds;

  /** A dry race, played until the first stop looks like this. */
  function untilStop(status: "coming" | "under way" | "done"): LiveRace {
    const race = startRace(setup(3), {});
    while (recentStop(race, id)?.status !== status) {
      if (race.over) throw new Error("No such stop.");
      playOn(race, 1);
      for (const i of openDecisions(race)) answer(race, i.id, i.advice!);
    }
    return race;
  }
  const stopsOf = (race: LiveRace) =>
    race.state.pitStops.filter((s) => s.driverId === id);

  it("changes the tires of a stop still to come, without a second stop", () => {
    const race = untilStop("coming");
    const [{ to, lap }] = stopsOf(race);
    const other = to === "soft" ? "hard" : "soft";
    expect(raceView(race).drivers[0].stoppingFor).toBe(to);
    expect(describeSecondStop(race, id, other)).toBeNull();

    callIn(race, id, other);
    expect(raceView(race).drivers[0].stoppingFor).toBe(other);
    expect(race.queued.pit).toEqual({});
    expect(stopsOf(race)).toMatchObject([{ to: other, lap }]);

    play(race);
    const { laps } = createReport(race.state);
    const next = laps.find((l) => l.driverId === id && l.lap === lap + 1);
    expect(next?.compound).toBe(other);
    expect(stopsOf(race).some((s) => s.lap > lap && s.lap <= lap + 3)).toBe(
      false,
    );
  });

  it("asks before another stop straight after", () => {
    for (const status of ["under way", "done"] as const) {
      const race = untilStop(status);
      const [{ to }] = stopsOf(race);
      const card = describeSecondStop(race, id, to)!;
      expect(card.text).toContain("according to the planned strategy");
      expect(card.text).toContain(`another set of ${to} tires?`);
      expect(card.choices.map((c) => c.option)).toEqual(["cancel", "pit"]);
    }
  });

  it("does not ask once the stop is a lap old", () => {
    const race = untilStop("done");
    const { lap } = stopsOf(race)[0];
    while (race.state.lap < lap + 2) {
      playOn(race, 5);
      for (const i of openDecisions(race)) answer(race, i.id, i.advice!);
    }
    expect(describeSecondStop(race, id, "soft")).toBeNull();
  });
});

describe("weather and track", () => {
  it("says when slicks will be quicker, once the rain has stopped", () => {
    let checked = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const race = startRace(setup(seed, seed % 23), {});
      const { weather, setup: s } = race.state;
      if (weather[0].wetness < 0.3) continue;
      play(race, 40, () => {
        const { conditions } = raceView(race);
        const { lap } = race.state;
        const now = weather[lap];
        expect(conditions.dryness).toBe(Math.round((1 - now.wetness) * 100));
        if (now.rain > 0 || conditions.change?.to !== "slicks") return;
        const dryLap = weather.findIndex(
          (w, i) => i > lap && w.wetness < 0.185,
        );
        expect(conditions.change.lap).toBe(dryLap);
        expect(conditions.trend).toBe("drying");
        expect(dryLap).toBeLessThanOrEqual(s.track.laps);
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(10);
  });

  it("does not give away rain that has yet to come", () => {
    const seed = Array.from({ length: 400 }, (_, i) => i + 1).find((n) => {
      const { weather } = startRace(setup(n), {}).state;
      return weather[0].wetness === 0 && weather.some((w) => w.rain > 0);
    })!;
    expect(raceView(startRace(setup(seed), {})).conditions).toMatchObject({
      sky: "No rain",
      dryness: 100,
      trend: "steady",
      best: "slicks",
      change: null,
    });
  });

  it("knows which lap new tires would start on", () => {
    const [id] = SAMPLE_PLAYER_TEAM.driverIds;
    const race = startRace(setup(3), {});
    const { newTiresLap } = raceView(race).conditions;
    callIn(race, id, "hard");
    play(race);
    const first = race.state.laps.find(
      (l) => l.driverId === id && l.compound === "hard" && l.tireAge === 1,
    );
    expect(first?.lap).toBe(newTiresLap);
  });
});

describe("tire guide", () => {
  it("matches how tires wear in a race", () => {
    const [id] = SAMPLE_PLAYER_TEAM.driverIds;
    const guide = tireLives(setup(3));
    const [soft, medium, hard] = guide;
    expect(guide.every((t) => t.pushing < t.saving)).toBe(true);
    expect(soft.saving).toBeLessThan(medium.saving);
    expect(medium.saving).toBeLessThan(hard.saving);

    const race = startRace(setup(3), {});
    play(race);
    const dry = race.state.conditions.every((c) => c.wetness === 0);
    expect(dry).toBe(true);
    for (const row of race.state.laps.filter((l) => l.driverId === id)) {
      const life = guide.find((t) => t.compound === row.compound)!;
      if (row.tireAge < life.pushing) expect(row.tireWear).toBeLessThan(1);
    }
  });
});

describe("race maps", () => {
  it("has the right shape for every circuit", () => {
    for (const track of CALENDAR_2026) {
      const { height, outline } = CIRCUITS[track.id];
      const points = outline.split(" ").map((p) => p.split(",").map(Number));
      expect(points.length, track.id).toBeGreaterThan(25);
      for (const [x, y] of points) {
        expect(x >= 0 && x <= 1000 && y >= 0 && y <= height).toBe(true);
      }
    }
  });

  it("has a color for every rival", () => {
    for (const team of RIVAL_TEAMS) expect(TEAM_COLORS[team.id]).toBeTruthy();
  });
});
