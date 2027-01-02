import { CAR_PARTS } from "../data/car-parts.ts";
import { STARTING_MORALE } from "../data/economy.ts";
import { PAID_BACK, RESCUE, TOP_UP } from "../data/rescue.ts";
import { ROLE_LIST } from "../data/staff.ts";
import { FACILITY_LIST } from "../data/facilities.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import { paceDeficit } from "../sim/race-pace.ts";
import { simulateRace } from "../sim/race.ts";
import type { RaceReport, RaceSetup } from "../sim/race-types.ts";
import type {
  CarPart,
  CarRatings,
  Choices,
  EventChoice,
  EventEffects,
  MoneyLine,
  SaveGame,
  StaffRole,
  Team,
  Track,
} from "../sim/types.ts";
import { canRush, partBlock, planPart, startPart } from "./car-parts.ts";
import { nextUpgrade, startUpgrade, upgradeBlock } from "./facilities.ts";
import { createOffers, driverPairs, type Offers } from "./offers.ts";
import {
  budget,
  choose,
  chosen,
  createOpening,
  createSaveGame,
  startingAero,
  type Budget,
} from "./opening.ts";
import { nextRace } from "./race-day.ts";
import { answerMessage, canAnswer, openMessage } from "./events.ts";
import { acceptRescue, needsRescue } from "./rescue.ts";
import {
  candidates,
  crewTrainingCost,
  hire,
  hireBlock,
  skillOf,
  trainCrew,
  type Candidate,
} from "./staff.ts";
import { championship, isSeasonOver, settleRace, total } from "./settle.ts";
import { signSponsor, sponsorTalks } from "./sponsors.ts";
import {
  TRAINED_RATINGS,
  startTraining,
  trainingBlock,
  trainingCost,
} from "./training.ts";
import {
  chooseForWinter,
  nextAero,
  placeMoney,
  startNextSeason,
  startWinter,
  winterBudget,
  winterDone,
  winterOffers,
} from "./winter.ts";

// Plays whole games without a person, to measure the balance. Only the lab,
// `npm run season` and the tests use this: nothing in the game itself should.

const MILLION = 1_000_000;

/** How a made-up player spends. Everything else they do is the same. */
export interface Policy {
  /** Left over after signing everyone for a season, if that is possible. */
  keepAfterSigning: number;
  /** Never goes below this to buy something during the season. */
  reserve: number;
  /** Leaves car parts alone that are more likely to fail than this. */
  mostRisk: number;
  highestFacility: number;
  /** Hires nobody with more skill than this, as they get expensive. */
  highestSkill: number;
  /** Rushes every part that can be rushed, when there is money for it. */
  rushes?: boolean;
  /** Kinds of sponsor deals, the favorite first. */
  sponsors: string[];
}

export const POLICIES = {
  careful: {
    keepAfterSigning: 20 * MILLION,
    reserve: 15 * MILLION,
    mostRisk: 0.2,
    highestFacility: 1,
    highestSkill: 65,
    sponsors: ["Safe"],
  },
  balanced: {
    keepAfterSigning: 12 * MILLION,
    reserve: 6 * MILLION,
    mostRisk: 0.35,
    highestFacility: 3,
    highestSkill: 78,
    sponsors: ["Balanced", "Safe"],
  },
  spender: {
    keepAfterSigning: 0,
    reserve: 0,
    mostRisk: 1,
    highestFacility: 4,
    highestSkill: 99,
    sponsors: ["Balanced", "Safe"],
  },
} satisfies Record<string, Policy>;

export type PolicyName = keyof typeof POLICIES;
export const POLICY_NAMES = Object.keys(POLICIES) as PolicyName[];

/** Where a season's money came from and went. Costs are below 0. */
export interface Flows {
  sponsors: number;
  prizes: number;
  /** For the place in the championship, paid in the winter after, less what an
   * investor gets back. */
  payout: number;
  /** Engine, technical director and drivers, signed before the season. */
  lineUp: number;
  parts: number;
  facilities: number;
  training: number;
  /** Signing staff, and extra practice for the pit crew. Wages are below. */
  staff: number;
  /** What came of the events between races. */
  events: number;
  /** An investor's money. It is paid back out of the payout. */
  rescue: number;
  /** Running costs, wages, upkeep, repairs and points bonuses. */
  races: number;
}

