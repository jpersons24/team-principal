import { STARTING_REPUTATION } from "../data/economy.ts";
import { OFFICE_MOOD } from "../data/morale.ts";
import {
  CURRENT_SPONSOR,
  FASTER_CAR,
  FORM,
  MOST_FOR_REPUTATION,
  NOTICE,
  PAY_PER_REPUTATION,
  PRIMARY_SPONSOR_PAY,
  REPUTATION_CHANGE,
  SECONDARY_SPONSOR_PAY,
  SECONDARY_UNLOCKS,
  SIGNING_FEE,
  SPONSOR_NAMES,
  SPONSOR_STYLES,
  type SponsorStyle,
} from "../data/sponsors.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import { rngFor, type Rng } from "../sim/rng.ts";
import { yearSeed } from "../sim/season.ts";
import type {
  ResultRow,
  SaveGame,
  SponsorContract,
  SponsorSlot,
} from "../sim/types.ts";
import { expectedPlace } from "./facilities.ts";
import { moodEffect } from "./morale.ts";
import { prices } from "./prices.ts";
import { between, roundTo, shuffle } from "./random.ts";

export interface SponsorOffer {
  /** The sponsor's name, as nobody makes two offers at once. */
  id: string;
  style: string;
  contract: SponsorContract;
}

const limit = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));

/** How many finishes were good enough. Both cars can count. */
export const finishesWithin = (own: ResultRow[], position: number) =>
  own.filter((row) => !row.retired && row.position <= position).length;

const signingFee = (pay: number, length: number, rng: Rng) =>
  roundTo(pay * length * between(rng, ...SIGNING_FEE), 50_000);

const newContract = (
  terms: Omit<SponsorContract, "racesLeft" | "targetHits">,
): SponsorContract => ({
  ...terms,
  racesLeft: terms.lengthInRaces,
  targetHits: 0,
});

/** How long a deal runs. It never leaves a single race over. */
function dealLength({ length, share }: SponsorStyle, available: number) {
  const races = Math.min(
    length,
    available,
    Math.max(3, Math.round(available * share)),
  );
  if (available - races !== 1) return races;
  return races < length ? available : races - 1;
}

/** A new sponsor's offer for up to `available` races. */
function makeOffer(
  slot: SponsorSlot,
  style: SponsorStyle,
  sponsor: string,
  rng: Rng,
  available: number,
  terms: { pay: number; harder: number } = { pay: 1, harder: 0 },
): SponsorOffer {
  const base = slot === "primary" ? PRIMARY_SPONSOR_PAY : SECONDARY_SPONSOR_PAY;
  const payPerRace = roundTo(
    base * prices.sponsorPay * style.pay * terms.pay * between(rng, 0.97, 1.03),
    10_000,
  );
  const lengthInRaces = dealLength(style, available);
  // Any finish stays any finish, however good the car is.
  const position =
    style.position > 15 ? style.position : style.position - terms.harder;
  return {
    id: sponsor,
    style: style.style,
    contract: newContract({
      sponsor,
      slot,
      signingFee: signingFee(payPerRace, lengthInRaces, rng),
      payPerRace,
      bonus: {
        target: { position: Math.min(15 - terms.harder, position), times: 1 },
        amount: roundTo(
          payPerRace * style.bonus * between(rng, 0.9, 1.1),
          10_000,
        ),
      },
      renewalCondition: {
        position,
        times: Math.max(1, Math.round(lengthInRaces * style.rate)),
      },
      lengthInRaces,
    }),
  };
}

/** Five offers for a whole season. */
export function primaryOffers(
  rng: Rng,
  terms?: { pay: number; harder: number },
): SponsorOffer[] {
  const names = shuffle(SPONSOR_NAMES, rng);
  return SPONSOR_STYLES.primary.map((style, i) =>
    makeOffer("primary", style, names[i], rng, CALENDAR_2026.length, terms),
  );
}

/** What sponsors make of the team. Shares are added to or taken off the pay. */
export interface Appeal {
  /** Places better than the car should manage, over the last few races. */
  places: number;
  /** How many races that covers. */
  races: number;
  form: number;
  reputation: number;
  /** Places added to every target because of a faster car. */
  harder: number;
  fasterCar: number;
  /** From the mood in the office, where the deals are made. */
  office: number;
  /** All of it together, to multiply the pay with. */
  pay: number;
}

