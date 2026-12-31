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
import { between, roundTo, shuffle } from "./random.ts";
import { firstSponsorOffers, type SponsorOffer } from "./sponsors.ts";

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
}

export interface Offers {
  sponsors: SponsorOffer[];
  engines: EngineOffer[];
  directors: TechnicalDirector[];
  /** Five for each seat, with nobody in both lists. */
  drivers: [DriverOffer[], DriverOffer[]];
}

function directorOffers(rng: Rng): TechnicalDirector[] {
  const names = shuffle(DIRECTOR_NAMES, rng);
  const temperaments = shuffle(DIRECTOR_TEMPERAMENTS, rng);
  return [42, 52, 61, 70, 80].map((middle, i) => {
    const skill = Math.round(between(rng, middle - 4, middle + 4));
    // Talent gets expensive quickly: about $1.3M at 42 and $8M at 80.
    const salary = 8_000_000 * (skill / 80) ** 2.8 * between(rng, 0.9, 1.1);
    return {
      name: names[i],
      skill,
      salary: roundTo(salary, 100_000),
      temperament: temperaments[i],
    };
  });
}

function driverOffers(rng: Rng): [DriverOffer[], DriverOffer[]] {
  const seats: [DriverOffer[], DriverOffer[]] = [[], []];
  for (const type of Object.keys(DRIVER_TYPES) as DriverType[]) {
    const drivers = shuffle(
      DRIVER_POOL.filter((d) => DRIVER_POOL_TYPES[d.id] === type),
      rng,
    );
    const { salary, seasons } = DRIVER_TYPES[type];
    seats.forEach((offers, seat) => {
      const driver = drivers[seat];
      const guess = driver.potential + Math.round(between(rng, -2, 2));
      offers.push({
        driver,
        type,
        salary: roundTo(between(rng, ...salary), 100_000),
        seasons,
        pointsBonus: roundTo(between(rng, 100_000, 300_000), 50_000),
        potential: [guess - 3, Math.min(99, guess + 3)],
      });
    });
  }
  return seats;
}

/** Everything on the table before the first race. The same seed gives the same offers. */
export function createOffers(seed: number): Offers {
  return {
    sponsors: firstSponsorOffers(rngFor(seed, 200)),
    engines: ENGINE_OFFERS,
    directors: directorOffers(rngFor(seed, 201)),
    drivers: driverOffers(rngFor(seed, 202)),
  };
}