export interface SeasonResult {
  season: number;
  place: number;
  points: number;
  /** After the last race, before the winter changes anything. */
  balance: number;
  /** An investor had to keep the team going. */
  rescued: boolean;
  reputation: number;
  /** How much faster the car is than the average rival, in rating points. */
  carAtStart: number;
  carAtEnd: number;
  flows: Flows;
}

/**
 * One game. A team that has to stop early simply has fewer seasons than were
 * asked for, and the averages go by the games that got that far.
 */
export interface GameResult {
  seed: number;
  seasons: SeasonResult[];
  /** Ran out of money, which can also be after the last season asked for. */
  ended: boolean;
}

// Signing everyone

const AVERAGE_TRACK: Track = {
  ...CALENDAR_2026[0],
  aeroWeight:
    CALENDAR_2026.reduce((sum, t) => sum + t.aeroWeight, 0) /
    CALENDAR_2026.length,
};

/** What there is to sign, before the first season or in a winter. */
interface Market {
  offers: Offers;
  budgetFor: (choices: Choices) => Budget;
  /** The car's aero with a technical director of this skill. */
  aero: (skill: number) => number;
}

/** Seconds per lap that both cars lose together. Less is better. */
function slowness(choices: Choices, { offers, aero }: Market): number {
  const { engine, director, drivers } = chosen(choices, offers);
  const car: CarRatings = {
    aero: aero(director!.skill),
    engine: engine!.engine,
    reliability: engine!.reliability,
  };
  // The engineers and the mood are the same whoever signs.
  const rest = { car, raceEngineer: 50, morale: 50 };
  return drivers.reduce(
    (sum, offer) =>
      sum + paceDeficit({ ...rest, driver: offer!.driver }, AVERAGE_TRACK, 0),
    0,
  );
}

/** The fastest line-up that leaves enough money, or else the cheapest. */
function pickLineUp(market: Market, policy: Policy): Choices {
  const { sponsors } = market.offers;
  const usual = lineUpWith(favorite(sponsors, policy).id, market, policy);
  const isPaid = (choices: Choices) => {
    const { balance, racesFunded } = market.budgetFor(choices);
    return balance >= 0 && racesFunded >= 1;
  };
  if (isPaid(usual)) return usual;
  // A team this short of money takes any sponsor that gets it to the grid.
  return (
    sponsors.map(({ id }) => lineUpWith(id, market, policy)).find(isPaid) ??
    usual
  );
}

function lineUpWith(sponsor: string, market: Market, policy: Policy): Choices {
  const { offers, budgetFor } = market;
  const pairs = driverPairs(offers);
  let fastest: Choices | null = null;
  let cheapest: Choices | null = null;
  let least = Infinity;
  let most = -Infinity;
  for (const { supplier } of offers.engines) {
    for (const { name } of offers.directors) {
      for (const [{ driver: first }, { driver: second }] of pairs) {
        const choices: Choices = {
          sponsor,
          engine: supplier,
          director: name,
          drivers: [first.id, second.id],
          numberOne: null,
        };
        const { balance, racesFunded } = budgetFor(choices);
        if (balance > most) {
          most = balance;
          cheapest = choices;
        }
        if (balance < policy.keepAfterSigning || racesFunded < 1) continue;
        const time = slowness(choices, market);
        if (time < least) {
          least = time;
          fastest = choices;
        }
      }
    }
  }
  return fastest ?? cheapest!;
}

/**
 * Makes the choices one by one, as a player would. One that costs too much has
 * to wait until another has saved money.
 */
function signAll<T extends Choices>(
  start: T,
  { sponsor, engine, director, drivers: [first, second] }: Choices,
  sign: (now: T, change: Partial<Choices>) => T,
): T {
  let now = start;
  // A driver who stays keeps their seat, so nobody is ever in both.
  const [was, mate] = start.drivers;
  const moved = (first && first === mate) || (second && second === was);
  const drivers = moved ? [second, first] : [first, second];
  let left: ((now: T) => Partial<Choices>)[] = [
    () => ({ sponsor }),
    () => ({ engine }),
    () => ({ director }),
    (now) => ({ drivers: [drivers[0], now.drivers[1]] }),
    (now) => ({ drivers: [now.drivers[0], drivers[1]] }),
  ];
  while (left.length > 0) {
    const refused = left.filter((change) => {
      const next = sign(now, change(now));
      if (next === now) return true;
      now = next;
      return false;
    });
    if (refused.length === left.length) {
      throw new Error("The team cannot pay for the line-up it picked.");
    }
    left = refused;
  }
  return now;
}

