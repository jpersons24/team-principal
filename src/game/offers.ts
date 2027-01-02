import { DRIVER_POOL } from "../data/drivers.ts";
import {
  DIRECTOR_NAMES,
  DIRECTOR_TEMPERAMENTS,
  DRIVER_POOL_TYPES,
  DRIVER_TYPES,
  ENGINE_OFFERS,
  type DriverType,
  type EngineOffer,
} from "../data/economy.ts";
import { rngFor, type Rng } from "../sim/rng.ts";
import type { Driver, TechnicalDirector } from "../sim/types.ts";
import { prices, salaryAt } from "./prices.ts";
import { between, roundTo, shuffle } from "./random.ts";
import { primaryOffers, type SponsorOffer } from "./sponsors.ts";

export interface DriverOffer {
  driver: Driver;
  type: DriverType;
  /** For a season. Negative when the driver's backers pay the team. */
  salary: number;
  seasons: number;
  /** Paid to the driver for each points finish. */
  pointsBonus: number;
  /** The scouts' guess, not the real figure. */
  potential: [number, number];
  /** Already drives for the team, with or without a contract for next season. */
  current?: "under-contract" | "contract-ended";
}

export interface Offers {
  sponsors: SponsorOffer[];
  engines: EngineOffer[];
  directors: TechnicalDirector[];
  /** One pool for both seats. In a winter it starts with the team's own two. */
  drivers: DriverOffer[];
}

/** An engine at today's prices. */
export const priced = (offer: EngineOffer): EngineOffer => ({
  ...offer,
  cost: offer.cost * prices.engines,
});

/** Every two drivers who could race together. */
export const driverPairs = ({ drivers }: Offers) =>
  drivers.flatMap((first, i) =>
    drivers.slice(i + 1).map((second) => [first, second] as const),
  );

/** Talent gets expensive quickly: about $1.3M at 42 and $8M at 80. */
export const directorSalary = (skill: number) =>
  8_000_000 * (skill / 80) ** 2.8 * prices.salaries;

export function directorOffers(rng: Rng): TechnicalDirector[] {
  const names = shuffle(DIRECTOR_NAMES, rng);
  const temperaments = shuffle(DIRECTOR_TEMPERAMENTS, rng);
  return [42, 52, 61, 70, 80].map((middle, i) => {
    const skill = Math.round(between(rng, middle - 4, middle + 4));
    const salary = directorSalary(skill) * between(rng, 0.9, 1.1);
    return {
      name: names[i],
      skill,
      salary: roundTo(salary, 100_000),
      temperament: temperaments[i],
    };
  });
}

export function guessPotential(driver: Driver, rng: Rng): [number, number] {
  const guess = driver.potential + Math.round(between(rng, -2, 2));
  return [guess - 3, Math.min(99, guess + 3)];
}

/** Two of each type. */
function driverOffers(rng: Rng): DriverOffer[] {
  const offers: DriverOffer[] = [];
  for (const type of Object.keys(DRIVER_TYPES) as DriverType[]) {
    const drivers = shuffle(
      DRIVER_POOL.filter((d) => DRIVER_POOL_TYPES[d.id] === type),
      rng,
    );
    const { salary, seasons } = DRIVER_TYPES[type];
    for (const driver of drivers.slice(0, 2)) {
      offers.push({
        driver,
        type,
        salary: roundTo(salaryAt(between(rng, ...salary)), 100_000),
        seasons,
        pointsBonus: roundTo(between(rng, 100_000, 300_000), 50_000),
        potential: guessPotential(driver, rng),
      });
    }
  }
  return offers;
}

/** Everything on the table before the first race. The same seed gives the same offers. */
export function createOffers(seed: number): Offers {
  return {
    sponsors: primaryOffers(rngFor(seed, 200)),
    engines: ENGINE_OFFERS.map(priced),
    directors: directorOffers(rngFor(seed, 201)),
    drivers: driverOffers(rngFor(seed, 202)),
  };
}
