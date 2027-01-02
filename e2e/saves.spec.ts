import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const TEAM = "Old Save Racing";
const fixture = (name: string): string =>
  readFileSync(`src/game/fixtures/${name}.json`, "utf8");

/** Opens the game with a save in the browser from an earlier visit. */
async function open(page: Page, key: string, save: string) {
  const { seed } = JSON.parse(fixture("schema-1-season")) as { seed: number };
  const opening = {
    seed,
    teamName: TEAM,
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
      [key, save],
    ],
  );
  await page.reload();
}

const stored = (page: Page) =>
  page.evaluate(() => localStorage.getItem("team-principal:save"));

test("carries on with a season from the first version", async ({ page }) => {
  const old = fixture("schema-1-season");
  await open(page, "team-principal:save:v1", old);
  await expect(page.getByText(/^Race 4 of \d+/)).toBeVisible();
});

test("carries on with a winter from the first version", async ({ page }) => {
  const old = fixture("schema-1-winter");
  await open(page, "team-principal:save:v1", old);
  await expect(
    page.getByRole("heading", { name: "Get ready for 2027" }),
  ).toBeVisible();
});

test("ends a team that cannot pay for another season", async ({ page }) => {
  const { winter, ...season } = JSON.parse(
    fixture("schema-2-winter"),
  ) as Record<string, unknown>;
  expect(winter).toBeDefined();
  const broke = JSON.stringify({ ...season, balance: -60_000_000 });
  await open(page, "team-principal:save", broke);
  await expect(page.getByText(/was the last season/i)).toBeVisible();
  await page.getByRole("button", { name: "Roll the Credits" }).click();
  await expect(page.getByRole("heading", { name: "Starring" })).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("heading", { name: "The End" })).toBeVisible();

  // Nothing brings the team back, only a new one can be started.
  await page.reload();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Start a new team" }).click();
  await expect(page.getByRole("textbox")).toBeVisible();
  expect(await stored(page)).toBeNull();
});

test("leaves a save from a newer version alone", async ({ page }) => {
  const newer = JSON.stringify({ schema: 999 });
  await open(page, "team-principal:save", newer);
  await expect(page.getByText(/newer version of the game/)).toBeVisible();
  await page.getByRole("button", { name: "Load again" }).click();
  await expect(page.getByText(/newer version of the game/)).toBeVisible();
  expect(await stored(page)).toBe(newer);
});
