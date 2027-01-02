// The start of a race: five red lights come on one by one, and when they go out
// the race is on. It is for show only, so the race itself knows nothing of it.

export const LIGHTS = 5;

/** Milliseconds with the cars on the grid before the first light. */
const FORMING_UP = 1400;
const PER_LIGHT = 900;
/** How long all five stay on, which nobody can know ahead. */
const SHORTEST_HOLD = 700;
const LONGEST_HOLD = 1900;
/** How long the dark lights stay in view once the race is on. */
const AFTERWARDS = 1400;

/** The number of lights that are on, "out" once the race is on, then null. */
export type StartLights = number | "out" | null;

/** The lights some milliseconds after the cars lined up. Each race differs. */
export function lightsAt(elapsed: number, seed: number): StartLights {
  const allOn = FORMING_UP + PER_LIGHT * (LIGHTS - 1);
  const share = (seed % 1000) / 1000;
  const out = allOn + SHORTEST_HOLD + (LONGEST_HOLD - SHORTEST_HOLD) * share;
  if (elapsed >= out) return elapsed < out + AFTERWARDS ? "out" : null;
  const on = Math.floor((elapsed - FORMING_UP) / PER_LIGHT) + 1;
  return Math.min(LIGHTS, Math.max(0, on));
}
