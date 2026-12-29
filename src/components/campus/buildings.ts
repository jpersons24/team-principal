export type BuildingId =
  "hq" | "development" | "staff" | "drivers" | "practice";

export interface Building {
  id: BuildingId;
  name: string;
  purpose: string;
}

export const BUILDINGS: Building[] = [
  { id: "hq", name: "HQ", purpose: "Money, sponsors and reports" },
  {
    id: "development",
    name: "Development building",
    purpose: "The car and its engine",
  },
  { id: "staff", name: "Staff building", purpose: "Your people and morale" },
  {
    id: "drivers",
    name: "Driver building",
    purpose: "Contracts and driver mood",
  },
  {
    id: "practice",
    name: "Pit crew practice center",
    purpose: "Faster, cleaner stops",
  },
];

export const buildingById = (id: BuildingId) =>
  BUILDINGS.find((b) => b.id === id)!;
