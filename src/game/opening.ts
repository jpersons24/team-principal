import { DRIVER_POOL, RACE_DRIVERS } from "../data/drivers.ts";
import {
  NUMBER_ONE_DISCOUNT,
  NUMBER_ONE_TEAMMATE_MORALE,
  STARTING_MORALE,
  STARTING_REPUTATION,
} from "../data/economy.ts";
import { STARTING_RESEARCH } from "../data/facilities.ts";
import { RIVAL_TEAMS, SAMPLE_PLAYER_TEAM } from "../data/teams.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import { NO_FACILITIES } from "./facilities.ts";
import type {
  CarRatings,
  Choices,
  DriverContract,
  MoneyLine,
  SaveGame,
  SponsorContract,
  Team,
} from "../sim/types.ts";
import { newForm } from "./driver-form.ts";
import { noParts } from "./car-parts.ts";
import { sponsorPay } from "./sponsors.ts";
import { startingPeople, wageBill } from "./staff.ts";
import { runningCost, startingBudget } from "./prices.ts";
import { createOffers, type DriverOffer, type Offers } from "./offers.ts";

export type Seat = 0 | 1;

/** The player's choices so far. The offers themselves come from the seed. */
export interface Opening extends Choices {
  seed: number;
  teamName: string;
}

export const PLAYER_TEAM_ID = "player";
export const TEAM_NAME_MAX = 30;

export function createOpening(seed: number, teamName: string): Opening {
  return {
    seed,
    teamName: teamName.trim(),
    sponsor: null,
    engine: null,
    director: null,
    drivers: [null, null],
    numberOne: null,
  };
}

/** Explains what is wrong with a team name, or returns null if it is fine. */
export function teamNameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) return "Use at least 2 characters.";
  if (trimmed.length > TEAM_NAME_MAX) {
    return `Use ${TEAM_NAME_MAX} characters or fewer.`;
  }
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  if (RIVAL_TEAMS.some((team) => same(team.name, trimmed))) {
    return `${trimmed} is already on the grid.`;
  }
  return null;
}

/** What the player has picked, looked up in the offers. */
export function chosen(choices: Choices, offers: Offers) {
  const driver = (seat: Seat) =>
    offers.drivers.find((o) => o.driver.id === choices.drivers[seat]);
  return {
    sponsor: offers.sponsors.find((o) => o.id === choices.sponsor),
    engine: offers.engines.find((o) => o.supplier === choices.engine),
    director: offers.directors.find((o) => o.name === choices.director),
    drivers: [driver(0), driver(1)] as const,
  };
}

/** Number one status costs the driver a fifth of what they would ask for. */
export function driverCost(offer: DriverOffer, isNumberOne: boolean): number {
  const discount = isNumberOne
    ? Math.abs(offer.salary) * NUMBER_ONE_DISCOUNT
    : 0;
  return offer.salary - discount;
}

export interface Budget {
  lines: MoneyLine[];
  balance: number;
  /** Races the money covers with no prize money and no new sponsor. */
  racesFunded: number;
}

/** What a new team pays for each race. */
export const newTeamCost = () =>
  runningCost() + wageBill({ people: startingPeople() });

/** Races a balance covers with no prize money and no new sponsor. */
export function racesFunded(
  balance: number,
  sponsors: SponsorContract[],
  racesToGo = CALENDAR_2026.length,
  costPerRace = newTeamCost(),
): number {
  let left = balance;
  let races = 0;
  while (races < racesToGo) {
    left += sponsorPay(sponsors, races) - costPerRace;
    if (left < 0) break;
    races++;
  }
  return races;
}

export function budget(
  choices: Choices,
  offers: Offers,
  /** What there is to spend. */
  funds: MoneyLine[] = [{ label: "Financiers", amount: startingBudget() }],
  costPerRace?: number,
): Budget {
  const { sponsor, engine, director, drivers } = chosen(choices, offers);
  const lines = [...funds];
  if (sponsor) {
    lines.push({
      label: `${sponsor.id} signing fee`,
      amount: sponsor.contract.signingFee,
    });
  }
  if (engine) {
    lines.push({ label: `${engine.supplier} engines`, amount: -engine.cost });
  }
  if (director) lines.push({ label: director.name, amount: -director.salary });
  drivers.forEach((offer, seat) => {
    if (!offer) return;
    const cost = driverCost(offer, choices.numberOne === seat);
    lines.push({ label: offer.driver.name, amount: -cost });
  });

  const balance = lines.reduce((sum, line) => sum + line.amount, 0);
  return {
    lines,
    balance,
    racesFunded: racesFunded(
      balance,
      sponsor ? [sponsor.contract] : [],
      undefined,
      costPerRace,
    ),
  };
}