const NOBODY: Choices = {
  sponsor: null,
  engine: null,
  director: null,
  drivers: [null, null],
  numberOne: null,
};

/** The new season's flows so far: what signing everyone cost and brought in. */
function signingFlows(choices: Choices, { budgetFor }: Market): Flows {
  const after = (c: Choices) => budgetFor(c).balance;
  const team = after({ ...choices, sponsor: null });
  return {
    sponsors: after(choices) - team,
    prizes: 0,
    payout: 0,
    lineUp: team - after(NOBODY),
    parts: 0,
    facilities: 0,
    training: 0,
    staff: 0,
    events: 0,
    rescue: 0,
    races: 0,
  };
}

interface Signed {
  save: SaveGame;
  flows: Flows;
}

function openGame(seed: number, policy: Policy): Signed {
  const offers = createOffers(seed);
  const market: Market = {
    offers,
    budgetFor: (choices) => budget(choices, offers),
    aero: startingAero,
  };
  const opening = signAll(
    createOpening(seed, "Autoplay Racing"),
    pickLineUp(market, policy),
    (now, change) => choose(now, change, offers),
  );
  return {
    save: createSaveGame(opening),
    flows: signingFlows(opening, market),
  };
}

/** Signs everyone for the next season, in a winter that has begun. */
export function playWinter(winter: SaveGame, policy: Policy): Signed {
  const offers = winterOffers(winter);
  const market: Market = {
    offers,
    budgetFor: (choices) =>
      winterBudget({ ...winter, winter: choices }, offers),
    aero: (skill) => nextAero(winter, skill),
  };
  let save = winter;
  const choices = signAll(
    winter.winter!,
    pickLineUp(market, policy),
    (now, change) => {
      const next = chooseForWinter(save, change, offers);
      if (next === save) return now;
      save = next;
      return save.winter!;
    },
  );
  if (!winterDone(save, offers)) {
    throw new Error("The winter cannot be finished.");
  }
  return {
    save: startNextSeason(save),
    flows: signingFlows(choices, market),
  };
}

// Between races

/** The offer a policy likes best, or the first if there is none it likes. */
const favorite = <T extends { style: string }>(
  offers: T[],
  { sponsors }: Policy,
): T =>
  sponsors.flatMap((style) => offers.find((o) => o.style === style) ?? [])[0] ??
  offers[0];

/** Roughly what a rating point is worth: speed counts more than finishing. */
const WORTH = { aero: 1, engine: 1, reliability: 0.4 };

function buyPart(save: SaveGame, policy: Policy): SaveGame {
  const value = (id: CarPart, raises: keyof CarRatings) => {
    const { gain, risk, cost } = planPart(save, id);
    return (gain * (1 - risk) * WORTH[raises]) / cost;
  };
  const [best] = CAR_PARTS.filter(({ id }) => {
    const { cost, risk } = planPart(save, id);
    return (
      !partBlock(save, id) &&
      risk <= policy.mostRisk &&
      save.balance - cost >= policy.reserve
    );
  }).sort((a, b) => value(b.id, b.raises) - value(a.id, a.raises));
  if (!best) return save;
  const canPay =
    save.balance - planPart(save, best.id, true).cost >= policy.reserve;
  const rushed = policy.rushes === true && canPay && canRush(save, best.id);
  return startPart(save, best.id, rushed);
}

/** Starts the cheapest upgrade there is. */
function buyUpgrade(save: SaveGame, policy: Policy): SaveGame {
  const [best] = FACILITY_LIST.flatMap(({ id }) => {
    const upgrade = nextUpgrade(save, id);
    return upgrade &&
      !upgradeBlock(save, id) &&
      upgrade.level <= policy.highestFacility &&
      save.balance - upgrade.cost >= policy.reserve
      ? { id, cost: upgrade.cost }
      : [];
  }).sort((a, b) => a.cost - b.cost);
  return best ? startUpgrade(save, best.id) : save;
}

/** Trains each driver in whatever they have trained least, pace first. */
function train(save: SaveGame, policy: Policy): SaveGame {
  const { driverIds } = ownTeam(save);
  return driverIds.reduce((now, id) => {
    const cost = (rating: (typeof TRAINED_RATINGS)[number]) =>
      trainingCost(now, id, rating).money;
    const [best] = TRAINED_RATINGS.filter(
      (rating) =>
        !trainingBlock(now, id, rating) &&
        now.balance - cost(rating) >= policy.reserve,
    ).sort((a, b) => cost(a) - cost(b));
    return best ? startTraining(now, id, best) : now;
  }, save);
}

