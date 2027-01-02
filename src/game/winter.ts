import { DRIVER_POOL, RACE_DRIVERS } from "../data/drivers.ts";
import {
  DRIVER_POOL_TYPES,
  DRIVER_TYPES,
  ENGINE_OFFERS,
  NUMBER_ONE_DISCOUNT,
  NUMBER_ONE_TEAMMATE_MORALE,
  STARTING_MORALE,
  type DriverType,
  type EngineOffer,
} from "../data/economy.ts";
import { PAID_BACK, TOP_UP } from "../data/rescue.ts";
import { RIVAL_TEAMS } from "../data/teams.ts";
import {
  AGING,
  AGING_SPREAD,
  BACKED_UP_TO,
  CAR_KEEPS,
  ENGINE_MOST,
  ENGINE_PRICE,
  ENGINE_SPREAD,
  MOST_AGED,
  PLACE_MONEY,
  RELEASE_SHARE,
  RIVAL_CAR_SPREAD,
  SALARY,
  STAR_FROM,
  YOUNG,
} from "../data/winter.ts";
import { gaussian, rngFor, type Rng } from "../sim/rng.ts";
import { yearSeed } from "../sim/season.ts";
import type {
  Choices,
  Driver,
  DriverContract,
  DriverRatings,
  MoneyLine,
  SaveGame,
  Team,
} from "../sim/types.ts";
import { noParts } from "./car-parts.ts";
import { newForm, overall } from "./driver-form.ts";
import { costPerRace } from "./facilities.ts";
import {
  directorOffers,
  directorSalary,
  driverPairs,
  guessPotential,
  priced,
  type DriverOffer,
  type Offers,
} from "./offers.ts";
import {
  budget,
  chosen,
  driverCost,
  isComplete,
  onlyDrops,
  startingAero,
  type Budget,
  type Seat,
} from "./opening.ts";
import { prices, salaryAt } from "./prices.ts";
import { between, roundTo, shuffle } from "./random.ts";
import { championship, isSeasonOver, racesToGo, total } from "./settle.ts";
import { winterWages } from "./staff.ts";
import { rested } from "./morale.ts";
import { appeal, primaryOffers } from "./sponsors.ts";

// Between two seasons the player reviews the last one and signs everyone for
// the next. Until that is done, the save still holds the finished season.

const limit = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));

const ownTeam = (save: SaveGame) =>
  save.teams.find((t) => t.id === save.playerTeamId)!;

const FIRST_RATINGS = new Map(
  [...RACE_DRIVERS, ...DRIVER_POOL].map((d) => [d.id, d.ratings]),
);

/** A winter older. Young drivers get better, and old ones slip. */
function aged(driver: Driver, season: number, rng: Rng): Driver {
  const age = season - driver.birthYear;
  const { by } = AGING.find(({ upTo }) => age <= upTo)!;
  const first = FIRST_RATINGS.get(driver.id) ?? driver.ratings;
  const ratings = { ...driver.ratings };
  for (const key of Object.keys(ratings) as (keyof DriverRatings)[]) {
    const now = ratings[key];
    const next = Math.round(now + by + gaussian(rng) * AGING_SPREAD);
    ratings[key] = limit(next, Math.min(now, first[key] - MOST_AGED), 99);
    // Nobody gets better than their potential allows.
    if (ratings[key] > now && overall(ratings) > driver.potential) {
      ratings[key] = now;
    }
  }
  return { ...driver, ratings };
}

/** What the team gets for its place, once the season is over. */
export const placeMoney = (place: number) =>
  (PLACE_MONEY[place - 1] ?? PLACE_MONEY.at(-1)!) * prices.placeMoney;

/** Seasons left on a contract once the season that just ended is taken off. */
const seasonsToCome = (contract: DriverContract) => contract.seasonsLeft - 1;

/** Everyone gets older, and the choices for the next season begin. */
function openWinter(save: SaveGame): SaveGame & { winter: Choices } {
  const { driverIds } = ownTeam(save);
  const next = save.season + 1;
  // Drivers under contract stay for now.
  const stays = (id: string) =>
    seasonsToCome(save.driverContracts[id]) > 0 ? id : null;
  const numberOne = driverIds.findIndex(
    (id) => save.driverContracts[id].status === "number-one" && stays(id),
  );
  return {
    ...save,
    version: save.version + 1,
    people: winterWages(save),
    crewTraining: 0,
    // The player's own drivers change with their results instead.
    drivers: save.drivers.map((driver, i) =>
      driverIds.includes(driver.id)
        ? driver
        : aged(driver, next, rngFor(yearSeed(save.seed, next), 410, i)),
    ),
    winter: {
      sponsor: null,
      engine: null,
      director: save.technicalDirector.name,
      drivers: [stays(driverIds[0]), stays(driverIds[1])],
      numberOne: numberOne < 0 ? null : (numberOne as Seat),
    },
  };
}

