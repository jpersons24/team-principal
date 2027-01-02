import { HAPPY, UNHAPPY } from "../data/morale.ts";
import type { MoraleGroup, Rating } from "../sim/types.ts";

export interface Mood {
  word: string;
  meaning: string;
}

/**
 * Best first. In a race, moods of 70 and up help and moods under 40 hurt, so
 * a band must start at each of those.
 */
const MOODS: [from: Rating, mood: Mood][] = [
  [
    85,
    { word: "Inspired", meaning: "Full belief in the team and its direction." },
  ],
  [
    70,
    { word: "Happy", meaning: "Trust in the team, and glad to be part of it." },
  ],
  [
    55,
    {
      word: "Uneasy",
      meaning:
        "More good than bad, but not yet sure about the team’s direction.",
    },
  ],
  [
    40,
    {
      word: "Worried",
      meaning: "Doubts are growing, and belief in the team is slipping.",
    },
  ],
  [
    0,
    {
      word: "Unhappy",
      meaning: "Little belief left in where the team is going.",
    },
  ],
];

export const moodFor = (score: Rating): Mood =>
  MOODS.find(([from]) => score >= from)?.[1] ?? MOODS[MOODS.length - 1][1];

const MEANS: Record<MoraleGroup, { happy: string; unhappy: string }> = {
  driver: {
    happy: "They drive a little faster, learn faster and ask for less.",
    unhappy: "They drive slower, make more mistakes and learn slowly.",
  },
  raceTeam: {
    happy: "Strategy and setup are better, and drivers learn a bit faster.",
    unhappy: "Strategy and setup are worse, and drivers learn more slowly.",
  },
  pitCrew: {
    happy: "Stops are quicker, with fewer mistakes.",
    unhappy: "Stops are slower, with more mistakes.",
  },
  development: {
    happy: "New parts fail less often.",
    unhappy: "New parts fail more often.",
  },
  office: {
    happy: "New sponsors pay a little more.",
    unhappy: "New sponsors pay less.",
  },
};

/** What a mood does for the team now, or null if it does nothing. */
export const moodMeans = (group: MoraleGroup, score: Rating): string | null =>
  score >= HAPPY
    ? MEANS[group].happy
    : score < UNHAPPY
      ? MEANS[group].unhappy
      : null;
