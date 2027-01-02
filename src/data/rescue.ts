// The deal an investor offers a team that runs out of money during a season.
// All invented for balance.

const MILLION = 1_000_000;

export const RESCUE = {
  /**
   * What the team has to spend once the debt is gone. After a race, anything
   * above it goes to the investor until they have their money back.
   */
  float: 2 * MILLION,
  /** Added to everything the investor puts in. */
  interest: 0.1,
  /** The share of the prize money they take as long as they are owed. */
  share: 0.25,
  /** Finishes they ask for, for each race that is left. */
  targetsPerRace: 0.6,
  /** Places better than the car should manage. */
  targetPlaces: 2,
  /** Added to what the team owes if the target is missed. */
  penalty: 0.5,
};

export const INVESTORS = [
  "Baroness von Plumm",
  "Crispin Goldthwaite",
  "Madame Lacroix-Dubois",
  "Big Vern Hollister",
  "Sir Alistair Pennyworth-Jones",
  "The Castellani twins",
];

/** How the deal shows up in the money of a race. */
export const TOP_UP = "Investor pays the rest";
export const PAID_BACK = "Paid back to the investor";
export const INVESTOR_SHARE = "Investor’s share of the prize money";