/**
 * Closes the season. A team that cannot pay for even the cheapest line-up and
 * one race is over for good. Any other can always finish its winter.
 */
export function startWinter(save: SaveGame): SaveGame {
  if (!isSeasonOver(save) || save.winter || save.ended) return save;
  const winter = openWinter(save);
  return leftAfterWinter(winter) < 0
    ? { ...save, version: save.version + 1, ended: true }
    : winter;
}

/** Engines move up and down a little every year, and so do their prices. */
export function engineOffers(seed: number, season: number): EngineOffer[] {
  if (season === 2026) return ENGINE_OFFERS;
  return ENGINE_OFFERS.map((offer, i) => {
    const rng = rngFor(yearSeed(seed, season), 411, i);
    const change = () =>
      limit(
        Math.round(gaussian(rng) * ENGINE_SPREAD),
        -ENGINE_MOST,
        ENGINE_MOST,
      );
    const power = change();
    return {
      ...offer,
      cost: roundTo(offer.cost * (1 + power * ENGINE_PRICE), 500_000),
      engine: Math.min(99, offer.engine + power),
      reliability: Math.min(99, offer.reliability + change()),
    };
  });
}

/** How good a driver is in the eyes of a team that has to pay for them. */
const ability = ({ ratings }: Driver) => (ratings.pace + overall(ratings)) / 2;

function typeOf(driver: Driver, season: number): DriverType {
  const type = DRIVER_POOL_TYPES[driver.id];
  const age = season - driver.birthYear;
  if (type === "pay" && ability(driver) < BACKED_UP_TO) return "pay";
  if (age <= YOUNG.upTo) return "rookie";
  if (age >= 33) return "veteran";
  return type === "fallen-star" && ability(driver) >= STAR_FROM
    ? type
    : "midfield";
}

function salaryOf(driver: Driver, type: DriverType, rng: Rng): number {
  if (type === "pay") {
    return roundTo(between(rng, ...DRIVER_TYPES.pay.salary), 100_000);
  }
  const { base, from, growth } = SALARY;
  const usual = base * Math.exp((ability(driver) - from) * growth);
  const share = type === "rookie" ? YOUNG.share : 1;
  return Math.max(
    400_000,
    roundTo(salaryAt(usual * share * between(rng, 0.92, 1.08)), 100_000),
  );
}

/** Drivers without a seat who talk to the team, from worst to best. */
export function freeDrivers(
  save: SaveGame,
  seed: number,
  /** The season they would race in. */
  season: number,
  count: number,
): DriverOffer[] {
  const rng = rngFor(seed, 250);
  const racing = new Set(save.teams.flatMap((t) => t.driverIds));
  return shuffle(
    save.drivers.filter((d) => !racing.has(d.id)),
    rng,
  )
    .slice(0, count)
    .sort((a, b) => ability(a) - ability(b))
    .map((driver) => {
      const type = typeOf(driver, season);
      return {
        driver,
        type,
        salary: salaryOf(driver, type, rng),
        seasons: 1,
        pointsBonus: roundTo(between(rng, 100_000, 300_000), 50_000),
        potential: guessPotential(driver, rng),
      };
    });
}

/** What a driver would get without the promise of number one status. */
const equalSalary = ({ salary, status }: DriverContract) =>
  status === "equal"
    ? salary
    : roundTo(
        salary /
          (salary < 0 ? 1 + NUMBER_ONE_DISCOUNT : 1 - NUMBER_ONE_DISCOUNT),
        10_000,
      );