export function appeal(
  save: Pick<
    SaveGame,
    "races" | "teams" | "playerTeamId" | "reputation" | "morale"
  >,
): Appeal {
  const recent = save.races.slice(-FORM.races);
  const gains = recent.flatMap(({ results, research }) =>
    results
      .filter((r) => r.teamId === save.playerTeamId && !r.retired)
      .map((r) => research.expected - r.position),
  );
  const places =
    gains.reduce((sum, gain) => sum + gain, 0) / Math.max(1, gains.length);
  const form = limit(places * FORM.perPlace, FORM.worst, FORM.best);
  const reputation = Math.min(
    MOST_FOR_REPUTATION,
    (save.reputation - STARTING_REPUTATION) * PAY_PER_REPUTATION,
  );
  const expected =
    CALENDAR_2026.reduce(
      (sum, track) => sum + expectedPlace(save.teams, save.playerTeamId, track),
      0,
    ) / CALENDAR_2026.length;
  const harder = limit(
    Math.floor((FASTER_CAR.usual - expected) / FASTER_CAR.places),
    0,
    FASTER_CAR.most,
  );
  const fasterCar = harder * FASTER_CAR.pay;
  const office = moodEffect(save.morale.office, OFFICE_MOOD);
  return {
    places,
    races: recent.length,
    form,
    reputation,
    harder,
    fasterCar,
    office,
    pay: 1 + form + reputation + fasterCar + office,
  };
}

export const targetMet = ({ targetHits, renewalCondition }: SponsorContract) =>
  targetHits >= renewalCondition.times;

/** The same deal for fewer races, with a target to match. */
function shortened(contract: SponsorContract, available: number) {
  const { lengthInRaces, renewalCondition } = contract;
  const length = Math.min(lengthInRaces, available);
  const times = Math.max(
    1,
    Math.round((renewalCondition.times * length) / lengthInRaces),
  );
  return {
    lengthInRaces: length,
    renewalCondition: { ...renewalCondition, times },
  };
}

/** What the current sponsor would do next. */
function currentOffer(
  contract: SponsorContract,
  rng: Rng,
  available: number,
): SponsorOffer {
  const change = CURRENT_SPONSOR[targetMet(contract) ? "met" : "missed"];
  const payPerRace = roundTo(contract.payPerRace * change, 10_000);
  const terms = shortened(contract, available);
  return {
    id: contract.sponsor,
    style: "Current sponsor",
    contract: newContract({
      ...terms,
      sponsor: contract.sponsor,
      slot: contract.slot,
      payPerRace,
      signingFee: signingFee(payPerRace, terms.lengthInRaces, rng),
      bonus: {
        ...contract.bonus,
        amount: roundTo(contract.bonus.amount * change, 10_000),
      },
    }),
  };
}

/** A place on the car that can be sold now. */
export interface SponsorTalks {
  id: string;
  slot: SponsorSlot;
  /** The deal that is about to end, or null if the place is empty. */
  current: SponsorContract | null;
  offers: SponsorOffer[];
}

/** Five for the primary place, and three for each secondary one. */
const OFFERS_AT_ONCE = 5 + 3 * SECONDARY_UNLOCKS.length;

export const secondarySlots = (racesCompleted: number) =>
  SECONDARY_UNLOCKS.filter((races) => racesCompleted >= races).length;

/**
 * Every place that can be sold now, with the offers for it. They come from the
 * seed and the results, so they only change after a race.
 */
export function sponsorTalks(save: SaveGame): SponsorTalks[] {
  const { racesCompleted, sponsors } = save;
  const seed = yearSeed(save.seed, save.season);
  const toGo = CALENDAR_2026.length - racesCompleted;
  if (toGo <= 0) return [];
  const terms = appeal(save);
  const signed = new Set(
    sponsors.flatMap((s) => (s.next ? [s.sponsor, s.next.sponsor] : s.sponsor)),
  );
  const names = shuffle(SPONSOR_NAMES, rngFor(seed, 221, racesCompleted));
  /** Every place has its own names, so signing one leaves the others alone. */
  const nameFor = (index: number, i: number) => {
    const first = index === 0 ? i : 5 + (index - 1) * 3 + i;
    const own = names.filter((_, n) => n % OFFERS_AT_ONCE === first);
    const isFree = (name: string) => !signed.has(name);
    return own.find(isFree) ?? names.findLast(isFree)!;
  };

  const talk = (
    slot: SponsorSlot,
    index: number,
    current: SponsorContract | null,
  ): SponsorTalks => {
    const available = toGo - (current?.racesLeft ?? 0);
    const rng = rngFor(seed, 220, racesCompleted, index);
    // Next to the current sponsor, there is room for one offer less.
    const styles = SPONSOR_STYLES[slot].filter(
      ({ style }) => !current || slot !== "primary" || style !== "Steady",
    );
    const offers = styles.map((style, i) =>
      makeOffer(slot, style, nameFor(index, i), rng, available, terms),
    );
    if (current) offers.unshift(currentOffer(current, rng, available));
    return { id: current?.sponsor ?? `new-${slot}`, slot, current, offers };
  };

  const isOpen = (contract: SponsorContract) =>
    !contract.next &&
    contract.racesLeft <= NOTICE[contract.slot] &&
    contract.racesLeft < toGo;
  const primary = sponsors.find((s) => s.slot === "primary");
  const secondary = sponsors.filter((s) => s.slot === "secondary");
  const talks: SponsorTalks[] = [];
  if (!primary) talks.push(talk("primary", 0, null));
  else if (isOpen(primary)) talks.push(talk("primary", 0, primary));
  secondary.forEach((contract, i) => {
    if (isOpen(contract)) talks.push(talk("secondary", i + 1, contract));
  });
  // One empty place at a time, so two never compete for the same sponsors.
  if (secondary.length < secondarySlots(racesCompleted)) {
    talks.push(talk("secondary", secondary.length + 1, null));
  }
  return talks;
}

