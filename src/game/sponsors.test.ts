import { describe, expect, it } from "vitest";
import {
  NOTICE,
  REPUTATION_CHANGE,
  SPONSOR_NAMES,
  SPONSOR_STYLES,
} from "@/data/sponsors";
import { CALENDAR_2026 } from "@/data/tracks";
import type {
  CompletedRace,
  ResultRow,
  SaveGame,
  SponsorContract,
} from "@/sim/types";
import { createOffers } from "./offers";
import { createOpening, createSaveGame, racesFunded } from "./opening";
import {
  appeal,
  signSponsor,
  sponsorsAfterRace,
  sponsorTalks,
} from "./sponsors";

const offers = createOffers(7);
const START = createSaveGame({
  ...createOpening(7, "Test Racing"),
  sponsor: offers.sponsors[2].id,
  engine: offers.engines[2].supplier,
  director: offers.directors[2].name,
  drivers: [offers.drivers[0][3].driver.id, offers.drivers[1][3].driver.id],
});
const SEASON = CALENDAR_2026.length;

const finish = (...places: number[]) =>
  places.map((position) => ({
    teamId: START.playerTeamId,
    position,
    retired: null,
  })) as ResultRow[];

/** Races in which both cars finished in the same places every time. */
const raced = (count: number, places = [22, 22]): CompletedRace[] =>
  Array.from(
    { length: count },
    () =>
      ({
        results: finish(...places),
        research: { expected: 22 },
      }) as CompletedRace,
  );

/** The team after some races, with a certain number left for the sponsor. */
function after(
  racesCompleted: number,
  sponsor: Partial<SponsorContract> | null,
  places?: number[],
): SaveGame {
  return {
    ...START,
    racesCompleted,
    races: raced(racesCompleted, places),
    sponsors: sponsor ? [{ ...START.sponsors[0], ...sponsor }] : [],
  };
}

/** Moves the sponsors on, without the rest of the race. */
function settle(save: SaveGame, places = [22, 22]) {
  const { news, ...changed } = sponsorsAfterRace(save, finish(...places));
  const next = {
    ...save,
    ...changed,
    racesCompleted: save.racesCompleted + 1,
    races: [...save.races, ...raced(1, places)],
  };
  return { next, news };
}

const primaryTalks = (save: SaveGame) =>
  sponsorTalks(save).find((t) => t.slot === "primary");
const name = START.sponsors[0].sponsor;

describe("offers for the next contract", () => {
  it("come in with three races left, and say so", () => {
    const save = after(4, { racesLeft: 4 });
    expect(primaryTalks(save)).toBeUndefined();
    const { next, news } = settle(save);
    expect(news[0]).toContain("ends in 3 races");
    const talks = primaryTalks(next)!;
    expect(talks.offers).toHaveLength(5);
    expect(talks.offers[0].id).toBe(name);
    expect(new Set(talks.offers.map((o) => o.id)).size).toBe(5);
  });

  it("never run past the end of the season", () => {
    for (let done = 0; done < SEASON; done++) {
      const racesLeft = Math.min(NOTICE.primary, SEASON - done);
      for (const sponsor of [{ racesLeft }, null]) {
        const save = after(done, sponsor);
        for (const { offers, current } of sponsorTalks(save)) {
          for (const { contract } of offers) {
            const { lengthInRaces, renewalCondition } = contract;
            expect(lengthInRaces).toBeGreaterThan(0);
            expect(lengthInRaces).toBeLessThanOrEqual(
              SEASON - done - (current?.racesLeft ?? 0),
            );
            expect(renewalCondition.times).toBeLessThanOrEqual(
              lengthInRaces * 2,
            );
          }
        }
      }
    }
    expect(primaryTalks(after(SEASON - 3, { racesLeft: 3 }))).toBeUndefined();
    expect(sponsorTalks(after(SEASON, null))).toEqual([]);
  });

  it("stay the same until the next race", () => {
    const save = after(8, { racesLeft: 3 });
    expect(sponsorTalks({ ...save, balance: 0 })).toEqual(sponsorTalks(save));
    expect(sponsorTalks(after(9, { racesLeft: 2 }))).not.toEqual(
      sponsorTalks(save),
    );
  });

  it("from the current sponsor depend on their target", () => {
    const pay = (targetHits: number) =>
      primaryTalks(after(8, { racesLeft: 3, targetHits }))!.offers[0].contract
        .payPerRace;
    expect(pay(9)).toBeGreaterThan(START.sponsors[0].payPerRace);
    expect(pay(0)).toBeLessThan(START.sponsors[0].payPerRace);
  });

  it("get better with results and reputation", () => {
    const total = (save: SaveGame) =>
      primaryTalks(save)!.offers.reduce(
        (sum, o) => sum + o.contract.payPerRace,
        0,
      );
    const usual = total(after(5, null));
    expect(total(after(5, null, [18, 18]))).toBeGreaterThan(usual);
    expect(total(after(5, null, [24, 24]))).toBeLessThan(usual);
    expect(total({ ...after(5, null), reputation: 5 })).toBeLessThan(usual);
    expect(appeal(after(5, null, [1, 1])).form).toBe(0.25);
  });

  it("ask more of a faster car", () => {
    const save = after(5, null);
    const faster = {
      ...save,
      teams: save.teams.map((t) =>
        t.id === save.playerTeamId
          ? { ...t, car: { ...t.car, aero: 99, engine: 99 } }
          : t,
      ),
    };
    const target = (s: SaveGame) =>
      primaryTalks(s)!.offers.at(-1)!.contract.renewalCondition.position;
    expect(target(save)).toBe(10);
    expect(target(faster)).toBe(6);
  });
});