/** Puts a driver in the open seat, or returns null if both are taken. */
export function signDriver(
  { drivers: [first, second] }: Choices,
  id: string,
): Partial<Choices> | null {
  if (first === null) return { drivers: [id, second] };
  return second === null ? { drivers: [first, id] } : null;
}

/** Gives up a driver, along with any promise made to them. */
export function dropDriver(
  { drivers, numberOne }: Choices,
  id: string,
): Partial<Choices> {
  const [first, second] = drivers.map((d) => (d === id ? null : d));
  return {
    drivers: [first, second],
    numberOne:
      numberOne !== null && drivers[numberOne] === id ? null : numberOne,
  };
}

/**
 * Whether a change only opens up a seat. That is always fine, even for a driver
 * who brings money: the season cannot start until the budget adds up.
 */
export const onlyDrops = (now: Choices, { drivers }: Partial<Choices>) =>
  drivers !== undefined &&
  drivers.includes(null) &&
  drivers.every((id, seat) => id === null || id === now.drivers[seat]);

/**
 * How far over budget a change would go, or 0 if the team can make it. Saving
 * money is always fine, or a team over budget could never get out of it.
 */
export function shortfall(
  opening: Opening,
  change: Partial<Opening>,
  offers: Offers,
): number {
  if (onlyDrops(opening, change)) return 0;
  const now = budget(opening, offers).balance;
  const { balance } = budget({ ...opening, ...change }, offers);
  return balance < now ? Math.max(0, -balance) : 0;
}

/** Makes a choice, unless the team cannot pay for it. */
export function choose(
  opening: Opening,
  change: Partial<Opening>,
  offers: Offers,
): Opening {
  if (shortfall(opening, change, offers) > 0) return opening;
  return { ...opening, ...change };
}

export function isComplete(choices: Choices, offers: Offers): boolean {
  const { sponsor, engine, director, drivers } = chosen(choices, offers);
  return Boolean(sponsor && engine && director && drivers[0] && drivers[1]);
}

/** The technical director designs the first car, so skill shows in its aero. */
export const startingAero = (directorSkill: number) =>
  Math.round(56 + directorSkill * 0.1);

/** Turns the finished checklist into a saved game, ready for the first race. */
export function createSaveGame(opening: Opening): SaveGame {
  const offers = createOffers(opening.seed);
  const { sponsor, engine, director, drivers } = chosen(opening, offers);
  const [first, second] = drivers;
  if (!sponsor || !engine || !director || !first || !second) {
    throw new Error("The opening checklist is not finished.");
  }

  const car: CarRatings = {
    aero: startingAero(director.skill),
    engine: engine.engine,
    reliability: engine.reliability,
  };
  const team: Team = {
    id: PLAYER_TEAM_ID,
    name: opening.teamName,
    engineSupplier: engine.supplier,
    car,
    staff: SAMPLE_PLAYER_TEAM.staff,
    driverIds: [first.driver.id, second.driver.id],
  };
  const contract = (offer: DriverOffer, seat: Seat): DriverContract => ({
    salary: driverCost(offer, opening.numberOne === seat),
    seasonsLeft: offer.seasons,
    pointsBonus: offer.pointsBonus,
    status: opening.numberOne === seat ? "number-one" : "equal",
  });
  const drivesFor = (seat: Seat) => {
    const isNumberTwo =
      opening.numberOne !== null && opening.numberOne !== seat;
    return STARTING_MORALE + (isNumberTwo ? NUMBER_ONE_TEAMMATE_MORALE : 0);
  };

  return {
    schema: 4,
    version: 1,
    seed: opening.seed,
    season: 2026,
    racesCompleted: 0,
    balance: budget(opening, offers).balance,
    reputation: STARTING_REPUTATION,
    playerTeamId: PLAYER_TEAM_ID,
    teams: [...RIVAL_TEAMS, team],
    drivers: [...RACE_DRIVERS, ...DRIVER_POOL],
    technicalDirector: director,
    people: startingPeople(),
    bonds: [null, null],
    crewTraining: 0,
    inbox: [],
    driverContracts: {
      [first.driver.id]: contract(first, 0),
      [second.driver.id]: contract(second, 1),
    },
    morale: {
      drivers: {
        [first.driver.id]: drivesFor(0),
        [second.driver.id]: drivesFor(1),
      },
      development: STARTING_MORALE,
      raceTeam: STARTING_MORALE,
      pitCrew: STARTING_MORALE,
      office: STARTING_MORALE,
    },
    sponsors: [sponsor.contract],
    driverForm: {
      [first.driver.id]: newForm(),
      [second.driver.id]: newForm(),
    },
    training: [],
    trained: {},
    research: STARTING_RESEARCH,
    facilities: NO_FACILITIES,
    builds: [],
    partBuilds: [],
    parts: noParts(),
    races: [],
    history: [],
  };
}