/**
 * Signs an offer and pays the signing fee. A deal that follows on another
 * starts when that one ends. Does nothing if the offer is gone.
 */
export function signSponsor(
  save: SaveGame,
  talksId: string,
  offerId: string,
): SaveGame {
  const talks = sponsorTalks(save).find((t) => t.id === talksId);
  const offer = talks?.offers.find((o) => o.id === offerId);
  if (!talks || !offer) return save;
  const { contract } = offer;
  const { current } = talks;
  const sponsors = current
    ? save.sponsors.map((s) => (s === current ? { ...s, next: contract } : s))
    : talks.slot === "primary"
      ? [contract, ...save.sponsors]
      : [...save.sponsors, contract];
  return {
    ...save,
    version: save.version + 1,
    balance: save.balance + contract.signingFee,
    sponsors,
  };
}

/** What sponsors have promised to pay for a race, 0 being the next one. */
export const sponsorPay = (
  sponsors: SponsorContract[],
  racesAhead: number,
): number =>
  sponsors.reduce((sum, { payPerRace, racesLeft, next }) => {
    if (racesAhead < racesLeft) return sum + payPerRace;
    const started = racesAhead - racesLeft;
    return next && started < next.lengthInRaces ? sum + next.payPerRace : sum;
  }, 0);

const races = (count: number) => `${count} ${count === 1 ? "race" : "races"}`;

/** One race less on a contract, and what comes after its last one. */
function afterRace(
  contract: SponsorContract,
  own: ResultRow[],
  toGo: number,
): { contract: SponsorContract | null; news: string | null; met?: boolean } {
  const { sponsor, slot, renewalCondition, next } = contract;
  const now: SponsorContract = {
    ...contract,
    racesLeft: contract.racesLeft - 1,
    targetHits:
      contract.targetHits + finishesWithin(own, renewalCondition.position),
  };
  if (now.racesLeft > 0) {
    const isNotice =
      now.racesLeft === NOTICE[slot] && now.racesLeft < toGo && !next;
    return {
      contract: now,
      news: isNotice
        ? `${sponsor}’s contract ends in ${races(now.racesLeft)}. Offers for the next one are waiting at HQ.`
        : null,
    };
  }
  const met = targetMet(now);
  if (toGo <= 0) {
    return {
      contract: null,
      news: `${sponsor}’s contract ended with the season. You ${met ? "met" : "missed"} their target.`,
      met,
    };
  }
  if (next) {
    return {
      contract: next,
      news:
        next.sponsor === sponsor
          ? `Your new contract with ${sponsor} starts at the next race.`
          : `${sponsor}’s contract is over. ${next.sponsor} takes their place at the next race.`,
      met,
    };
  }
  if (met) {
    const terms = shortened(contract, toGo);
    return {
      contract: newContract({ ...contract, ...terms }),
      news: `${sponsor} renewed for ${races(terms.lengthInRaces)}, as you met their target.`,
      met,
    };
  }
  return {
    contract: null,
    news: `${sponsor} left at the end of their contract, as you missed their target. New offers are waiting at HQ.`,
    met,
  };
}

/** Moves every contract on by a race. */
export function sponsorsAfterRace(
  { sponsors, reputation, racesCompleted }: SaveGame,
  own: ResultRow[],
): Pick<SaveGame, "sponsors" | "reputation"> & { news: string[] } {
  const round = racesCompleted + 1;
  const toGo = CALENDAR_2026.length - round;
  const after = sponsors.map((contract) => ({
    ...afterRace(contract, own, toGo),
    slot: contract.slot,
  }));
  const news = after.flatMap((a) => a.news ?? []);
  if (toGo > 0 && SECONDARY_UNLOCKS.includes(round)) {
    news.push(
      "There is room for another secondary sponsor. Offers are waiting at HQ.",
    );
  }
  const change = after.reduce(
    (sum, { met, slot }) =>
      met === undefined
        ? sum
        : sum + REPUTATION_CHANGE[slot][met ? "met" : "missed"],
    0,
  );
  return {
    sponsors: after.flatMap(({ contract }) => contract ?? []),
    reputation: limit(reputation + change, 0, 100),
    news,
  };
}
