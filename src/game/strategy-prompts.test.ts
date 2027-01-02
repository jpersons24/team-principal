import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import { createReport, DISQUALIFIED } from "@/sim/race";
import type { Incident, Proposal, RaceSetup } from "@/sim/race-types";
import { createEntries } from "@/sim/season";
import { isUnsettled } from "./conditions";
import {
  answer,
  callIn,
  carOf,
  currentPlan,
  openDecisions,
  playOn,
  setPace,
  setStints,
  startRace,
  tryOut,
  type LiveRace,
} from "./race-day";
import { describeCall, describeDecision } from "./race-messages";
import { raceView } from "./race-view";
import { weighAnswers } from "./what-if";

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

/** Plays on, taking the advice, until a decision is the one wanted. */
function playUntil(
  race: LiveRace,
  wanted: (incident: Incident) => boolean,
): Incident | null {
  while (!race.over) {
    playOn(race, 40);
    for (const incident of openDecisions(race)) {
      if (wanted(incident)) return incident;
      answer(race, incident.id, incident.advice!);
    }
  }
  return null;
}

const about = (reason: Proposal["reason"]) => (incident: Incident) =>
  incident.proposal?.reason === reason && incident.driverIds[0] === id;

const planOf = (race: LiveRace, driverId = id) =>
  currentPlan(race, driverId).map(({ compound, endLap }) => ({
    compound,
    endLap,
  }));

/** A race in which this driver has one set of tires to the finish. */
function oneSet(seed: number): LiveRace {
  const race = startRace(setup(seed), {});
  const { laps } = race.state.setup.track;
  const { compound } = carOf(race, id);
  setStints(race, id, [{ compound, endLap: laps }]);
  return race;
}

