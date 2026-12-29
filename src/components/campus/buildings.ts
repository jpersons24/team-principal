export type BuildingId =
  "hq" | "development" | "staff" | "drivers" | "practice";

export interface Building {
  id: BuildingId;
  name: string;
  /** For the dock on a phone. */
  short: string;
  purpose: string;
}

export const BUILDINGS: Building[] = [
  { id: "hq", name: "HQ", short: "HQ", purpose: "Money, sponsors and reports" },
  {
    id: "development",
    name: "Development building",
    short: "Car",
    purpose: "The car and its engine",
  },
  {
    id: "staff",
    name: "Staff building",
    short: "Staff",
    purpose: "Your people and morale",
  },
  {
    id: "drivers",
    name: "Driver building",
    short: "Drivers",
    purpose: "Contracts and driver mood",
  },
  {
    id: "practice",
    name: "Pit crew practice center",
    short: "Pit crew",
    purpose: "Faster, cleaner stops",
  },
];

export const buildingById = (id: BuildingId) =>
  BUILDINGS.find((b) => b.id === id)!;
