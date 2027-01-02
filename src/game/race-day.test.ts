import { describe, expect, it } from "vitest";
import { CIRCUITS } from "@/data/circuits";
import { RACE_DRIVERS, DRIVER_POOL } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM, TEAM_COLORS } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import type { RaceSetup } from "@/sim/race-types";
import { createReport, simulateRace } from "@/sim/race";
import { createEntries } from "@/sim/season";
import { compoundPenalty, isDry } from "@/sim/tires";
import type { Compound } from "@/sim/types";
import { createWeather } from "@/sim/weather";
import {
  answer,
  bothOut,
  callIn,
  cancelCall,
  carOf,
  comingStop,
  currentPlan,
  currentStyle,
  lapsDone,
  lastLine,
  nextCall,
  openDecisions,
  placeOf,
  playOn,
  switchPlan,
  planStart,
  recentStop,
  runToEnd,
  setPace,
  setStints,
  startRace,
  strategyChoices,
  tireLives,
  tryOut,
  underSafetyCar,
  type LiveRace,
} from "./race-day";
import { checkPlan } from "./pit-advice";
import { addStop, moveStop, removeStint, setTires } from "./plan-editor";
import { describeCall } from "./race-messages";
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
      const race = startRace(setup(seed, seed), {});
      while (!race.over) {
        playOn(race, 31);
        // As the simulation does it, with every stop on the next lap.
        for (const { id, advice } of openDecisions(race)) {
          race.queued.decisions[id] = advice!;
        }
      }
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
        const out = race.state.incidents.filter(
          ({ kind }) => kind === "crash" || kind === "breakdown",
        );
        if (!out.length) return;
        const { messages } = raceView(race);
        for (const { driverIds, id } of out) {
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
      box: { lap: 1, tires: "hard", called: true, thisLap: true },
      pace: "save",
    });
    play(race);
    const { pitStops, laps } = createReport(race.state);
    expect(pitStops.find((s) => s.driverId === id)).toMatchObject({
      lap: 1,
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

/** Plays on for a bit, taking the advice. */
function step(race: LiveRace, seconds: number): void {
  if (race.over) throw new Error("The race is over.");
  playOn(race, seconds);
  for (const i of openDecisions(race)) answer(race, i.id, i.advice!);
}

describe("a stop that has just been made", () => {
  const [id] = SAMPLE_PLAYER_TEAM.driverIds;

  /** A dry race, played until the first stop looks like this. */
  function untilStop(status: "coming" | "under way" | "done"): LiveRace {
    const race = startRace(setup(3), {});
    const now = () =>
      comingStop(race, id) ? "coming" : recentStop(race, id)?.status;
    while (now() !== status) {
      if (race.over) throw new Error("No such stop.");
      step(race, 1);
    }
    return race;
  }
  const stopsOf = (race: LiveRace) =>
    race.state.pitStops.filter((s) => s.driverId === id);

  it("changes the tires of a stop still to come, without a second stop", () => {
    const race = untilStop("coming");
    const [{ to, lap }] = stopsOf(race);
    const other = to === "soft" ? "hard" : "soft";
    // Also in the last sector, when it is too late for a new call.
    while (nextCall(race, id) === lap) step(race, 1);
    expect(raceView(race).drivers[0].box).toMatchObject({ tires: to, lap });

    callIn(race, id, other);
    expect(raceView(race).drivers[0].box?.tires).toBe(other);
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
      const card = describeCall(race, id, to)!;
      expect(card.text).toContain("according to the planned strategy");
      const options = card.choices.map((c) => c.option);
      expect(options[0]).toBe("pit");
      expect(options.at(-1)).toBe("cancel");
    }
  });
});

describe("boxing on the same lap", () => {
  const ids = SAMPLE_PLAYER_TEAM.driverIds;
  const advise = (race: LiveRace) => {
    for (const i of openDecisions(race)) answer(race, i.id, i.advice!);
  };
  const shareOf = (race: LiveRace, id: string) => {
    const { distance } = placeOf(race, carOf(race, id));
    return { lap: Math.floor(distance) + 1, share: distance % 1 };
  };

  it("stops on this lap before the last sector, and on the next after it", () => {
    let [early, late, lapped] = [0, 0, 0];
    for (let seed = 1; seed <= 10; seed++) {
      for (const id of ids) {
        const race = startRace(setup(seed, seed), {});
        const lap = 6 + seed * 2;
        const wanted = [0.02, 0.3, 0.6, 0.65, 0.7, 0.93][seed % 6];
        let ready = false;
        while (!race.over && !ready) {
          playOn(race, 0.5);
          advise(race);
          const at = shareOf(race, id);
          ready = at.lap === lap && at.share >= wanted;
        }
        if (!raceView(race).drivers.find((d) => d.driverId === id)!.boxLap) {
          continue;
        }
        if (comingStop(race, id) || recentStop(race, id)) continue;
        const { share } = shareOf(race, id);
        const expected = share < 2 / 3 ? lap : lap + 1;
        if (race.state.lap > lap) lapped++;
        callIn(race, id, "hard");
        expect(comingStop(race, id)).toEqual({
          lap: expected,
          tires: "hard",
          called: true,
        });
        while (shareOf(race, id).lap < expected + 1 && !race.over) {
          playOn(race, 2);
          advise(race);
        }
        const stops = race.state.pitStops.filter((s) => s.driverId === id);
        expect(stops.at(-1)).toMatchObject({ lap: expected, to: "hard" });
        if (expected === lap) early++;
        else late++;
      }
    }
    expect(early).toBeGreaterThan(5);
    expect(late).toBeGreaterThan(2);
    // Cars well behind the leader, whose next lap has been worked out already.
    expect(lapped).toBeGreaterThan(3);
  });

  it("never moves a car backwards or by a jump, whatever the orders", () => {
    for (const seed of [2, 5, 9, 14]) {
      const race = startRace(setup(seed, seed), {});
      const last = new Map<string, number>();
      let steps = 0;
      let [shortest, longest] = [0, 0];
      const look = () => {
        for (const car of race.state.cars) {
          const { distance } = placeOf(race, car);
          const before = last.get(car.entry.driver.id) ?? distance;
          shortest = Math.min(shortest, distance - before);
          longest = Math.max(longest, distance - before);
          last.set(car.entry.driver.id, distance);
        }
      };
      play(race, 1.5, () => {
        look();
        steps++;
        const id = ids[steps % 2];
        if (race.wonAt !== null || carOf(race, id).retired) return;
        if (steps % 611 === 0) callIn(race, id, "medium");
        if (steps % 611 === 20) callIn(race, id, "soft");
        if (steps % 1222 === 30) cancelCall(race, id);
        if (steps % 401 === 0) {
          const [first, ...rest] = currentPlan(race, id);
          if (first?.canMove && rest.length > 0) {
            const endLap = Math.min(rest[0].endLap - 1, first.endLap + 2);
            setStints(race, id, [{ ...first, endLap }, ...rest]);
          }
        }
        look();
      });
      expect(shortest).toBeGreaterThan(-1e-9);
      expect(longest).toBeLessThan(0.06);
      expect(raceView(race).results).toHaveLength(24);
    }
  });

  it("can take a call back, which leaves the race as it was", () => {
    const race = startRace(setup(3), {});
    playOn(race, 20);
    callIn(race, ids[0], "hard");
    expect(comingStop(race, ids[0])).not.toBeNull();
    cancelCall(race, ids[0]);
    expect(comingStop(race, ids[0])).toBeNull();
    play(race);
    expect(createReport(race.state)).toEqual(simulateRace(setup(3)));
  });

  it("drives the lap before a stop at the normal pace", () => {
    const race = startRace(setup(3), {});
    playOn(race, 20);
    const pace = (at: number) => {
      const before = placeOf(race, carOf(race, ids[0])).distance;
      const copy = { ...race, clock: at };
      return placeOf(copy, carOf(race, ids[0])).distance - before;
    };
    const normal = pace(60);
    callIn(race, ids[0], "hard");
    expect(pace(60) / normal).toBeGreaterThan(0.995);
  });
});

describe("changing the plan during a race", () => {
  const [id] = SAMPLE_PLAYER_TEAM.driverIds;

  it("shows the plan, and moves a stop", () => {
    const race = startRace(setup(3), {});
    playOn(race, 200);
    const plan = currentPlan(race, id);
    expect(plan.length).toBeGreaterThan(1);
    expect(plan.at(-1)!.endLap).toBe(race.state.setup.track.laps);
    const [first, ...rest] = plan;
    const endLap = first.endLap + 3;
    setStints(race, id, [{ ...first, endLap }, ...rest]);
    expect(currentPlan(race, id)).toEqual([{ ...first, endLap }, ...rest]);
    play(race);
    const stop = race.state.pitStops.find((s) => s.driverId === id);
    expect(stop).toMatchObject({ lap: endLap, to: rest[0].compound });
  });

  it("keeps a driver out who was about to stop on this lap", () => {
    const race = startRace(setup(3), {});
    while (!comingStop(race, id)) step(race, 1);
    const [first, ...rest] = currentPlan(race, id);
    expect(first).toMatchObject({ canMove: true });
    const endLap = first.endLap + 4;
    setStints(race, id, [{ ...first, endLap }, ...rest]);
    expect(comingStop(race, id)).toBeNull();
    expect(currentPlan(race, id)[0].endLap).toBe(endLap);
    play(race);
    const stop = race.state.pitStops.find((s) => s.driverId === id);
    expect(stop?.lap).toBe(endLap);
  });

  it("shows the plan that follows a call before the car has stopped", () => {
    const race = startRace(setup(3), {});
    playOn(race, 81 * 5);
    callIn(race, id, "hard");
    const plan = currentPlan(race, id);
    expect(plan[1].compound).toBe("hard");
    expect(plan[0].endLap).toBe(comingStop(race, id)!.lap);
    while (comingStop(race, id)) step(race, 1);
    playOn(race, 30);
    expect(currentPlan(race, id)).toEqual(plan.slice(1));
  });
});

describe("the plan during a race", () => {
  const [id] = SAMPLE_PLAYER_TEAM.driverIds;

  it("switches style at once, whatever part of the lap the car is in", () => {
    let changed = 0;
    for (let lap = 6; lap < 14; lap++) {
      const race = startRace(setup(3), {});
      playOn(race, 81 * lap + lap * 9);
      const before = currentPlan(race, id);
      switchPlan(race, id, "aggressive");
      expect(currentStyle(race, id)).toBe("aggressive");
      const plan = currentPlan(race, id);
      // Now and then both styles come to the same stops.
      if (plan.length !== before.length) changed++;
      switchPlan(race, id, "balanced");
      expect(currentPlan(race, id)).toEqual(before);
    }
    expect(changed).toBeGreaterThan(5);
  });

  it("drives an aggressive plan with stops added, moved and removed", () => {
    const race = startRace(setup(3), {});
    playOn(race, 81 * 6);
    switchPlan(race, id, "aggressive");
    const done = planStart(race, id).lap - 1;
    const switched = currentPlan(race, id);
    setStints(race, id, addStop(switched, done));
    expect(currentPlan(race, id)).toHaveLength(switched.length + 1);
    setStints(race, id, removeStint(currentPlan(race, id), 1));
    expect(currentPlan(race, id)).toHaveLength(switched.length);
    const edited = setTires(
      moveStop(currentPlan(race, id), 0, done + 5),
      1,
      "hard",
    );
    setStints(race, id, edited);
    expect(currentStyle(race, id)).toBeNull();
    expect(currentPlan(race, id)[0].endLap).toBe(done + 5);
    // The strategist's own plan is one click away again.
    switchPlan(race, id, "aggressive");
    expect(currentPlan(race, id)).toEqual(switched);
    setStints(race, id, edited);
    play(race);
    const stop = race.state.pitStops.find((s) => s.driverId === id);
    expect(stop).toMatchObject({ lap: done + 5, to: "hard" });
  });

  it("takes back a call when its stop is removed", () => {
    const race = startRace(setup(3), {});
    playOn(race, 81 * 5);
    callIn(race, id, "hard");
    setStints(race, id, removeStint(currentPlan(race, id), 1));
    expect(comingStop(race, id)).toBeNull();
  });

  it("warns when the only stop left out was needed for the rules", () => {
    const race = startRace(setup(3), {});
    playOn(race, 81 * 6);
    const [{ compound }] = currentPlan(race, id);
    const { laps } = race.state.setup.track;
    const { problem, used } = checkPlan(race, id, [{ compound, endLap: laps }]);
    expect(problem).not.toBeNull();
    expect(used[0]).toBeGreaterThan(100);
  });
});

describe("changing tires for the weather", () => {
  it("takes the new tires once, not a set for the old track first", () => {
    let changes = 0;
    for (let seed = 1; seed <= 160; seed++) {
      const { track } = setup(seed, seed % 23);
      if (createWeather(seed, track).every((w) => w.rain === 0)) continue;
      const race = startRace(setup(seed, seed % 23), {});
      while (!race.over) {
        playOn(race, 9);
        for (const i of openDecisions(race)) {
          if (i.kind !== "weather-change") {
            answer(race, i.id, i.advice!);
            continue;
          }
          const [id] = i.driverIds;
          const { compound } = carOf(race, id);
          answer(race, i.id, "pit");
          const stop = comingStop(race, id);
          if (!stop) continue;
          expect(isDry(stop.tires) && isDry(compound)).toBe(false);
          changes++;
        }
      }
    }
    expect(changes).toBeGreaterThan(5);
  });
});

describe("under a safety car", () => {
  const ids = SAMPLE_PLAYER_TEAM.driverIds;

  /** Plays on until a safety car comes out, or gives up. */
  function untilSafetyCar(seed: number): LiveRace | null {
    const race = startRace(setup(seed, seed % 23), {});
    while (!race.over) {
      playOn(race, 3);
      if (underSafetyCar(race)) return race;
      for (const i of openDecisions(race)) answer(race, i.id, i.advice!);
    }
    return null;
  }

  it("keeps everyone in order, other than cars that stop", () => {
    let checked = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const race = untilSafetyCar(seed);
      if (!race) continue;
      const stopped = new Set<string>();
      const order = () =>
        raceView(race)
          .board.filter((row) => row.status !== "gone")
          .map((row) => row.driverId);
      const start = order();
      while (raceView(race).flag === "safety-car") {
        for (const i of openDecisions(race)) {
          answer(race, i.id, i.options.includes("hold") ? "hold" : i.advice!);
        }
        playOn(race, 2);
        for (const row of raceView(race).board) {
          if (row.status !== "racing") stopped.add(row.driverId);
        }
        // Someone about to stop in the garage can also drop back.
        const now = order().filter((id) => !stopped.has(id));
        expect(now).toEqual(start.filter((id) => now.includes(id)));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it("asks about each driver, and boxes on the same lap if there is time", () => {
    let [asked, sameLap] = [0, 0];
    for (let seed = 1; seed <= 24; seed++) {
      const race = untilSafetyCar(seed);
      if (!race) continue;
      const cards = openDecisions(race).filter((i) => i.kind === "safety-car");
      for (const card of cards) {
        asked++;
        const [id] = card.driverIds;
        const call = nextCall(race, id);
        answer(race, card.id, "pit");
        if (call <= race.state.lap) {
          sameLap++;
          expect(comingStop(race, id)).toMatchObject({ lap: call });
          const stop = race.state.pitStops.find(
            (s) => s.driverId === id && s.lap === call,
          )!;
          // Without the time in the box, as any crew can make a mistake.
          expect(stop.timeLost - stop.stopTime).toBeLessThan(
            race.state.setup.track.pitLoss * 0.6,
          );
        }
        // Shown as called, whichever lap it is for.
        expect(comingStop(race, id)).toMatchObject({ lap: call, called: true });
        // The other driver still gets a say of their own.
        const left = openDecisions(race);
        expect(left.some((i) => i.driverIds[0] === id)).toBe(false);
      }
      const running = ids.filter((id) => !carOf(race, id).retired);
      if (cards.length === 2) expect(running).toHaveLength(2);
    }
    expect(asked).toBeGreaterThan(12);
    expect(sameLap).toBeGreaterThan(2);
  });
});

describe("the strategist on a call", () => {
  const [id] = SAMPLE_PLAYER_TEAM.driverIds;

  it("weighs every call, and names better tires if there are any", () => {
    const race = startRace(setup(3), {});
    playOn(race, 81 * 2);
    const [{ endLap }, next] = currentPlan(race, id);
    while (nextCall(race, id) < endLap - 2) step(race, 5);
    const options = (tires: Compound) =>
      describeCall(race, id, tires)!.choices.map((c) => c.option);
    expect(options(next.compound).at(-1)).toBe("cancel");
    const card = describeCall(race, id, "wet")!;
    expect(card.choices.map((c) => c.option)).toContain("change");
    expect(card.choices.find((c) => c.option === "pit")).toMatchObject({
      advised: false,
      strategy: { tires: "wet", news: "bad" },
    });
    expect(card.text).toContain("big mistake");
  });

  it("warns about a stop with hardly any laps left", () => {
    const race = startRace(setup(3), {});
    const { laps } = race.state.setup.track;
    while (nextCall(race, id) < laps - 2) {
      step(race, 5);
    }
    const card = describeCall(race, id, "soft")!;
    expect(card.choices.find((c) => c.advised)?.option).toBe("cancel");
    expect(card.text).toContain("big mistake");
  });

  it("asks nothing when the stop on its way is for those tires already", () => {
    const race = startRace(setup(3), {});
    playOn(race, 81 * 5);
    callIn(race, id, "hard");
    expect(describeCall(race, id, "hard")).toBeNull();
    const card = describeCall(race, id, "medium")!;
    expect(card.title).toContain("to mediums?");
    expect(card.choices.at(-1)).toMatchObject({
      label: "Keep hards",
      strategy: { tires: "hard" },
    });
  });
});

describe("gaps between cars", () => {
  it("adds up from car to car", () => {
    let compared = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const race = startRace(setup(seed), {});
      play(race, 45, () => {
        const { board, drivers } = raceView(race);
        board.forEach((row, i) => {
          if (i > 0 && row.interval) {
            expect(row.interval).toMatch(/^(\+(\d+\.\d|\d+ laps?)|–)$/);
          }
        });
        for (const d of drivers) {
          const i = board.findIndex((r) => r.driverId === d.driverId);
          if (d.out) {
            expect([d.ahead, d.behind, d.leader]).toEqual([null, null, null]);
            continue;
          }
          expect(d.ahead?.code).toBe(board[i - 1]?.code);
          expect(d.leader?.code).toBe(i > 0 ? board[0].code : undefined);
          if (d.behind) expect(d.behind.code).toBe(board[i + 1].code);
          if (board[i].interval) {
            const shown = (gap: string) => (gap === "–" ? gap : `+${gap}`);
            expect(shown(d.ahead!.gap)).toBe(board[i].interval);
            expect(shown(d.leader!.gap)).toBe(board[i].gap);
            compared++;
          }
        }
      });
    }
    expect(compared).toBeGreaterThan(500);
  });

  it("takes every time at a line, and keeps it until the next one", () => {
    const race = startRace(setup(3), {});
    const shown = new Map<string, { line: number; times: unknown }>();
    let [kept, renewed] = [0, 0];
    const order = () =>
      raceView(race)
        .board.map((row) => row.driverId)
        .join();
    let before = "";
    play(race, 4, () => {
      // A new car ahead is a new gap, wherever on the lap it happens.
      const now = order();
      const same = now === before;
      before = now;
      for (const d of raceView(race).drivers) {
        if (d.out || d.home || d.ahead?.inPits || d.behind?.inPits) continue;
        const line = lastLine(placeOf(race, carOf(race, d.driverId)));
        const times = {
          ahead: d.ahead?.gap,
          leader: d.leader?.gap,
          trend: d.ahead?.trend,
          lastLap: d.lastLap,
        };
        const was = shown.get(d.driverId);
        if (was && same && was.line === line) {
          expect(times).toEqual(was.times);
          kept++;
        } else if (was && line > was.line && line > 2) {
          expect(times.lastLap).not.toEqual(
            (was.times as typeof times).lastLap,
          );
          renewed++;
        }
        shown.set(d.driverId, { line, times });
      }
    });
    expect(kept).toBeGreaterThan(300);
    // Three times a lap for each car.
    expect(renewed).toBeGreaterThan(200);
  });

  it("knows whether a gap grows, from laps already seen", () => {
    const race = startRace(setup(3), {});
    let checked = 0;
    play(race, 30, () => {
      const lap = lapsDone(race);
      for (const d of raceView(race).drivers) {
        if (!d.leader || d.leader.trend === null) continue;
        const rowsOf = (l: number) =>
          race.state.laps.find((r) => r.driverId === d.driverId && r.lap === l);
        const quick = race.state.cars.find(
          (c) => c.entry.driver.code === d.leader!.code,
        )!.entry.driver.id;
        const times = (id: string) =>
          race.legs[id].filter((leg) => leg.end <= race.clock);
        const n = Math.min(times(quick).length, times(d.driverId).length);
        expect(n).toBeLessThanOrEqual(lap + 1);
        expect(rowsOf(n)).toBeTruthy();
        // It can never be steeper than the biggest change in one lap.
        const changes = [n, n - 1, n - 2, n - 3, n - 4]
          .filter((i) => i >= 0 && race.legs[quick][i])
          .filter((i) => race.legs[d.driverId][i])
          .map((i) => {
            const gap = (k: number) =>
              k < 0
                ? 0
                : race.legs[d.driverId][k].end - race.legs[quick][k].end;
            return gap(i) - gap(i - 1);
          });
        expect(d.leader.trend).toBeLessThanOrEqual(Math.max(...changes) + 1e-6);
        expect(d.leader.trend).toBeGreaterThanOrEqual(
          Math.min(...changes) - 1e-6,
        );
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(50);
  });
});

describe("weather and track", () => {
  const wetRaces = Array.from({ length: 160 }, (_, i) => i + 1).filter((n) =>
    createWeather(n, setup(n, n % 23).track).some((w) => w.rain > 0),
  );

  it("shows rain only once it falls, partway around a lap", () => {
    let checked = 0;
    for (const seed of wetRaces.slice(0, 30)) {
      const race = startRace(setup(seed, seed % 23), {});
      const { weather } = race.state;
      const first = weather.findIndex((w) => w.rain > 0);
      if (first < 1) continue;
      const { at } = weather[first].change!;
      play(race, 9, () => {
        if (race.state.lap > first) return;
        const [leader] = race.state.order;
        const around = placeOf(race, leader).distance;
        const { conditions, messages, forecast } = raceView(race);
        const told = messages.some((m) => m.text.includes("drops of rain"));
        if (around < first - 1 + at - 0.01) {
          expect(conditions).toMatchObject({
            sky: "No rain",
            look: "Dry",
            trend: "steady",
            range: [100, 100],
            suits: ["slicks"],
            soon: null,
          });
          expect(told).toBe(false);
          // Nothing but the forecast, which never names the lap.
          expect(
            forecast.skies.every((s) => s.sky === "No rain" || s.chance),
          ).toBe(true);
        } else if (around > first - 1 + at + 0.01) {
          expect(conditions.sky).not.toBe("No rain");
          expect(told).toBe(true);
          checked++;
        }
      });
    }
    expect(checked).toBeGreaterThan(5);
  });

  it("gives a judgment of a wet track, not a measurement", () => {
    let [views, covered, unsure] = [0, 0, 0];
    for (const seed of wetRaces.slice(0, 30)) {
      const race = startRace(setup(seed, seed % 23), {});
      play(race, 60, () => {
        const { conditions } = raceView(race);
        const { wetness } = race.state.weather[race.state.lap];
        const [from, to] = conditions.range;
        if (wetness < 0.05 || from === to) return;
        views++;
        expect(to - from).toBeGreaterThanOrEqual(2);
        const dry = (1 - wetness) * 100;
        if (dry >= from - 5 && dry <= to + 5) covered++;
        if (conditions.suits.length > 1) unsure++;
      });
    }
    expect(views).toBeGreaterThan(100);
    // Usually about right, sometimes wrong, and often too close to call.
    expect(covered / views).toBeGreaterThan(0.7);
    expect(covered / views).toBeLessThan(0.99);
    expect(unsure / views).toBeGreaterThan(0.1);
  });

  it("lets the player compare lap times on different tires", () => {
    let both = 0;
    for (const seed of wetRaces.slice(0, 30)) {
      const race = startRace(setup(seed, seed % 23), {});
      play(race, 60, () => {
        const { pace } = raceView(race).conditions;
        const times = pace.map((p) => p.time);
        expect(times).toEqual(times.toSorted((a, b) => a - b));
        if (pace.length > 1) both++;
      });
    }
    expect(both).toBeGreaterThan(10);
  });

  it("tells how much quicker one kind of tires is than the next", () => {
    const order = ["wet", "intermediate", "slicks"];
    const [right, moves]: boolean[][] = [[], []];
    let alone = 0;
    for (const seed of wetRaces.slice(0, 30)) {
      const race = startRace(setup(seed, seed % 23), {});
      play(race, 60, () => {
        const { pace, gaps, onlyTires } = raceView(race).conditions;
        if (onlyTires) {
          expect(pace.map((p) => p.tires)).toEqual([onlyTires]);
          expect(gaps).toEqual([]);
          alone++;
        }
        if (gaps.length === 0) return;
        expect(gaps).toHaveLength(pace.length - 1);
        const { wetness } = race.state.weather[lapsDone(race)];
        for (const { quicker, slower, seconds, change } of gaps) {
          const of = (tires: string) => pace.find((p) => p.tires === tires)!;
          expect(seconds).toBeCloseTo(of(slower).time - of(quicker).time);
          expect(seconds).toBeGreaterThanOrEqual(0);
          if (pace.length === 3) {
            const places = [order.indexOf(quicker), order.indexOf(slower)];
            expect(Math.abs(places[0] - places[1])).toBe(1);
          }
          if (change !== null) moves.push(change !== 0);
          // A clear gap points to the tires that suit the track.
          const cost = (tires: string) =>
            compoundPenalty(
              tires === "slicks" ? "medium" : (tires as Compound),
              wetness,
            );
          if (seconds > 2) right.push(cost(quicker) < cost(slower));
        }
      });
    }
    expect(alone).toBeGreaterThan(10);
    expect(moves.filter(Boolean).length).toBeGreaterThan(10);
    expect(right.length).toBeGreaterThan(10);
    expect(right.filter(Boolean).length / right.length).toBeGreaterThan(0.9);
  });

  it("shows no gap between tires from a lap behind the safety car", () => {
    let checked = 0;
    for (const seed of wetRaces) {
      const race = startRace(setup(seed, seed % 23), {});
      play(race, 60, () => {
        const { conditions } = race.state;
        const lap = lapsDone(race);
        const slow = [lap, lap - 1].every((n) => conditions[n - 1]?.safetyCar);
        if (!slow) return;
        const view = raceView(race).conditions;
        expect(view.gaps).toEqual([]);
        if (view.pace.length > 1) checked++;
      });
    }
    expect(checked).toBeGreaterThan(0);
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

describe("with both of the player's cars out", () => {
  it("runs to the same end as watching the rest would", () => {
    let early = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const race = startRace(setup(seed), {});
      while (!race.over && !bothOut(race)) {
        playOn(race, 7);
        for (const { id, options, advice } of openDecisions(race)) {
          answer(race, id, options.includes("retire") ? "retire" : advice!);
        }
      }
      if (race.over) continue;
      early++;
      // Nothing is given away: both have been seen to stop.
      const out = raceView(race).drivers.map((driver) => driver.out);
      expect(out).not.toContain(null);

      const watched = play(tryOut(race, () => {}));
      runToEnd(race);
      expect(race.over).toBe(true);
      expect(createReport(race.state)).toEqual(createReport(watched.state));
      expect(race.orders).toEqual(watched.orders);
      expect(raceView(race).results).not.toBeNull();
    }
    expect(early).toBeGreaterThan(3);
  });

  it("goes on for as long as one of them is running", () => {
    const race = startRace(setup(1), {});
    expect(bothOut(race)).toBe(false);
    carOf(race, race.state.setup.playerDriverIds![0]).retired = "Engine";
    play(race, 60, () => expect(bothOut(race)).toBe(false));
  });
});