/** What a point of skill is worth in each job, roughly in lap time. */
const SKILL_WORTH: Record<StaffRole, number> = {
  strategist: 1,
  "engineer-1": 1.2,
  "engineer-2": 1.2,
  "pit-crew": 0.8,
};

/** Hires the best value there is, if the wages can be paid all season. */
function hirePeople(save: SaveGame, policy: Policy): SaveGame {
  const toGo = CALENDAR_2026.length - save.racesCompleted;
  const price = (role: StaffRole, { signingFee, wage }: Candidate) =>
    signingFee + Math.max(0, wage - save.people[role].wage) * toGo;
  const value = (role: StaffRole, person: Candidate) =>
    ((person.skill - skillOf(save, role)) * SKILL_WORTH[role]) /
    price(role, person);
  const [best] = ROLE_LIST.flatMap((role) =>
    candidates(save, role)
      .filter(
        (person) =>
          person.skill <= policy.highestSkill &&
          person.skill >= skillOf(save, role) + 5 &&
          !hireBlock(save, person.signingFee) &&
          save.balance - price(role, person) >= policy.reserve,
      )
      .map((person) => ({ role, person })),
  ).sort((a, b) => value(b.role, b.person) - value(a.role, a.person));
  const hired = best ? hire(save, best.role, best.person.name) : save;
  const canTrain =
    hired.morale.pitCrew >= STARTING_MORALE - 5 &&
    skillOf(hired, "pit-crew") < policy.highestSkill &&
    hired.balance - crewTrainingCost() >= policy.reserve;
  return canTrain ? trainCrew(hired) : hired;
}

/** Roughly what an answer is worth, in dollars. */
function answerValue(effects: EventEffects): number {
  const sum = (values: Record<string, number> = {}) =>
    Object.values(values).reduce((total, by) => total + by, 0);
  const { staff } = effects;
  return (
    (effects.money ?? 0) +
    MILLION *
      (0.04 * (sum(effects.mood) + sum(effects.drivers)) +
        0.15 * (effects.reputation ?? 0) +
        0.03 * (effects.research ?? 0) -
        0.3 * (effects.delay ?? 0) +
        0.1 * (staff?.skill ?? 0) -
        (staff?.leaves ? 1 : 0) -
        2 * Math.max(0, (staff?.wage ?? 1) - 1))
  );
}

/** Gives the answer that looks best on average. */
function answerInbox(save: SaveGame, policy: Policy): SaveGame {
  const message = openMessage(save);
  if (!message) return save;
  const value = ({ effects, risk }: EventChoice) =>
    answerValue(effects) * (1 - (risk?.chance ?? 0)) +
    (risk ? answerValue(risk.effects) * risk.chance : 0);
  const [best] = message.choices
    .map((choice, index) => ({ index, choice }))
    .filter(
      ({ index, choice }) =>
        canAnswer(save, index) &&
        (!choice.effects.money ||
          save.balance + choice.effects.money >= policy.reserve),
    )
    .sort((a, b) => value(b.choice) - value(a.choice));
  return best ? answerMessage(save, best.index) : save;
}

/** Takes an investor's money once there is no other way. */
const getRescued = (save: SaveGame): SaveGame =>
  needsRescue(save) ? acceptRescue(save, "share") : save;

const signSponsors = (save: SaveGame, policy: Policy): SaveGame =>
  sponsorTalks(save).reduce(
    (now, { id, offers }) => signSponsor(now, id, favorite(offers, policy).id),
    save,
  );

// Seasons

type RunRace = (setup: RaceSetup) => RaceReport;

const ownTeam = (save: SaveGame) =>
  save.teams.find((t) => t.id === save.playerTeamId)!;

function carGap(save: SaveGame): number {
  const { aeroWeight } = AVERAGE_TRACK;
  const speed = ({ car }: Team) =>
    car.aero * aeroWeight + car.engine * (1 - aeroWeight);
  const rivals = save.teams.filter((t) => t.id !== save.playerTeamId);
  return speed(ownTeam(save)) - average(rivals.map(speed));
}

