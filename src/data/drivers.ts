import type { Driver } from "../sim/types.ts";

// Names and birth years are real. Ratings are estimates made for this game.
type Row = [
  code: string,
  name: string,
  birthYear: number,
  pace: number,
  consistency: number,
  tireManagement: number,
  wetWeather: number,
  racecraft: number,
  feedback: number,
  potential: number,
];

const toDriver = ([code, name, birthYear, ...r]: Row): Driver => ({
  id: code.toLowerCase(),
  code,
  name,
  birthYear,
  ratings: {
    pace: r[0],
    consistency: r[1],
    tireManagement: r[2],
    wetWeather: r[3],
    racecraft: r[4],
    feedback: r[5],
  },
  potential: r[6],
});

/** The 22 drivers who started 2026 in a race seat. */
export const RACE_DRIVERS: Driver[] = (
  [
    ["GAS", "Pierre Gasly", 1996, 86, 85, 83, 87, 85, 84, 87],
    ["COL", "Franco Colapinto", 2003, 79, 72, 75, 75, 78, 74, 85],
    ["ALO", "Fernando Alonso", 1981, 88, 90, 90, 90, 93, 95, 91],
    ["STR", "Lance Stroll", 1998, 77, 74, 76, 82, 78, 72, 79],
    ["ALB", "Alexander Albon", 1996, 86, 85, 86, 83, 85, 85, 87],
    ["SAI", "Carlos Sainz", 1994, 88, 88, 88, 86, 88, 92, 89],
    ["BOR", "Gabriel Bortoleto", 2004, 83, 79, 80, 80, 80, 79, 90],
    ["HUL", "Nico Hülkenberg", 1987, 85, 87, 83, 87, 85, 88, 86],
    ["PER", "Sergio Pérez", 1990, 81, 80, 89, 77, 88, 83, 83],
    ["BOT", "Valtteri Bottas", 1989, 84, 88, 83, 82, 79, 90, 86],
    ["LEC", "Charles Leclerc", 1997, 94, 88, 89, 86, 91, 88, 95],
    ["HAM", "Lewis Hamilton", 1985, 91, 91, 93, 94, 94, 92, 93],
    ["OCO", "Esteban Ocon", 1996, 82, 82, 81, 85, 84, 80, 84],
    ["BEA", "Oliver Bearman", 2005, 85, 77, 80, 81, 83, 79, 92],
    ["NOR", "Lando Norris", 1999, 94, 90, 90, 89, 87, 89, 95],
    ["PIA", "Oscar Piastri", 2001, 92, 90, 87, 82, 90, 86, 95],
    ["ANT", "Kimi Antonelli", 2006, 95, 89, 89, 90, 89, 85, 98],
    ["RUS", "George Russell", 1998, 93, 90, 88, 90, 90, 90, 94],
    ["LAW", "Liam Lawson", 2002, 84, 80, 81, 82, 85, 80, 87],
    ["LIN", "Arvid Lindblad", 2007, 82, 74, 76, 78, 80, 75, 92],
    ["VER", "Max Verstappen", 1997, 98, 95, 93, 97, 98, 94, 98],
    ["HAD", "Isack Hadjar", 2004, 87, 82, 82, 83, 84, 80, 92],
  ] satisfies Row[]
).map((row) => toDriver(row));

/** The 15 reserve and test drivers the player can sign. */
export const DRIVER_POOL: Driver[] = (
  [
    ["FOR", "Leonardo Fornaroli", 2004, 77, 82, 79, 74, 76, 74, 88],
    ["OWA", "Pato O’Ward", 1999, 81, 74, 76, 73, 82, 76, 84],
    ["VES", "Frederik Vesti", 2002, 76, 78, 77, 75, 75, 79, 82],
    ["TSU", "Yuki Tsunoda", 2000, 82, 76, 75, 79, 79, 74, 84],
    ["IWA", "Ayumu Iwasa", 2001, 77, 78, 76, 78, 76, 76, 83],
    ["GIO", "Antonio Giovinazzi", 1993, 76, 77, 79, 76, 75, 83, 79],
    ["BRO", "Luke Browning", 2002, 77, 77, 75, 76, 76, 77, 85],
    ["CRA", "Jak Crawford", 2005, 76, 76, 75, 74, 75, 75, 85],
    ["VAN", "Stoffel Vandoorne", 1992, 76, 83, 80, 77, 77, 87, 81],
    ["DOO", "Jack Doohan", 2003, 74, 68, 73, 73, 71, 74, 82],
    ["HIR", "Ryo Hirakawa", 1994, 74, 82, 82, 76, 78, 82, 80],
    ["ARO", "Paul Aron", 2004, 76, 78, 76, 75, 76, 75, 84],
    ["MAI", "Kush Maini", 2000, 71, 70, 72, 70, 70, 70, 76],
    ["ZHO", "Zhou Guanyu", 1999, 73, 80, 80, 75, 76, 77, 79],
    ["HER", "Colton Herta", 2000, 79, 70, 72, 71, 80, 74, 84],
  ] satisfies Row[]
).map((row) => toDriver(row));
