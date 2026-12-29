import type { Track } from "../sim/types.ts";

// The 23 races of 2026 as they were run. Dates and lap lengths are real; the
// Bahrain Grand Prix moved to Sepang and Saudi Arabia was cancelled. Everything
// after the lap count is an estimate made for this game.
type Row = [
  id: string,
  grandPrix: string,
  circuit: string,
  date: string,
  lengthKm: number,
  laps: number,
  baseLap: number,
  pitLoss: number,
  aeroWeight: number,
  overtaking: number,
  tireWear: number,
  rainChance: number,
  safetyCarChance: number,
];

// prettier-ignore
const ROWS: Row[] = [
  ["australia", "Australian", "Albert Park", "2026-03-08", 5.278, 58, 81, 17, 0.55, 0.4, 0.9, 0.25, 0.6],
  ["china", "Chinese", "Shanghai International Circuit", "2026-03-15", 5.451, 56, 96, 20, 0.55, 0.6, 1.1, 0.2, 0.45],
  ["japan", "Japanese", "Suzuka", "2026-03-29", 5.807, 53, 92, 20, 0.7, 0.35, 1.15, 0.25, 0.5],
  ["miami", "Miami", "Miami International Autodrome", "2026-05-03", 5.412, 57, 90, 17, 0.5, 0.5, 0.9, 0.2, 0.5],
  ["canada", "Canadian", "Circuit Gilles Villeneuve", "2026-05-24", 4.361, 70, 75, 16, 0.4, 0.55, 0.85, 0.35, 0.6],
  ["monaco", "Monaco", "Circuit de Monaco", "2026-06-07", 3.337, 78, 75, 17, 0.85, 0.04, 0.8, 0.2, 0.65],
  ["barcelona", "Barcelona-Catalunya", "Circuit de Barcelona-Catalunya", "2026-06-14", 4.657, 66, 77, 20, 0.7, 0.4, 1.25, 0.1, 0.35],
  ["austria", "Austrian", "Red Bull Ring", "2026-06-28", 4.318, 71, 68, 18, 0.45, 0.65, 1.1, 0.25, 0.4],
  ["britain", "British", "Silverstone", "2026-07-05", 5.891, 52, 90, 18, 0.65, 0.55, 1.2, 0.35, 0.5],
  ["belgium", "Belgian", "Spa-Francorchamps", "2026-07-19", 7.004, 44, 107, 17, 0.5, 0.65, 1.1, 0.4, 0.5],
  ["hungary", "Hungarian", "Hungaroring", "2026-07-26", 4.381, 70, 79, 18, 0.8, 0.2, 1.1, 0.2, 0.35],
  ["netherlands", "Dutch", "Zandvoort", "2026-08-23", 4.259, 72, 73, 18, 0.75, 0.2, 1.05, 0.3, 0.55],
  ["italy", "Italian", "Monza", "2026-09-06", 5.793, 53, 82, 21, 0.2, 0.7, 0.9, 0.12, 0.4],
  ["spain", "Spanish", "Madring", "2026-09-13", 5.414, 57, 92, 20, 0.6, 0.4, 1, 0.08, 0.55],
  ["azerbaijan", "Azerbaijan", "Baku City Circuit", "2026-09-26", 6.003, 51, 104, 18, 0.35, 0.65, 0.8, 0.08, 0.65],
  ["bahrain", "Bahrain", "Sepang International Circuit", "2026-10-04", 5.543, 56, 95, 20, 0.6, 0.6, 1.25, 0.45, 0.4],
  ["singapore", "Singapore", "Marina Bay Street Circuit", "2026-10-11", 4.94, 62, 95, 25, 0.75, 0.2, 1, 0.3, 0.7],
  ["united-states", "United States", "Circuit of the Americas", "2026-10-25", 5.513, 56, 97, 18, 0.6, 0.6, 1.15, 0.15, 0.4],
  ["mexico", "Mexico City", "Autódromo Hermanos Rodríguez", "2026-11-01", 4.304, 71, 79, 20, 0.45, 0.45, 0.9, 0.1, 0.5],
  ["brazil", "São Paulo", "Interlagos", "2026-11-08", 4.309, 71, 72, 18, 0.55, 0.65, 1.05, 0.4, 0.55],
  ["las-vegas", "Las Vegas", "Las Vegas Strip Circuit", "2026-11-21", 6.201, 50, 95, 18, 0.25, 0.7, 0.85, 0.05, 0.5],
  ["qatar", "Qatar", "Lusail International Circuit", "2026-11-29", 5.419, 57, 84, 24, 0.7, 0.4, 1.2, 0.02, 0.4],
  ["abu-dhabi", "Abu Dhabi", "Yas Marina Circuit", "2026-12-06", 5.281, 58, 87, 19, 0.55, 0.5, 0.95, 0.02, 0.35],
];

export const CALENDAR_2026: Track[] = ROWS.map(
  ([
    id,
    grandPrix,
    circuit,
    date,
    lengthKm,
    laps,
    baseLap,
    pitLoss,
    aeroWeight,
    overtaking,
    tireWear,
    rainChance,
    safetyCarChance,
  ]) => ({
    id,
    grandPrix: `${grandPrix} Grand Prix`,
    circuit,
    date,
    lengthKm,
    laps,
    baseLap,
    pitLoss,
    aeroWeight,
    overtaking,
    tireWear,
    rainChance,
    safetyCarChance,
  }),
);