function playSeason(
  { save: start, flows: signing }: Signed,
  policy: Policy,
  runRace: RunRace,
  afterRace?: (save: SaveGame) => void,
): { save: SaveGame; result: SeasonResult } {
  const flows = { ...signing };
  let save = start;
  const act = (
    flow: keyof Flows,
    action: (save: SaveGame, policy: Policy) => SaveGame,
  ) => {
    const before = save.balance;
    // Nobody goes shopping with an investor's money.
    const reserve = save.rescue
      ? Math.max(policy.reserve, RESCUE.float)
      : policy.reserve;
    save = action(save, { ...policy, reserve });
    flows[flow] += save.balance - before;
  };
  let rescued = false;
  while (!isSeasonOver(save)) {
    act("rescue", getRescued);
    rescued ||= save.rescue !== undefined;
    act("events", answerInbox);
    act("sponsors", signSponsors);
    act("staff", hirePeople);
    act("facilities", buyUpgrade);
    act("parts", buyPart);
    act("training", train);
    save = settleRace(save, runRace(nextRace(save)!));
    afterRace?.(save);
    const { money } = save.races.at(-1)!;
    const sum = (test: (line: MoneyLine) => boolean) =>
      total(money.filter(test));
    const isPrize = (line: MoneyLine) => line.label === "Prize money";
    flows.prizes += sum(isPrize);
    const isTopUp = ({ label }: MoneyLine) =>
      label === TOP_UP || label === PAID_BACK;
    flows.rescue += sum(isTopUp);
    flows.sponsors += sum(
      (line) => line.amount > 0 && !isPrize(line) && !isTopUp(line),
    );
    flows.races += sum((line) => line.amount < 0 && !isTopUp(line));
  }

  const { teams, place } = championship(save);
  const winter = startWinter(save);
  flows.payout = placeMoney(place) - (save.rescue?.owed ?? 0);
  return {
    save: winter,
    result: {
      season: save.season,
      place,
      points: teams[place - 1].points,
      balance: save.balance,
      rescued,
      reputation: save.reputation,
      carAtStart: carGap(start),
      carAtEnd: carGap(save),
      flows,
    },
  };
}

/** Plays a number of seasons in a row. The same seed gives the same game. */
export function playGame(
  seed: number,
  policy: Policy,
  seasons: number,
  /** For a team that does not just follow the advice. */
  runRace: RunRace = simulateRace,
  /** Sees the team after every race. */
  afterRace?: (save: SaveGame) => void,
): GameResult {
  const results: SeasonResult[] = [];
  let ended = false;
  try {
    let signed = openGame(seed, policy);
    while (results.length < seasons) {
      const { save, result } = playSeason(signed, policy, runRace, afterRace);
      results.push(result);
      ended = save.ended === true;
      if (ended) break;
      if (results.length < seasons) signed = playWinter(save, policy);
    }
  } catch (error) {
    const season = 2026 + results.length;
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Seed ${seed} got stuck in or just before season ${season}: ${reason}`,
      { cause: error },
    );
  }
  return { seed, seasons: results, ended };
}

// Averages

export interface SeasonStats {
  season: number;
  /** Games that got this far. */
  games: number;
  place: number;
  points: number;
  balance: { median: number; low: number; high: number };
  /** Shares of the games, from 0 to 1. */
  inDebt: number;
  reputation: number;
  carAtStart: number;
  carAtEnd: number;
  flows: Flows;
}

const average = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length / 2;
  return average(sorted.slice(Math.ceil(middle) - 1, Math.floor(middle) + 1));
}

/** What a number of games have in common, season by season. */
export function gameStats(games: GameResult[]): SeasonStats[] {
  const longest = Math.max(0, ...games.map((g) => g.seasons.length));
  return Array.from({ length: longest }, (_, i) => {
    const played = games.flatMap((g) => g.seasons[i] ?? []);
    const mean = (of: (result: SeasonResult) => number) =>
      average(played.map(of));
    const balances = played.map((r) => r.balance);
    const flows = { ...played[0].flows };
    for (const key of Object.keys(flows) as (keyof Flows)[]) {
      flows[key] = mean((r) => r.flows[key]);
    }
    return {
      season: played[0].season,
      games: played.length,
      place: mean((r) => r.place),
      points: mean((r) => r.points),
      balance: {
        median: median(balances),
        low: Math.min(...balances),
        high: Math.max(...balances),
      },
      inDebt: mean((r) => Number(r.balance < 0 || r.rescued)),
      reputation: mean((r) => r.reputation),
      carAtStart: mean((r) => r.carAtStart),
      carAtEnd: mean((r) => r.carAtEnd),
      flows,
    };
  });
}