describe("strategy prompts", () => {
  it("never stops one of the player's cars without a plan or a yes", () => {
    for (let seed = 1; seed <= 24; seed++) {
      const race = startRace(setup(seed), {});
      const planned = new Set<string>();
      while (!race.over) {
        playOn(race, 15);
        for (const i of openDecisions(race)) {
          // No to everything, other than what is broken.
          const no = i.options.find((o) => o === "hold" || o === "keep-plan");
          answer(race, i.id, no ?? "carry-on");
        }
        for (const driverId of SAMPLE_PLAYER_TEAM.driverIds) {
          const [first, next] = planOf(race, driverId);
          if (next) planned.add(`${driverId} ${first.endLap}`);
        }
      }
      for (const { driverId, lap } of race.state.pitStops) {
        if (!SAMPLE_PLAYER_TEAM.driverIds.includes(driverId)) continue;
        expect(planned.has(`${driverId} ${lap}`)).toBe(true);
      }
      expect(race.state.movedStops).toEqual([]);
    }
  });

  it("shows for each answer the plan that the driver then goes on to", () => {
    let checked = 0;
    for (let seed = 1; seed <= 46; seed++) {
      const race = startRace(setup(seed), {});
      while (!race.over) {
        playOn(race, 300);
        for (const incident of openDecisions(race)) {
          const driverId = incident.driverIds[0];
          for (const [option, outlook] of weighAnswers(race, incident)) {
            const copy = tryOut(race, (r) => answer(r, incident.id, option));
            const at = outlook.plan[0].endLap;
            const plan = () =>
              currentPlan(copy, driverId).filter((s) => s.endLap >= at);
            expect(plan()).toEqual(outlook.plan);
            if (openDecisions(copy).length > 0) continue;
            playOn(copy, 0.01);
            const strip = (stints: typeof outlook.plan) =>
              stints.map((s) => `${s.compound} ${s.endLap}`);
            expect(strip(plan())).toEqual(strip(outlook.plan));
            checked++;
          }
          answer(race, incident.id, incident.advice!);
        }
      }
    }
    expect(checked).toBeGreaterThan(150);
  });

  it("puts tires and time on every choice about a stop", () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const race = startRace(setup(seed), {});
      while (!race.over) {
        playOn(race, 300);
        for (const incident of openDecisions(race)) {
          const card = describeDecision(race, incident);
          expect(card.choices.filter((c) => c.advised)).toHaveLength(1);
          if (weighAnswers(race, incident).size > 0) {
            kinds.add(incident.proposal?.reason ?? incident.kind);
            for (const { option, strategy, advised } of card.choices) {
              if (option === "retire") continue;
              expect(strategy!.now).toMatch(/^New |stay on$/);
              expect(strategy!.time).toMatch(
                /faster|slower|same time|close to call/,
              );
              // No exact promises while the track is changing.
              if (isUnsettled(race)) expect(strategy!.time).not.toMatch(/\d/);
              if (advised) expect(strategy!.news).not.toBe("bad");
            }
          }
          answer(race, incident.id, incident.advice!);
        }
      }
    }
    expect([...kinds]).toEqual(
      expect.arrayContaining(["safety-car", "weather-change", "traffic"]),
    );
  });

  it("asks once about worn tires, and leaves them on if told to", () => {
    let asked = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const race = startRace(setup(seed), {});
      setPace(race, id, "push");
      const incident = playUntil(race, about("worn-tires"));
      if (!incident) continue;
      asked++;
      const plan = planOf(race);
      const stops = [...carOf(race, id).stops];
      const copy = tryOut(race, (r) => answer(r, incident.id, "new-plan"));
      expect(planOf(copy)[0].endLap).toBe(incident.lap + 1);
      answer(race, incident.id, "keep-plan");
      expect(planOf(race)).toEqual(plan);
      for (let lap = 0; lap < 3 && !race.over; lap++) {
        playOn(race, 80);
        for (const i of openDecisions(race)) {
          expect(about("worn-tires")(i)).toBe(false);
          answer(race, i.id, i.options.at(-1)!);
        }
      }
      expect(carOf(race, id).stops.filter((l) => l < plan[0].endLap)).toEqual(
        stops,
      );
    }
    expect(asked).toBeGreaterThan(2);
  });

  it("disqualifies a driver who refuses a second kind of tires", () => {
    let refused = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const race = oneSet(seed);
      const keep = (i: Incident) =>
        i.driverIds[0] === id && !about("second-tires")(i);
      let incident: Incident | null = null;
      while (!race.over && !incident) {
        playOn(race, 40);
        for (const i of openDecisions(race)) {
          if (about("second-tires")(i)) incident = i;
          else
            answer(
              race,
              i.id,
              keep(i)
                ? (i.options.find((o) => o === "hold" || o === "keep-plan") ??
                    "carry-on")
                : i.advice!,
            );
        }
      }
      if (!incident) continue;
      refused++;
      const card = describeDecision(race, incident);
      const [yes, no] = card.choices;
      expect(yes).toMatchObject({ advised: true, option: "new-plan" });
      expect(yes.strategy!.tires).not.toBe(no.strategy!.tires);
      expect(no.effect).toContain("disqualified");

      const agrees = tryOut(race, (r) => answer(r, incident.id, "new-plan"));
      playUntil(agrees, () => false);
      const rowOf = (r: LiveRace) =>
        createReport(r.state).results.find((row) => row.driverId === id)!;
      expect(rowOf(agrees).retired).not.toBe(DISQUALIFIED);

      answer(race, incident.id, "keep-plan");
      playUntil(race, () => false);
      if (carOf(race, id).retired) continue;
      expect(rowOf(race)).toMatchObject({ retired: DISQUALIFIED, points: 0 });
      expect(raceView(race).messages[0].text).toBeTruthy();
    }
    expect(refused).toBeGreaterThan(2);
  });

  it("lets a later edit replace a plan that was agreed to", () => {
    let checked = 0;
    for (let seed = 1; seed <= 60 && checked < 3; seed++) {
      const race = startRace(setup(seed), {});
      const incident = playUntil(race, about("traffic"));
      if (!incident) continue;
      answer(race, incident.id, "new-plan");
      const { laps } = race.state.setup.track;
      const { compound } = carOf(race, id);
      setStints(race, id, [{ compound, endLap: laps }]);
      expect(planOf(race)).toEqual([{ compound, endLap: laps }]);
      checked++;
    }
    expect(checked).toBe(3);
  });

  it("does not touch the race while the player thinks", () => {
    const race = startRace(setup(3), {});
    playOn(race, 81 * 6);
    const twin = startRace(setup(3), {});
    playOn(twin, 81 * 6);
    const card = describeCall(race, id, "hard")!;
    expect(card.choices[0].strategy!.tires).toBe("hard");
    playUntil(race, () => false);
    playUntil(twin, () => false);
    expect(createReport(race.state)).toEqual(createReport(twin.state));
    const again = startRace(setup(3), {});
    playOn(again, 81 * 6);
    callIn(again, id, "hard");
    expect(planOf(again)[1].compound).toBe("hard");
  });
});
