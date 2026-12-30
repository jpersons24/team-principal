import { expect, it } from "vitest";
import { moodFor } from "./mood";

it("puts a score in words", () => {
  const words = [100, 85, 84, 70, 69, 60, 55, 54, 40, 39, 0].map(
    (score) => moodFor(score).word,
  );
  expect(words).toEqual([
    "Inspired",
    "Inspired",
    "Happy",
    "Happy",
    "Uneasy",
    "Uneasy",
    "Uneasy",
    "Worried",
    "Worried",
    "Unhappy",
    "Unhappy",
  ]);
});
