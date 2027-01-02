import type { BuildingId } from "../campus/buildings";
import type { Triple } from "../three/kit";

// Where everything on the campus stands. One unit is about four meters; the
// player looks from the corner where x and z are highest.

export interface Site {
  label: string;
  /** The middle of the plot on the ground, and its size. */
  x: number;
  z: number;
  w: number;
  d: number;
  /** How high the part that can be clicked reaches. */
  high: number;
  /** Where the label points, from the middle of the plot. */
  tip: Triple;
}

export const SITES: Record<BuildingId, Site> = {
  hq: {
    label: "HQ",
    x: -6.6,
    z: -4.2,
    w: 6,
    d: 5.6,
    high: 9.4,
    tip: [0, 9.9, 0],
  },
  development: {
    label: "Development",
    x: 4.6,
    z: -4.6,
    w: 12,
    d: 5.4,
    high: 3.6,
    tip: [0.8, 3.5, 0],
  },
  staff: {
    label: "Staff",
    x: -7.2,
    z: 3.6,
    w: 6,
    d: 5.2,
    high: 3.5,
    tip: [-0.2, 3.7, -0.2],
  },
  drivers: {
    label: "Drivers",
    x: 0.4,
    z: 3.5,
    w: 5.8,
    d: 5.6,
    high: 3,
    tip: [-0.7, 2.9, 0.7],
  },
  practice: {
    label: "Pit practice",
    x: 8.3,
    z: 3.5,
    w: 7.4,
    d: 5.6,
    high: 2.2,
    tip: [-0.6, 2.3, -1.7],
  },
};

/** The middle of the test track, in driving order. */
export const TRACK: [x: number, z: number][] = [
  [-9, -9.4],
  [-2, -9.9],
  [5, -9.3],
  [11.5, -10],
  [15.4, -7.6],
  [14.2, -3.4],
  [14.5, 0.6],
  [15.4, 4.6],
  [13, 8.4],
  [7, 8.5],
  [0, 8.9],
  [-7, 8.4],
  [-11.8, 8.2],
  [-13.6, 4.8],
  [-12.2, 0.8],
  [-13.8, -3.4],
  [-13, -8],
];

export const ROAD = 1.45;
/** The team's name stands along this line in front. */
export const SIGN: Triple = [-0.2, 0, 11.6];
/** As far as the ground is flat. */
export const FLAT = 21;