/** An offer for one of the player's own drivers, who can always stay. */
function ownOffer(save: SaveGame, driver: Driver, rng: Rng): DriverOffer {
  const contract = save.driverContracts[driver.id];
  const type = typeOf(driver, save.season + 1);
  const left = seasonsToCome(contract);
  const potential = guessPotential(driver, rng);
  if (left > 0) {
    return {
      driver,
      type,
      salary: equalSalary(contract),
      seasons: left,
      pointsBonus: contract.pointsBonus,
      potential,
      current: "under-contract",
    };
  }
  const mood = save.morale.drivers[driver.id] ?? STARTING_MORALE;
  const loyalty = type === "pay" ? 1 : mood >= 70 ? 0.95 : mood < 40 ? 1.15 : 1;
  return {
    driver,
    type,
    salary: roundTo(salaryOf(driver, type, rng) * loyalty, 100_000),
    seasons: DRIVER_TYPES[type].seasons,
    pointsBonus: contract.pointsBonus,
    potential,
    current: "contract-ended",
  };
}

/** The player's own two drivers, and ten others from worst to best. */
function winterDrivers(save: SaveGame, seed: number): Offers["drivers"] {
  const { driverIds } = ownTeam(save);
  const rng = rngFor(seed, 202);
  const racing = new Set(save.teams.flatMap((t) => t.driverIds));
  const free = shuffle(
    save.drivers.filter((d) => !racing.has(d.id)),
    rng,
  )
    .slice(0, 10)
    .sort((a, b) => ability(a) - ability(b));
  const own = driverIds.map((id, i) =>
    ownOffer(
      save,
      save.drivers.find((d) => d.id === id)!,
      rngFor(seed, 203, i),
    ),
  );
  const others: DriverOffer[] = [];
  // Asked in pairs, so a winter that is under way keeps its prices.
  for (let i = 0; i < free.length; i += 2) {
    const pair = shuffle(free.slice(i, i + 2), rng);
    for (const driver of pair) {
      const type = typeOf(driver, save.season + 1);
      others.push({
        driver,
        type,
        salary: salaryOf(driver, type, rng),
        seasons: DRIVER_TYPES[type].seasons,
        pointsBonus: roundTo(between(rng, 100_000, 300_000), 50_000),
        potential: guessPotential(driver, rng),
      });
    }
  }
  others.sort((a, b) => ability(a.driver) - ability(b.driver));
  return [...own, ...others];
}

/** Everything on the table for next season. */
export function winterOffers(save: SaveGame): Offers {
  const seed = yearSeed(save.seed, save.season + 1);
  const { name } = save.technicalDirector;
  return {
    sponsors: primaryOffers(rngFor(seed, 200), appeal(save)),
    engines: engineOffers(save.seed, save.season + 1).map(priced),
    directors: [
      // Skill learned on the job costs more next season.
      {
        ...save.technicalDirector,
        salary: Math.max(
          save.technicalDirector.salary,
          roundTo(directorSalary(save.technicalDirector.skill), 100_000),
        ),
      },
      ...directorOffers(rngFor(seed, 201)).filter((d) => d.name !== name),
    ],
    drivers: winterDrivers(save, seed),
  };
}

/** The price of letting a driver go before their contract ends. */
export function releaseFee(offer: DriverOffer): number {
  if (offer.current !== "under-contract") return 0;
  return roundTo(
    Math.abs(offer.salary) * offer.seasons * RELEASE_SHARE,
    50_000,
  );
}

/** The drivers who have to go once both seats are taken, and the price of it. */
function releaseFees({ drivers }: Offers, signed: DriverOffer[]) {
  const fees =
    signed.length < 2
      ? []
      : drivers
          .filter((o) => !signed.includes(o) && releaseFee(o) > 0)
          .map((offer) => ({ offer, fee: releaseFee(offer) }));
  return { fees, total: fees.reduce((sum, { fee }) => sum + fee, 0) };
}

/** Savings and prize money, less the cost of drivers who have to go. */
export function winterFunds(save: SaveGame, offers: Offers): MoneyLine[] {
  const { place } = championship(save);
  const lines: MoneyLine[] = [
    { label: save.balance < 0 ? "Debt" : "Savings", amount: save.balance },
    { label: "Championship payout", amount: placeMoney(place) },
  ];
  if (save.rescue) {
    const { investor, owed } = save.rescue;
    lines.push({ label: `Paying back ${investor}`, amount: -owed });
  }
  const signed = chosen(save.winter!, offers).drivers.flatMap((o) => o ?? []);
  for (const { offer, fee } of releaseFees(offers, signed).fees) {
    lines.push({ label: `Releasing ${offer.driver.name}`, amount: -fee });
  }
  return lines;
}

export const winterBudget = (save: SaveGame, offers: Offers): Budget =>
  budget(save.winter!, offers, winterFunds(save, offers), costPerRace(save));

