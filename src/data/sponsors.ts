import type { SponsorSlot } from "../sim/types.ts";

// What sponsors pay and ask for. All invented for balance: the tests play
// whole seasons to see whether every kind of deal is worth thinking about.

/** Pay for a balanced primary sponsor at a new team. Other offers scale from it. */
export const PRIMARY_SPONSOR_PAY = 1_000_000;
export const SECONDARY_SPONSOR_PAY = 200_000;

/** Invented companies. None of them had a web address when they were picked. */
export const SPONSOR_NAMES = [
  "Kestova Cloud",
  "Orvanta Bank",
  "Halvorne Watches",
  "Meridax Logistics",
  "Solenne Airways",
  "Quantrel Software",
  "Bryndahl Insurance",
  "Tessavo Payments",
  "Corvane Security",
  "Lumiqor Telecom",
  "Arkenfeld Hotels",
  "Novarre Pharma",
  "Zephiron Mobile",
  "Strathmoor Capital",
  "Pyrelith Fuels",
  "Vantrose Clothing",
  "Elmhart Finance",
  "Trivanta Networks",
  "Hexalane Robotics",
  "Marquelle Jewelers",
  "Ferrowyn Steel",
  "Skandrel Shipping",
  "Ravensholt Partners",
  "Omnivara Health",
  "Torquine Lubricants",
  "Icarion Aerospace",
  "Sorrelstone Investments",
  "Hydravane Energy",
  "Pelagor Marine",
  "Everlind Insurance",
  "Brevantis Consulting",
  "Calderix Software",
  "Wynterholm Insurance",
  "Zarendo Electronics",
  "Mirelleau Cosmetics",
  "Halcyra Biotech",
  "Dorvina Group",
  "Tavronix Systems",
];

/** Finishing at all counts as a top 24. */
export const ANY_FINISH = 24;

export interface SponsorStyle {
  style: string;
  /** Compared with a balanced offer. */
  pay: number;
  /** The bonus for a good race, as a share of the pay. */
  bonus: number;
  /** In races, when the season is long enough. */
  length: number;
  /** The share of the races that are left which it covers at most. */
  share: number;
  position: number;
  /** Good finishes needed for each race of the deal. */
  rate: number;
}

export const SPONSOR_STYLES: Record<SponsorSlot, SponsorStyle[]> = {
  primary: [
    {
      style: "Safe",
      pay: 0.88,
      bonus: 0.3,
      length: 12,
      share: 1,
      position: ANY_FINISH,
      rate: 0.75,
    },
    {
      style: "Steady",
      pay: 0.94,
      bonus: 0.4,
      length: 18,
      share: 1,
      position: 15,
      rate: 0.15,
    },
    {
      style: "Balanced",
      pay: 1,
      bonus: 0.55,
      length: 12,
      share: 0.9,
      position: 15,
      rate: 0.2,
    },
    {
      style: "Ambitious",
      pay: 1.08,
      bonus: 0.7,
      length: 10,
      share: 0.75,
      position: 12,
      rate: 0.13,
    },
    {
      style: "High stakes",
      pay: 1.18,
      bonus: 1.1,
      length: 6,
      share: 0.6,
      position: 10,
      rate: 0.17,
    },
  ],
  secondary: [
    {
      style: "Safe",
      pay: 1,
      bonus: 0.25,
      length: 6,
      share: 1,
      position: ANY_FINISH,
      rate: 0.75,
    },
    {
      style: "Ambitious",
      pay: 0.8,
      bonus: 1.6,
      length: 5,
      share: 0.8,
      position: 15,
      rate: 0.2,
    },
    {
      style: "High stakes",
      pay: 0.75,
      bonus: 6.5,
      length: 4,
      share: 0.6,
      position: 10,
      rate: 0.25,
    },
  ],
};

/** Offers for the next deal come in with this many races left on the old one. */
export const NOTICE: Record<SponsorSlot, number> = { primary: 3, secondary: 1 };

/** Races to finish before each place for a secondary sponsor opens. */
export const SECONDARY_UNLOCKS = [6, 12];

/** A signing fee, as a share of the pay over the whole deal. */
export const SIGNING_FEE: [number, number] = [0.14, 0.18];

/** The current sponsor pays more if their target is met, and less if not. */
export const CURRENT_SPONSOR = { met: 1.08, missed: 0.85 };

/** What a finished deal does to the team's reputation. */
export const REPUTATION_CHANGE: Record<
  SponsorSlot,
  { met: number; missed: number }
> = {
  primary: { met: 5, missed: -15 },
  secondary: { met: 2, missed: -5 },
};
/** Pay for each point of reputation above or below a new team's. */
export const PAY_PER_REPUTATION = 0.0125;
/** The most that a good reputation adds. */
export const MOST_FOR_REPUTATION = 0.5;

/** How the last few results change what sponsors pay. */
export const FORM = {
  races: 5,
  perPlace: 0.03,
  worst: -0.2,
  best: 0.25,
};

/**
 * Cars that should finish well ahead of a new team's usual place get higher
 * targets, one step for every few places, and more pay for each step.
 */
export const FASTER_CAR = { usual: 22, places: 4, most: 4, pay: 0.05 };
