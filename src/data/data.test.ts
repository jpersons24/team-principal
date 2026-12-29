import { describe, expect, it } from "vitest";
import { DRIVER_POOL, RACE_DRIVERS } from "@/data/drivers";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "@/data/teams";
import { CALENDAR_2026 } from "@/data/tracks";

const unique = (values: string[]) => new Set(values).size === values.length;

describe("2026 data", () => {
  it("has 11 rivals, 22 race drivers, 15 reserves and 23 races", () => {
    expect(RIVAL_TEAMS).toHaveLength(11);
    expect(RACE_DRIVERS).toHaveLength(22);
    expect(DRIVER_POOL).toHaveLength(15);
    expect(CALENDAR_2026).toHaveLength(23);
  });

  it("gives every race driver exactly one rival seat", () => {
    const seats = RIVAL_TEAMS.flatMap((team) => team.driverIds);
    expect(seats.toSorted()).toEqual(RACE_DRIVERS.map((d) => d.id).toSorted());
    const pool = DRIVER_POOL.map((d) => d.id);
    expect(SAMPLE_PLAYER_TEAM.driverIds.every((id) => pool.includes(id))).toBe(
      true,
    );
  });

  it("uses unique ids and ratings from 0 to 100", () => {
    const drivers = [...RACE_DRIVERS, ...DRIVER_POOL];
    expect(unique(drivers.map((d) => d.id))).toBe(true);
    expect(unique(CALENDAR_2026.map((t) => t.id))).toBe(true);
    for (const { ratings, potential } of drivers) {
      const values = Object.values(ratings);
      expect(values.every((v) => v >= 0 && v <= 100)).toBe(true);
      const overall = values.reduce((a, b) => a + b, 0) / values.length;
      expect(potential).toBeGreaterThanOrEqual(overall);
    }
  });

  it("runs in date order, with the fewest laps that pass the minimum distance", () => {
    const dates = CALENDAR_2026.map((t) => t.date);
    expect(dates).toEqual(dates.toSorted());
    for (const track of CALENDAR_2026) {
      const minimum = track.id === "monaco" ? 260 : 305;
      expect(track.laps, track.id).toBe(Math.ceil(minimum / track.lengthKm));
    }
  });
});