/**
 * The most a team can have left once everyone is signed and the first race is
 * paid for, without promising anyone number one status. Below 0, there is no
 * line-up it can afford.
 */
function leftAfterWinter(save: SaveGame & { winter: Choices }): number {
  const offers = winterOffers(save);
  const cheapest = <T>(list: T[], cost: (item: T) => number) =>
    list.reduce((best, item) => (cost(item) < cost(best) ? item : best));
  const engine = cheapest(offers.engines, (o) => o.cost).supplier;
  const director = cheapest(offers.directors, (o) => o.salary).name;
  const firstRace = costPerRace(save);
  let most = -Infinity;
  for (const { id: sponsor, contract } of offers.sponsors) {
    for (const [first, second] of driverPairs(offers)) {
      const winter: Choices = {
        sponsor,
        engine,
        director,
        drivers: [first.driver.id, second.driver.id],
        numberOne: null,
      };
      const { balance } = winterBudget({ ...save, winter }, offers);
      // The sponsor pays for the first race only once it has been run.
      const raced = balance + contract.payPerRace - firstRace;
      most = Math.max(most, Math.min(balance, raced));
    }
  }
  return most;
}

/** What a finished season leaves for the next one. Below 0, the team is over. */
export const leftForNextSeason = (save: SaveGame): number =>
  leftAfterWinter(openWinter(save));

/** Races it takes before the results say anything about the money. */
const RACES_TO_TELL = 3;
/** The latest races, to guess how the rest will go. */
const RECENT_RACES = 5;

/**
 * The same as a guess during the season: the team stays where it is, earns what
 * it has lately, and buys nothing more. Null while it is too early to say.
 */
export function winterOutlook(save: SaveGame): number | null {
  if (isSeasonOver(save) || save.races.length < RACES_TO_TELL) return null;
  const recent = save.races.slice(-RECENT_RACES);
  const perRace =
    recent
      .flatMap((race) => race.money)
      // Neither changes what the team is worth, as it owes the rest.
      .filter(({ label }) => label !== TOP_UP && label !== PAID_BACK)
      .reduce((sum, line) => sum + line.amount, 0) / recent.length;
  const balance = save.balance + perRace * racesToGo(save);
  return leftForNextSeason({ ...save, balance });
}

/**
 * For winters that began when the league still helped out: makes up what the
 * team is short, so that it can go on.
 */
export function finishOldWinters(save: SaveGame): SaveGame {
  const { winter } = save;
  if (!winter) return save;
  const left = leftAfterWinter({ ...save, winter });
  return left < 0 ? { ...save, balance: save.balance - left } : save;
}

const withChoice = (save: SaveGame, change: Partial<Choices>): SaveGame => ({
  ...save,
  winter: { ...save.winter!, ...change },
});

/**
 * How far over budget a change would go. A change that saves money is always
 * fine, or a team that is over budget could never get out of it.
 */
export function winterShortfall(
  save: SaveGame,
  change: Partial<Choices>,
  offers: Offers,
): number {
  if (onlyDrops(save.winter!, change)) return 0;
  const now = winterBudget(save, offers).balance;
  const { balance } = winterBudget(withChoice(save, change), offers);
  return balance < now ? Math.max(0, -balance) : 0;
}

/** Makes a choice for next season, unless the team cannot pay for it. */
export function chooseForWinter(
  save: SaveGame,
  change: Partial<Choices>,
  offers = winterOffers(save),
): SaveGame {
  if (!save.winter || winterShortfall(save, change, offers) > 0) return save;
  return { ...withChoice(save, change), version: save.version + 1 };
}

/** Whether everyone is signed, and there is money to go racing. */
export function winterDone(save: SaveGame, offers: Offers): boolean {
  if (!save.winter || !isComplete(save.winter, offers)) return false;
  const { balance, racesFunded } = winterBudget(save, offers);
  return balance >= 0 && racesFunded >= 1;
}

/** A rival's car for next season, never too far from where they began. */
function rivalCar(team: Team, seed: number, season: number, i: number) {
  const first = RIVAL_TEAMS.find((t) => t.id === team.id)!.car;
  const rng = rngFor(yearSeed(seed, season), 412, i);
  const redesigned = (now: number, start: number) =>
    limit(
      start + (now - start) * CAR_KEEPS + gaussian(rng) * RIVAL_CAR_SPREAD,
      40,
      99,
    );
  const supplier = (list: EngineOffer[]) =>
    list.find((o) => o.supplier === team.engineSupplier)!.engine;
  return {
    aero: redesigned(team.car.aero, first.aero),
    engine: Math.min(
      99,
      first.engine +
        supplier(engineOffers(seed, season)) -
        supplier(ENGINE_OFFERS),
    ),
    reliability: redesigned(team.car.reliability, first.reliability),
  };
}

