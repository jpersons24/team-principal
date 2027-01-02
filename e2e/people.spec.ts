import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import type { SaveGame } from "../src/sim/types";

const SAVE = "team-principal:save";

/** Opens the game on a stored season, changed as the test needs it. */
async function open(page: Page, change: (save: SaveGame) => void) {
  const save = JSON.parse(
    readFileSync("src/game/fixtures/schema-3-season.json", "utf8"),
  ) as SaveGame;
  change(save);
  const teamName = save.teams.find((t) => t.id === save.playerTeamId)!.name;
  const opening = {
    seed: save.seed,
    teamName,
    sponsor: null,
    engine: null,
    director: null,
    drivers: [null, null],
    numberOne: null,
  };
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
  await expect(page.getByText(/^Race \d+ of/)).toBeVisible();
}

const stored = async (page: Page): Promise<SaveGame> =>
  JSON.parse((await page.evaluate((key) => localStorage.getItem(key), SAVE))!);

test("hires people, trains the crew and replaces a driver", async ({
  page,
}) => {
  await open(page, (save) => {
    save.balance = 30_000_000;
  });
  await page.goto("/#staff");
  await page
    .getByRole("button", { name: "See candidates for strategist" })
    .click();
  const list = page.getByRole("list", { name: "Candidates for strategist" });
  const name = await list.getByRole("strong").first().innerText();
  await list.getByRole("button", { name: `Hire ${name}` }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  const hired = await stored(page);
  expect(hired.people.strategist.name).toBe(name);
  expect(hired.balance).toBeLessThan(30_000_000);

  await page.goto("/#practice");
  await page.getByRole("button", { name: "Start extra practice" }).click();
  await expect(page.getByText(/^Under way, done in/)).toBeVisible();

  await page.goto("/#drivers");
  const before = (await stored(page)).teams.find(
    (t) => t.id === hired.playerTeamId,
  )!.driverIds;
  await page
    .getByRole("button", { name: /^Replace / })
    .first()
    .click();
  await page
    .getByRole("button", { name: /^Sign .* now$/ })
    .last()
    .click();
  await expect
    .poll(async () => {
      const save = await stored(page);
      return save.teams.find((t) => t.id === save.playerTeamId)!.driverIds[0];
    })
    .not.toBe(before[0]);
});

test("answers a message, and takes a deal when the money is gone", async ({
  page,
}) => {
  await open(page, (save) => {
    save.balance = -2_000_000;
  });
  // Nobody races on without money.
  await expect(
    page.getByRole("link", { name: "Start Race Weekend" }),
  ).toBeHidden();
  const deals = page.getByRole("region", { name: "Rescue deal" });
  const deal = deals.getByRole("button", { name: /^Take the deal from/ });
  await expect(deal).toHaveCount(3);
  await deal.first().click();
  await expect(
    page.getByRole("link", { name: "Start Race Weekend" }),
  ).toBeVisible();
  const saved = await stored(page);
  expect(saved.balance).toBeGreaterThan(0);

  await page.evaluate(
    ([key, text]) => localStorage.setItem(key, text),
    [
      SAVE,
      JSON.stringify({
        ...saved,
        inbox: [
          {
            event: "test",
            season: saved.season,
            round: saved.racesCompleted,
            from: "The canteen",
            title: "Soup or salad?",
            text: "We can only do one.",
            choices: [
              { label: "Soup", effects: { reputation: 1 }, result: "Warm." },
              { label: "Salad", effects: {}, result: "Green." },
            ],
          },
        ],
      }),
    ],
  );
  await page.reload();
  await page.getByRole("link", { name: "Read it and answer" }).click();
  await expect(page.getByText("Soup or salad?")).toBeVisible();
  await page.getByRole("button", { name: "Choose: Soup" }).click();
  await expect(page.getByText("Warm.")).toBeVisible();
  expect((await stored(page)).inbox[0].answer?.choice).toBe(0);
});
