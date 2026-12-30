import type { RaceCar } from "./race-types.ts";

export type DamagedPart =
  "front wing" | "sidepod" | "floor" | "engine" | "gearbox";

export interface Wound {
  part: DamagedPart;
  lap: number;
  /** Seconds it costs per lap, patched or not. */
  loss: number;
  /** The crew has done what it can. */
  patched: boolean;
}

/**
 * What a pit crew can do about each part: the share of the time loss that is
 * left, and the seconds it takes on top of the tires. A front wing is swapped
 * for a new one, but the rest can only be patched up during a race.
 */
const REPAIRS: Record<DamagedPart, { left: number; seconds: number }> = {
  "front wing": { left: 0, seconds: 7 },
  sidepod: { left: 0.4, seconds: 5 },
  floor: { left: 0.6, seconds: 5 },
  engine: { left: 0.5, seconds: 4 },
  gearbox: { left: 0.5, seconds: 4 },
};

/** Which part takes the hit, for a roll from 0 to 1. */
export const partFor = (roll: number): DamagedPart =>
  roll < 0.5 ? "front wing" : roll < 0.8 ? "sidepod" : "floor";

/** Seconds a lap the part still costs once the crew has worked on it. */
export const lossAfter = ({ part, loss }: Pick<Wound, "part" | "loss">) =>
  loss * REPAIRS[part].left;

export const repairSeconds = (part: DamagedPart) => REPAIRS[part].seconds;

export interface Repair {
  part: DamagedPart;
  /** Seconds a lap it still costs. 0 is as good as new. */
  left: number;
}

/** What working on every open wound would save per lap, and how long it takes. */
export function possibleRepair(wounds: Wound[]) {
  const open = wounds.filter((w) => !w.patched);
  return {
    perLap: open.reduce((sum, w) => sum + w.loss - lossAfter(w), 0),
    // The crew works on everything at the same time.
    seconds: Math.max(0, ...open.map((w) => repairSeconds(w.part))),
  };
}

/** Whether a repair wins back the time it takes before the flag. */
export function isWorthwhile(wounds: Wound[], lapsLeft: number): boolean {
  const { perLap, seconds } = possibleRepair(wounds);
  return perLap * lapsLeft > seconds;
}

export const totalLoss = (wounds: Wound[]) =>
  wounds.reduce((sum, w) => sum + w.loss, 0);

export function addWound(car: RaceCar, wound: Omit<Wound, "patched">): void {
  car.wounds = [...car.wounds, { ...wound, patched: false }];
  car.damage = totalLoss(car.wounds);
}

/** Works on every open wound, and says what became of each. */
export function repair(car: RaceCar): Repair[] {
  const open = car.wounds.filter((w) => !w.patched);
  car.wounds = car.wounds
    .map((w) => (w.patched ? w : { ...w, loss: lossAfter(w), patched: true }))
    .filter((w) => w.loss > 0);
  car.damage = totalLoss(car.wounds);
  return open.map((w) => ({ part: w.part, left: lossAfter(w) }));
}
