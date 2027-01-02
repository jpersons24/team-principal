import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { replayRace } from "../src/game/race-record";
import type { SaveGame } from "../src/sim/types";

const SAVE = "team-principal:save";

test("ends the race early once both of the player's cars are out", async ({
  page,
}) => {
  const save = JSON.parse(
    readFileSync("src/game/fixtures/schema-2-season.json", "utf8"),
  ) as SaveGame;
  // So fragile that neither car lasts for more than some laps.
  const own = save.teams.find((team) => team.id === save.playerTeamId)!;
  own.car.reliability = -2000;
  const opening = {
    seed: save.seed,
    teamName: own.name,
    sponsor: null,
    engine: null,
    director: null,
    drivers: [null, null],
    numberOne: null,
  };

  await page.clock.install({ time: new Date("2026-03-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-03-01T12:00:01Z"));
  await page.goto("/");
  await page.evaluate(
    (items) => {
      for (const [name, text] of items) localStorage.setItem(name, text);
    },
    [
      ["team-principal:opening:v1", JSON.stringify({ opening, started: true })],
      [SAVE, JSON.stringify(save)],
    ],
  );
  await page.reload();
  const round = save.racesCompleted + 1;
  await expect(page.getByText(new RegExp(`^Race ${round} of`))).toBeVisible();

  await page.getByRole("link", { name: "Start Race Weekend" }).click();
  await page.getByRole("button", { name: "Start the race" }).click();
  await page.clock.runFor(2500);
  await page.getByRole("button", { name: "3 times speed" }).click();

  const news = page.getByText("Both cars are out");
  const decision = page.getByRole("alertdialog");
  await expect(async () => {
    for (let frame = 0; frame < 20; frame++) await page.clock.fastForward(100);
    while (await decision.isVisible()) {
      const retire = decision.getByRole("button", { name: /^Retire/ });
      const any = decision.getByRole("button");
      await ((await retire.count()) > 0 ? retire : any).first().click();
    }
    expect(await news.isVisible()).toBe(true);
  }).toPass({ intervals: [0], timeout: 60_000 });

  // Most of the race was still to come.
  const lap = Number(
    await page
      .getByText(/^Lap \d+ of/)
      .innerText()
      .then((t) => /\d+/.exec(t)![0]),
  );
  expect(lap).toBeLessThan(30);

  for (let frame = 0; frame < 30; frame++) await page.clock.fastForward(100);
  await expect(
    page.getByRole("heading", { level: 1, name: /wins$/ }),
  ).toBeVisible();
  await expect(
    page.getByText(/did not finish\..*did not finish\./),
  ).toBeVisible();

  // It counts like any other race, and its record still leads to this result.
  await page.getByRole("link", { name: "Continue" }).click();
  await expect(
    page.getByText(new RegExp(`^Race ${round + 1} of`)),
  ).toBeVisible();
  const text = await page.evaluate((key) => localStorage.getItem(key), SAVE);
  const { races } = JSON.parse(text!) as SaveGame;
  expect(races).toHaveLength(round);
  expect(replayRace(races.at(-1)!)).not.toBeNull();
});
