import type { EngineSupplier } from "../sim/types.ts";

// Every starting price in the game, in dollars. All invented for balance:
// change them here and run the tests to see whether the opening still works.

const MILLION = 1_000_000;

/** What the financiers put in for their last year. */
export const STARTING_BUDGET = 45 * MILLION;

/** Travel, wages and running the factory, for each race. */
export const RUNNING_COST_PER_RACE = 2 * MILLION;

/** Prize money for each car, by finishing place. */
export const PRIZE_MONEY = [
  5, 4, 3.4, 3, 2.6, 2.3, 2, 1.8, 1.6, 1.4, 1.2, 1.05, 0.9, 0.75, 0.6, 0.5,
  0.45, 0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1,
].map((millions) => millions * MILLION);

/** What it takes to put the car right after each kind of trouble. */
export const REPAIR_COST = {
  crash: 0.6 * MILLION,
  breakdown: 0.3 * MILLION,
  damage: 0.15 * MILLION,
};

export const STARTING_REPUTATION = 20;
export const STARTING_MORALE = 60;

/** Number one status: a share off the salary, and what it does to the other driver. */
export const NUMBER_ONE_DISCOUNT = 0.2;
export const NUMBER_ONE_TEAMMATE_MORALE = -8;

export interface EngineOffer {
  supplier: EngineSupplier;
  /** Supply for the whole season. */
  cost: number;
  engine: number;
  reliability: number;
  note: string;
}

export const ENGINE_OFFERS: EngineOffer[] = [
  {
    supplier: "Mercedes",
    cost: 25 * MILLION,
    engine: 90,
    reliability: 75,
    note: "The benchmark, priced like it.",
  },
  {
    supplier: "Red Bull Ford",
    cost: 21.5 * MILLION,
    engine: 88,
    reliability: 71,
    note: "Nearly as quick, a little more fragile.",
  },
  {
    supplier: "Ferrari",
    cost: 17 * MILLION,
    engine: 85,
    reliability: 73,
    note: "Solid everywhere, for a fair price.",
  },
  {
    supplier: "Audi",
    cost: 12.5 * MILLION,
    engine: 80,
    reliability: 72,
    note: "Down on power, but it tends to finish.",
  },
  {
    supplier: "Honda",
    cost: 8.5 * MILLION,
    engine: 73,
    reliability: 64,
    note: "Cheap, slow and still being fixed.",
  },
];

/** Pay for a balanced primary sponsor at a new team. Other offers scale from it. */
export const PRIMARY_SPONSOR_PAY = 1 * MILLION;

/** Sponsors are small companies, all invented. */
export const SPONSOR_NAMES = [
  "Harrow Hand Tools",
  "Pellworth Biscuits",
  "Quillon Broadband",
  "Tarn & Vale Boots",
  "Osterby Kayaks",
  "Lumenfold Lamps",
  "Brackwell Pumps",
  "Cardew Van Hire",
  "Nettlecombe Tea",
  "Fennimore Paints",
  "Ridgeline Tents",
  "Saltmarsh Crisps",
  "Vantry Payroll",
  "Copperlane Coffee",
  "Dunmore Mattresses",
];

/** Technical directors are invented people. */
export const DIRECTOR_NAMES = [
  "Marta Lindqvist",
  "Owen Tregarth",
  "Priya Venkataraj",
  "Tomás Arrieta",
  "Hanneke Vos",
  "Kwabena Asante-Reid",
  "Giulia Morandotti",
  "Yusuf Demirhan",
  "Claire Beaumarchand",
  "Ren Takamori",
  "Isla Drummond-Fyfe",
  "Mateusz Wronka",
];

export const DIRECTOR_TEMPERAMENTS = [
  "Calm. Keeps people steady when parts fail.",
  "Demanding. Gets results, and tires people out.",
  "Inventive. Big ideas that do not always work.",
  "Methodical. Slow to start, rarely wrong.",
  "Loyal. Hard for a rival team to poach.",
];

export type DriverType =
  "rookie" | "pay" | "veteran" | "midfield" | "fallen-star";

export const DRIVER_TYPES: Record<
  DriverType,
  {
    label: string;
    strength: string;
    drawback: string;
    /** Salary range for a season. A pay driver's backers pay the team. */
    salary: [number, number];
    seasons: number;
  }
> = {
  rookie: {
    label: "Raw rookie",
    strength: "Cheap, with room to grow",
    drawback: "Makes mistakes",
    salary: [0.6 * MILLION, 1.2 * MILLION],
    seasons: 2,
  },
  pay: {
    label: "Backed driver",
    strength: "Brings sponsor money",
    drawback: "Off the pace",
    salary: [-4.5 * MILLION, -3 * MILLION],
    seasons: 1,
  },
  veteran: {
    label: "Steady veteran",
    strength: "Reliable, with good feedback",
    drawback: "Little left to improve",
    salary: [2.4 * MILLION, 3.4 * MILLION],
    seasons: 1,
  },
  midfield: {
    label: "All-rounder",
    strength: "Solid at everything",
    drawback: "No standout skill",
    salary: [2.8 * MILLION, 3.8 * MILLION],
    seasons: 2,
  },
  "fallen-star": {
    label: "Fallen star",
    strength: "The quickest you can sign",
    drawback: "Expensive, and easily unhappy",
    salary: [6 * MILLION, 8 * MILLION],
    seasons: 1,
  },
};

/** Which kind of signing each reserve driver is in this game. */
export const DRIVER_POOL_TYPES: Record<string, DriverType> = {
  for: "rookie",
  bro: "rookie",
  cra: "rookie",
  aro: "rookie",
  mai: "pay",
  zho: "pay",
  doo: "pay",
  gio: "veteran",
  van: "veteran",
  hir: "veteran",
  ves: "midfield",
  iwa: "midfield",
  tsu: "fallen-star",
  owa: "fallen-star",
  her: "fallen-star",
};
