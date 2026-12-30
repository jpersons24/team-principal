import type { Team } from "../sim/types.ts";

// Line-ups and engines are those that started 2026. Car and staff ratings are
// estimates made for this game, guided by the final 2026 standings.
export const RIVAL_TEAMS: Team[] = [
  {
    id: "mercedes",
    name: "Mercedes",
    engineSupplier: "Mercedes",
    car: { aero: 94, engine: 95, reliability: 86 },
    staff: { strategist: 86, raceEngineers: [88, 88], pitCrew: 85 },
    driverIds: ["ant", "rus"],
  },
  {
    id: "ferrari",
    name: "Ferrari",
    engineSupplier: "Ferrari",
    car: { aero: 91, engine: 89, reliability: 84 },
    staff: { strategist: 78, raceEngineers: [84, 82], pitCrew: 92 },
    driverIds: ["lec", "ham"],
  },
  {
    id: "red-bull",
    name: "Red Bull",
    engineSupplier: "Red Bull Ford",
    car: { aero: 89, engine: 90, reliability: 82 },
    staff: { strategist: 90, raceEngineers: [92, 82], pitCrew: 92 },
    driverIds: ["ver", "had"],
  },
  {
    id: "mclaren",
    name: "McLaren",
    engineSupplier: "Mercedes",
    car: { aero: 90, engine: 92, reliability: 80 },
    staff: { strategist: 82, raceEngineers: [88, 87], pitCrew: 90 },
    driverIds: ["nor", "pia"],
  },
  {
    id: "racing-bulls",
    name: "Racing Bulls",
    engineSupplier: "Red Bull Ford",
    car: { aero: 77, engine: 88, reliability: 80 },
    staff: { strategist: 78, raceEngineers: [79, 78], pitCrew: 85 },
    driverIds: ["law", "lin"],
  },
  {
    id: "alpine",
    name: "Alpine",
    engineSupplier: "Mercedes",
    car: { aero: 74, engine: 90, reliability: 80 },
    staff: { strategist: 74, raceEngineers: [80, 76], pitCrew: 76 },
    driverIds: ["gas", "col"],
  },
  {
    id: "haas",
    name: "Haas",
    engineSupplier: "Ferrari",
    car: { aero: 69, engine: 86, reliability: 78 },
    staff: { strategist: 74, raceEngineers: [77, 78], pitCrew: 72 },
    driverIds: ["oco", "bea"],
  },
  {
    id: "audi",
    name: "Audi",
    engineSupplier: "Audi",
    car: { aero: 71, engine: 80, reliability: 74 },
    staff: { strategist: 75, raceEngineers: [78, 80], pitCrew: 76 },
    driverIds: ["bor", "hul"],
  },
  {
    id: "williams",
    name: "Williams",
    engineSupplier: "Mercedes",
    car: { aero: 64, engine: 90, reliability: 79 },
    staff: { strategist: 76, raceEngineers: [80, 82], pitCrew: 76 },
    driverIds: ["alb", "sai"],
  },
  {
    id: "aston-martin",
    name: "Aston Martin",
    engineSupplier: "Honda",
    car: { aero: 65, engine: 73, reliability: 66 },
    staff: { strategist: 78, raceEngineers: [84, 77], pitCrew: 78 },
    driverIds: ["alo", "str"],
  },
  {
    id: "cadillac",
    name: "Cadillac",
    engineSupplier: "Ferrari",
    car: { aero: 57, engine: 84, reliability: 73 },
    staff: { strategist: 70, raceEngineers: [76, 77], pitCrew: 68 },
    driverIds: ["per", "bot"],
  },
];

/** A typical new team, for tests and the command line. */
export const SAMPLE_PLAYER_TEAM: Team = {
  id: "player",
  name: "New Team",
  engineSupplier: "Ferrari",
  car: { aero: 62, engine: 85, reliability: 73 },
  staff: { strategist: 60, raceEngineers: [62, 60], pitCrew: 58 },
  driverIds: ["tsu", "zho"],
};

/** Dots on the race map. The player's team uses the game's own orange. */
export const TEAM_COLORS: Record<string, string> = {
  mercedes: "#1fd6bd",
  ferrari: "#e5283f",
  "red-bull": "#4a7fe0",
  mclaren: "#f2b33d",
  "racing-bulls": "#8fb0ff",
  alpine: "#2fa8ea",
  haas: "#9aa1a9",
  audi: "#b59f92",
  williams: "#3667d6",
  "aston-martin": "#2f9c78",
  cadillac: "#dcdfe3",
};
