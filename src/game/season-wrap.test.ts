import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { SaveGame } from "@/sim/types";
import { upgradeSave } from "./save-upgrades";
import { seasonWrap } from "./season-wrap";
import { startWinter } from "./winter";

/** A whole season, from the winter after it. */
function finished(balance: number): SaveGame {
  const url = new URL("./fixtures/schema-2-winter.json", import.meta.url);
  const save = upgradeSave(JSON.parse(readFileSync(url, "utf8"))) as SaveGame;
  const { winter, ...season } = save;
  expect(winter).toBeDefined();
  return { ...season, balance };
}

const over = startWinter(finished(-60_000_000));
const wrap = seasonWrap(over);
const credit = (role: string) => wrap.credits.find((c) => c.role === role)!;

it("tells the season of a team that is over", () => {
  expect(over.ended).toBe(true);
  expect(wrap.title).toBe("Test Racing");
  expect(wrap.credits.map((c) => c.role)).toEqual([
    "Starring",
    "The car by",
    "Best day",
    "Worst day",
    "Stunts",
    "On the road",
    "Produced by",
    "Where the money went",
    "Final standing",
    "The 2027 sequel",
  ]);
  for (const { lines, aside } of wrap.credits) {
    expect(lines.length).toBeGreaterThan(0);
    for (const line of [...lines, aside ?? ""]) {
      expect(line).not.toMatch(/undefined|NaN|Infinity/);
    }
  }
});

it("gets its facts from the results", () => {
  const own = over.races.flatMap((race) =>
    race.results.filter((r) => r.teamId === over.playerTeamId),
  );
  const best = Math.min(
    ...own.filter((r) => !r.retired).map((r) => r.position),
  );
  expect(credit("Best day").lines[0]).toMatch(new RegExp(`, ${best}[a-z]{2}$`));
  const out = own.filter((r) => r.retired).length;
  expect(credit("Stunts").lines[0]).toContain(String(out || "No"));
  expect(credit("Where the money went").lines).toContainEqual(
    expect.stringContaining("Going racing: $46M"),
  );
});

it("looks back on the seasons before", () => {
  const history = [{ season: 2026, place: 11, points: 1, wins: 0 }];
  const { credits } = seasonWrap({ ...over, season: 2027, history });
  expect(credits).toContainEqual({
    role: "Previously",
    lines: ["2026: 11th with 1 point"],
  });
});
