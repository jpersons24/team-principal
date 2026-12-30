import type { Rating } from "../sim/types.ts";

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
