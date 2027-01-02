import {
  INVESTOR_SHARE,
  INVESTORS,
  PAID_BACK,
  RESCUE,
  TOP_UP,
} from "../data/rescue.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import { rngFor } from "../sim/rng.ts";
import { yearSeed } from "../sim/season.ts";
import type {
  MoneyLine,
  Rescue,
  RescueTerms,
  ResultRow,
  SaveGame,
} from "../sim/types.ts";
import { replaceDriver } from "./driver-swap.ts";
import { expectedPlace } from "./facilities.ts";
import { overall } from "./driver-form.ts";
import { shuffle } from "./random.ts";
import { finishesWithin } from "./sponsors.ts";
import { freeDrivers } from "./winter.ts";

// A team that runs out of money during a season can race on with an investor.
// They cover every bill, and get it all back: after each race from what the team
// does not need, and the rest from the championship payout. So the deal buys
// time, but never another season. Once they are paid back, they leave.

const racesLeft = ({ racesCompleted }: SaveGame) =>
  CALENDAR_2026.length - racesCompleted;

/** Whether the team has to take a deal before it can race on. */
export const needsRescue = (save: SaveGame): boolean =>
  save.balance < 0 && racesLeft(save) > 0 && !save.rescue && !save.ended;

export interface RescueOffer {
  investor: string;
  terms: RescueTerms;
}

/** What the investor pays at once. */
export const rescueMoney = ({ balance }: SaveGame) => RESCUE.float - balance;

const withInterest = (amount: number) => amount * (1 + RESCUE.interest);

/** Three investors, each with another string attached. */
export function rescueOffers(save: SaveGame): RescueOffer[] {
  if (!needsRescue(save)) return [];
  const toGo = racesLeft(save);
  const seed = yearSeed(save.seed, save.season);
  const [one, two, three] = shuffle(
    INVESTORS,
    rngFor(seed, 260, save.racesCompleted),
  );
  const expected =
    CALENDAR_2026.slice(save.racesCompleted).reduce(
      (sum, track) => sum + expectedPlace(save.teams, save.playerTeamId, track),
      0,
    ) / toGo;
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  const rating = (id: string) =>
    overall(save.drivers.find((d) => d.id === id)!.ratings);
  const [weaker] = team.driverIds.toSorted((a, b) => rating(a) - rating(b));
  // Someone who would not get the seat on merit.
  const [friend] = freeDrivers(save, seed, save.season, 8);
  return [
    { investor: one, terms: { kind: "share", share: RESCUE.share } },
    {
      investor: two,
      terms: {
        kind: "target",
        target: {
          position: Math.max(1, Math.round(expected - RESCUE.targetPlaces)),
          times: Math.max(1, Math.ceil(toGo * RESCUE.targetsPerRace)),
        },
      },
    },
    {
      investor: three,
      terms: { kind: "driver", driverId: friend.driver.id, instead: weaker },
    },
  ];
}

/** Takes a deal. The debt is gone at once, and the strings begin. */
export function acceptRescue(
  save: SaveGame,
  kind: RescueTerms["kind"],
): SaveGame {
  const offer = rescueOffers(save).find((o) => o.terms.kind === kind);
  if (!offer) return save;
  const { investor, terms } = offer;
  const signed =
    terms.kind === "driver"
      ? replaceDriver(save, terms.instead, terms.driverId, {
          salary: 0,
          seasonsLeft: 1,
          pointsBonus: 0,
        })
      : save;
  const amount = rescueMoney(save);
  return {
    ...signed,
    version: save.version + 1,
    balance: save.balance + amount,
    rescue: { investor, terms, hits: 0, owed: withInterest(amount) },
  };
}

/** What a race changes about the deal, with its lines for the money. */
export function rescueAfterRace(
  save: SaveGame,
  own: ResultRow[],
  prizeMoney: number,
  /** The balance with everything else in it. */
  balance: number,
): { rescue: Rescue | undefined; lines: MoneyLine[] } | null {
  const { rescue } = save;
  if (!rescue) return null;
  const { terms } = rescue;
  const lines: MoneyLine[] = [];
  const now = { ...rescue };
  if (terms.kind === "share" && prizeMoney > 0) {
    lines.push({ label: INVESTOR_SHARE, amount: -prizeMoney * terms.share });
  }
  if (terms.kind === "target") {
    now.hits += finishesWithin(own, terms.target.position);
  }
  const left = lines.reduce((sum, line) => sum + line.amount, balance);
  if (left < 0) {
    lines.push({ label: TOP_UP, amount: -left });
    now.owed += withInterest(-left);
  } else if (left > RESCUE.float) {
    const amount = Math.min(now.owed, left - RESCUE.float);
    lines.push({ label: PAID_BACK, amount: -amount });
    now.owed -= amount;
    if (now.owed < 1) return { rescue: undefined, lines };
  }
  const isLast = racesLeft(save) === 1;
  if (isLast && terms.kind === "target" && now.hits < terms.target.times) {
    now.owed *= 1 + RESCUE.penalty;
    now.missed = true;
  }
  return { rescue: now, lines };
}
