import type { FacilityId, SaveGame } from "@/sim/types";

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

/** The facility in each building that has one. */
export const FACILITY_IN: Partial<Record<BuildingId, FacilityId>> = {
  development: "development",
  drivers: "simulator",
  practice: "practice",
};

/** How far each building has been built up. */
export const levelsOf = ({
  facilities,
}: SaveGame): Partial<Record<BuildingId, number>> =>
  Object.fromEntries(
    Object.entries(FACILITY_IN).map(([place, id]) => [place, facilities[id]]),
  );
