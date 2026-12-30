import { DRIVER_POOL } from "../data/drivers.ts";
import {
  DIRECTOR_NAMES,
  DIRECTOR_TEMPERAMENTS,
  DRIVER_POOL_TYPES,
  DRIVER_TYPES,
  ENGINE_OFFERS,
  PRIMARY_SPONSOR_PAY,
  SPONSOR_NAMES,
  type DriverType,
  type EngineOffer,
} from "../data/economy.ts";
import { rngFor, type Rng } from "../sim/rng.ts";
import type {
  Driver,
  SponsorContract,
  TechnicalDirector,
} from "../sim/types.ts";

export interface SponsorOffer {
  id: string;
  style: string;
  contract: SponsorContract;
}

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

const between = (rng: Rng, low: number, high: number) =>
  low + rng() * (high - low);

const roundTo = (value: number, step: number) =>
  Math.round(value / step) * step;

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Finishing at all counts as a top 24. */
const ANY_FINISH = 24;

const SPONSOR_STYLES = [
  {
    style: "Safe",
    pay: 0.6,
    length: 12,
    target: (races: number) => ({
      position: ANY_FINISH,
      times: Math.ceil(races * 0.7),
    }),
  },
  {
    style: "Steady",
    pay: 0.8,
    length: 18,
    target: (races: number) => ({
      position: 15,
      times: Math.floor(races / 6),
    }),
  },
  {
    style: "Balanced",
    pay: 1,
    length: 12,
    target: () => ({ position: 15, times: 2 }),
  },
  {
    style: "Ambitious",
    pay: 1.3,
    length: 10,
    target: () => ({ position: 12, times: 1 }),
  },
  {
    style: "High stakes",
    pay: 1.75,
    length: 6,
    target: () => ({ position: 10, times: 1 }),
  },
];

function sponsorOffers(rng: Rng): SponsorOffer[] {
  const names = shuffle(SPONSOR_NAMES, rng);
  return SPONSOR_STYLES.map(({ style, pay, length, target }, i) => {
    const payPerRace = roundTo(
      PRIMARY_SPONSOR_PAY * pay * between(rng, 0.92, 1.08),
      10_000,
    );
    const races = length + Math.floor(between(rng, -1, 2));
    const renewalCondition = target(races);
    return {
      id: names[i],
      style,
      contract: {
        sponsor: names[i],
        slot: "primary",
        signingFee: roundTo(payPerRace * between(rng, 1.6, 2.4), 50_000),
        payPerRace,
        bonus: {
          target: {
            position: Math.min(15, renewalCondition.position),
            times: 1,
          },
          amount: roundTo(payPerRace * between(rng, 0.4, 0.7), 50_000),
        },
        renewalCondition,
        lengthInRaces: races,
        racesLeft: races,
        targetHits: 0,
      },
    };
  });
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
    sponsors: sponsorOffers(rngFor(seed, 200)),
    engines: ENGINE_OFFERS,
    directors: directorOffers(rngFor(seed, 201)),
    drivers: driverOffers(rngFor(seed, 202)),
  };
}