describe("signing", () => {
  it("leaves the offers for other places alone", () => {
    const save = after(8, { racesLeft: 3 });
    const [first, second] = sponsorTalks(save);
    for (const { id } of first.offers) {
      expect(sponsorTalks(signSponsor(save, first.id, id))).toEqual([second]);
    }
  });

  it("pays the fee now, and starts when the old contract ends", () => {
    const save = after(8, { racesLeft: 3 });
    const offer = primaryTalks(save)!.offers[2];
    const signed = signSponsor(save, name, offer.id);
    expect(signed.balance).toBe(save.balance + offer.contract.signingFee);
    expect(signed.version).toBe(save.version + 1);
    expect(primaryTalks(signed)).toBeUndefined();
    // Nobody can be paid twice.
    expect(signSponsor(signed, name, offer.id)).toBe(signed);

    let now = signed;
    for (let i = 0; i < 2; i++) now = settle(now).next;
    expect(now.sponsors[0].sponsor).toBe(name);
    const { next, news } = settle(now);
    expect(next.sponsors[0]).toEqual(offer.contract);
    expect(news[0]).toContain(offer.id);
  });

  it("fills an empty place from the next race", () => {
    const save = after(8, null);
    const { id, offers } = primaryTalks(save)!;
    const signed = signSponsor(save, id, offers[0].id);
    expect(signed.sponsors).toEqual([offers[0].contract]);
  });

  it("counts towards how long the money lasts", () => {
    const [contract] = START.sponsors;
    const short = { ...contract, payPerRace: 1, racesLeft: 2 };
    expect(racesFunded(0, [short], 10, 1)).toBe(2);
    const next = { ...contract, payPerRace: 1, lengthInRaces: 3 };
    expect(racesFunded(0, [{ ...short, next }], 10, 1)).toBe(5);
  });
});

describe("a contract nobody replaced", () => {
  it("renews if the target was met, for no more than the season", () => {
    const save = after(18, { racesLeft: 1, targetHits: 9 });
    const { next, news } = settle(save);
    expect(next.sponsors[0]).toMatchObject({
      sponsor: name,
      racesLeft: SEASON - 19,
      lengthInRaces: SEASON - 19,
      targetHits: 0,
      payPerRace: START.sponsors[0].payPerRace,
    });
    expect(news[0]).toContain("renewed");
    expect(next.reputation).toBe(
      START.reputation + REPUTATION_CHANGE.primary.met,
    );
  });

  it("ends if it was missed, and leaves a place to fill", () => {
    const { next } = settle(after(11, { racesLeft: 1 }));
    expect(next.sponsors).toEqual([]);
    expect(next.reputation).toBe(
      START.reputation + REPUTATION_CHANGE.primary.missed,
    );
    expect(primaryTalks(next)!.offers).toHaveLength(5);
  });
});

describe("secondary sponsors", () => {
  const secondary = (save: SaveGame) =>
    sponsorTalks(save).filter((t) => t.slot === "secondary");

  it("can join after race 6, and a second one after race 12", () => {
    const { next, news } = settle(after(5, {}));
    expect(news.at(-1)).toContain("secondary");
    expect(secondary(after(5, {}))).toEqual([]);
    let save = next;
    const [first] = secondary(save);
    expect(first.offers).toHaveLength(SPONSOR_STYLES.secondary.length);
    save = signSponsor(save, first.id, first.offers[0].id);
    expect(save.sponsors.map((s) => s.slot)).toEqual(["primary", "secondary"]);
    expect(secondary(save)).toEqual([]);
    save = { ...save, racesCompleted: 12 };
    const [second] = secondary(save);
    save = signSponsor(save, second.id, second.offers[0].id);
    expect(save.sponsors).toHaveLength(3);
    expect(secondary(save)).toEqual([]);
  });

  it("pay less than a primary sponsor, for shorter", () => {
    for (let done = 6; done < 18; done++) {
      for (const { contract } of secondary(after(done, {}))[0].offers) {
        expect(contract.payPerRace).toBeLessThan(400_000);
        expect(contract.lengthInRaces).toBeLessThanOrEqual(6);
      }
    }
  });
});

it("has enough different sponsor names for every offer at once", () => {
  expect(new Set(SPONSOR_NAMES).size).toBe(SPONSOR_NAMES.length);
  // Three contracts with a next one signed, and offers for three places.
  expect(SPONSOR_NAMES.length).toBeGreaterThanOrEqual(6 + 5 + 3 + 3);
});
