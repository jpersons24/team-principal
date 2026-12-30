import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";
import {
  advanceLap,
  createRace,
  createReport,
  POINTS,
  simulateRace,
} from "@/sim/race";
import type { RaceSetup } from "@/sim/race-types";
import { createEntries } from "@/sim/season";
import { isDry } from "@/sim/tires";
import type { RacePlan } from "@/sim/types";

const entries = createEntries(
  [...RIVAL_TEAMS, SAMPLE_PLAYER_TEAM],
  [...RACE_DRIVERS, ...DRIVER_POOL],
);
const [player, teammate] = SAMPLE_PLAYER_TEAM.driverIds;

const setup = (seed: number, round = 1): RaceSetup => ({
  seed,
  track: CALENDAR_2026[round - 1],
  entries,
  playerDriverIds: [player, teammate],
});

const reports = CALENDAR_2026.flatMap((_, i) =>
  [1, 2, 3].map((n) => simulateRace(setup(i * 10 + n, i + 1))),
);

describe("simulateRace", () => {
  it("gives the same race for the same seed, and a different one otherwise", () => {
    expect(simulateRace(setup(5))).toEqual(simulateRace(setup(5)));
    expect(simulateRace(setup(5)).laps).not.toEqual(
      simulateRace(setup(6)).laps,
    );
  });

  it("classifies all 24 cars in order", () => {
    for (const { results, trackId } of reports) {
      const track = CALENDAR_2026.find((t) => t.id === trackId)!;
      expect(results.map((r) => r.position)).toEqual(
        Array.from({ length: 24 }, (_, i) => i + 1),
      );
      expect(new Set(results.map((r) => r.grid)).size).toBe(24);
      expect(results[0].lapsCompleted).toBe(track.laps);
      expect(results.slice(0, 10).map((r) => r.points)).toEqual(POINTS);
      const finishers = results.filter((r) => !r.retired);
      finishers.slice(1).forEach((row, i) => {
        const ahead = finishers[i];
        expect(row.lapsCompleted).toBeLessThanOrEqual(ahead.lapsCompleted);
        if (row.lapsCompleted === ahead.lapsCompleted) {
          expect(row.totalTime).toBeGreaterThanOrEqual(ahead.totalTime);
        }
      });
    }
  });

  it("records every lap, and the laps add up to the race time", () => {
    for (const report of reports) {
      for (const row of report.results) {
        const laps = report.laps.filter((l) => l.driverId === row.driverId);
        expect(laps).toHaveLength(row.lapsCompleted);
        const total = laps.reduce((sum, l) => sum + l.time, 0);
        expect(total).toBeCloseTo(row.totalTime, 3);
        expect(laps.every((l) => Number.isFinite(l.time) && l.time > 50)).toBe(
          true,
        );
      }
    }
  });

  it("makes every finisher use two compounds in a dry race", () => {
    const dry = reports.filter((r) => r.conditions.every((c) => !c.wetness));
    expect(dry.length).toBeGreaterThan(20);
    for (const report of dry) {
      for (const row of report.results.filter(
        (r) => !r.retired && r.lapsDown === 0,
      )) {
        const stops = report.pitStops.filter(
          (s) => s.driverId === row.driverId,
        );
        const used = new Set(stops.flatMap((s) => [s.from, s.to]));
        expect(used.size, `${report.seed} ${row.driverId}`).toBeGreaterThan(1);
        expect([...used].every(isDry)).toBe(true);
      }
    }
  });

  it("answers every decision", () => {
    const asked = reports
      .flatMap((r) => r.incidents)
      .filter((i) => i.options.length > 0);
    expect(asked.length).toBeGreaterThan(0);
    for (const i of asked) expect(i.options).toContain(i.decision);
  });
});

describe("safety cars", () => {
  /** Who was out, or what was on the track, on the lap it was called. */
  it("always has a cause, and every crash brings one out", () => {
    const reasons = new Set<string>();
    let crashes = 0;
    for (const { safetyCars, incidents, conditions, trackId } of reports) {
      const { laps } = CALENDAR_2026.find((t) => t.id === trackId)!;
      const outOn = (lap: number) => conditions[lap - 1]?.safetyCar ?? false;
      for (const { lap, reason, driverId } of safetyCars) {
        reasons.add(reason);
        expect(outOn(lap + 1)).toBe(true);
        if (reason === "debris" && !driverId) continue;
        const kinds = reason === "debris" ? ["damage", "puncture"] : [reason];
        expect(
          incidents.some(
            (i) =>
              i.lap === lap &&
              i.driverIds[0] === driverId &&
              kinds.includes(i.kind),
          ),
        ).toBe(true);
      }
      conditions.forEach(({ lap, safetyCar }) => {
        if (!safetyCar || outOn(lap - 1)) return;
        expect(safetyCars.some((c) => c.lap === lap - 1)).toBe(true);
      });
      for (const { kind, lap } of incidents) {
        if (kind !== "crash" || lap >= laps - 1) continue;
        crashes++;
        expect(outOn(lap + 1)).toBe(true);
      }
    }
    expect(crashes).toBeGreaterThan(20);
    expect(reasons).toEqual(new Set(["crash", "breakdown", "debris"]));
  });
});

describe("pit wall", () => {
  it("only changes the luck of the car whose strategy changed", () => {
    const plan: RacePlan = {
      style: "aggressive",
      stints: [
        { compound: "soft", endLap: 12 },
        { compound: "medium", endLap: 35 },
        { compound: "soft", endLap: 58 },
      ],
    };
    const before = simulateRace(setup(8));
    const after = simulateRace({ ...setup(8), plans: { [player]: plan } });
    const grid = (r: typeof before) =>
      Object.fromEntries(r.results.map((x) => [x.driverId, x.grid]));
    expect(grid(after)).toEqual(grid(before));
    const strategy = after.strategy.find((s) => s.driverId === player)!;
    expect(strategy.plannedStops).toEqual([12, 35]);
    expect(after.laps).not.toEqual(before.laps);
  });

  it("obeys a call to pit and a change of pace", () => {
    const race = createRace(setup(4));
    advanceLap(race);
    advanceLap(race, { pit: { [player]: "hard" }, pace: { [player]: "push" } });
    expect(race.pitStops).toContainEqual(
      expect.objectContaining({ driverId: player, lap: 2, to: "hard" }),
    );
    expect(race.cars.find((c) => c.entry.driver.id === player)!.pace).toBe(
      "push",
    );
    expect(() => createReport(race)).toThrow();
  });

  it("waits for the player, then follows their answer over the advice", () => {
    for (let seed = 1; seed < 200; seed++) {
      const race = createRace(setup(seed));
      while (!race.finished) {
        const damage = race.pending.find((i) => i.options.includes("retire"));
        if (!damage) {
          advanceLap(race);
          continue;
        }
        const [id] = damage.driverIds;
        expect([player, teammate]).toContain(id);
        expect(damage.decision).toBeUndefined();
        advanceLap(race, { decisions: { [damage.id]: "retire" } });
        expect(damage.decision).toBe("retire");
        expect(race.order.some((c) => c.entry.driver.id === id)).toBe(false);
        return;
      }
    }
    throw new Error("No incident to decide in 200 races.");
  });
});