const kept = (now: number, start: number) =>
  Math.max(0, now - start) * CAR_KEEPS;

/** The aero of next season's car, with a technical director of this skill. */
export const nextAero = (save: SaveGame, skill: number): number =>
  Math.min(
    99,
    startingAero(skill) +
      kept(ownTeam(save).car.aero, startingAero(save.technicalDirector.skill)),
  );

/** Signs everyone and moves on to the first race of the next season. */
export function startNextSeason(save: SaveGame): SaveGame {
  if (!save.winter) return save;
  const offers = winterOffers(save);
  if (!winterDone(save, offers)) return save;
  const { winter, ...old } = save;
  // The investor has been paid back, and goes.
  delete old.rescue;
  const { sponsor, engine, director, drivers } = chosen(winter, offers);
  const signed = drivers as [DriverOffer, DriverOffer];
  const season = save.season + 1;
  const team = ownTeam(save);
  const table = championship(save);
  const row = table.teams[table.place - 1];

  const before = engineOffers(save.seed, save.season).find(
    (o) => o.supplier === team.engineSupplier,
  )!;
  const sameEngine = engine!.supplier === team.engineSupplier;
  const car = {
    aero: nextAero(save, director!.skill),
    // Work on the engine is lost along with its supplier.
    engine: Math.min(
      99,
      engine!.engine + (sameEngine ? kept(team.car.engine, before.engine) : 0),
    ),
    reliability: Math.min(
      99,
      engine!.reliability + kept(team.car.reliability, before.reliability),
    ),
  };

  const driverIds = signed.map((o) => o.driver.id) as [string, string];
  const status = (seat: number): DriverContract["status"] =>
    winter.numberOne === seat ? "number-one" : "equal";
  const contracts = signed.map((offer, seat): [string, DriverContract] => [
    offer.driver.id,
    {
      salary: driverCost(offer, winter.numberOne === seat),
      seasonsLeft: offer.seasons,
      pointsBonus: offer.pointsBonus,
      status: status(seat),
    },
  ]);
  const wasNumberTwo = (id: string) =>
    Object.entries(save.driverContracts).some(
      ([other, c]) => other !== id && c.status === "number-one",
    );
  const moods = signed.map(({ driver: { id } }, seat): [string, number] => {
    const isNumberTwo = winter.numberOne !== null && winter.numberOne !== seat;
    const mood = rested(save.morale.drivers[id] ?? STARTING_MORALE);
    const isNews = !(id in save.driverContracts) || !wasNumberTwo(id);
    return [
      id,
      limit(
        mood + (isNumberTwo && isNews ? NUMBER_ONE_TEAMMATE_MORALE : 0),
        0,
        100,
      ),
    ];
  });

  return {
    ...old,
    version: save.version + 1,
    season,
    racesCompleted: 0,
    balance: winterBudget(save, offers).balance,
    teams: save.teams.map((t, i) =>
      t.id === save.playerTeamId
        ? { ...t, engineSupplier: engine!.supplier, car, driverIds }
        : { ...t, car: rivalCar(t, save.seed, season, i) },
    ),
    technicalDirector: director!,
    driverContracts: Object.fromEntries(contracts),
    morale: {
      drivers: Object.fromEntries(moods),
      development: rested(save.morale.development),
      raceTeam: rested(save.morale.raceTeam),
      pitCrew: rested(save.morale.pitCrew),
      office: rested(save.morale.office),
    },
    sponsors: [sponsor!.contract],
    driverForm: Object.fromEntries(driverIds.map((id) => [id, newForm()])),
    training: save.training.filter((t) => driverIds.includes(t.driverId)),
    trained: {},
    parts: noParts(),
    races: [],
    history: [
      ...save.history,
      {
        season: save.season,
        place: table.place,
        points: row.points,
        wins: row.wins,
      },
    ],
  };
}

/** Brings a save from before there was a second season up to date. */
export const addSeasons = (save: SaveGame): SaveGame =>
  save.history ? save : { ...save, history: [] };
