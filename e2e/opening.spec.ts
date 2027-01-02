import { expect, test, type Page } from "@playwright/test";
import { replayRace } from "../src/game/race-record";
import type { SaveGame } from "../src/sim/types";

const SEED = 2026;
const TEAM = "Harbour Racing";
/** The longest frame the race counts in full, in milliseconds. */
const FRAME = 100;
/** Frames to play before looking for a decision. */
const FRAMES = 20;
/** Twice what a race takes at three times speed: 400 seconds. */
const MAX_LOOKS = 400_000 / (FRAME * FRAMES);

/** The player's money, from the bar above the campus. */
const balance = (page: Page) =>
  page
    .getByRole("banner")
    .locator("div", { has: page.getByText("Balance", { exact: true }) })
    .getByRole("definition");

/** Picks the first offer of a choice. */
async function sign(page: Page, choice: string) {
  const offer = page
    .getByRole("group", { name: choice, exact: true })
    .getByRole("radio")
    .first();
  await offer.check();
  await expect(offer).toBeChecked();
}

/** Lets the race run to the flag, and does what the team advises on the way. */
async function playRace(page: Page) {
  const winner = page.getByRole("heading", { level: 1, name: /wins$/ });
  const decision = page.getByRole("alertdialog");
  const answers = decision.getByRole("button");
  const advised = answers.filter({ hasText: "advice" });

  for (let look = 0; look < MAX_LOOKS; look++) {
    for (let frame = 0; frame < FRAMES; frame++) {
      await page.clock.fastForward(FRAME);
    }
    if (await winner.isVisible()) return;
    while (await decision.isVisible()) {
      const answer = (await advised.count()) > 0 ? advised : answers;
      await answer.first().click();
    }
  }
  throw new Error("The race did not finish.");
}

test("plays from naming a team to the end of the first race", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  // The game asks for one random number, its seed. This makes it always the same.
  await page.addInitScript((seed) => {
    const original = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = <T extends ArrayBufferView>(array: T): T => {
      if (!(array instanceof Uint32Array) || array.length !== 1) {
        return original(array);
      }
      array[0] = seed;
      return array;
    };
  }, SEED);
  // The page's clock only moves when the test moves it, so nobody has to wait
  // ten minutes for a race.
  await page.clock.install({ time: new Date("2026-03-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-03-01T12:00:01Z"));

  await page.goto("/");

  await test.step("name the team", async () => {
    await page.getByLabel("Name your team").fill(TEAM);
    await page.getByRole("button", { name: "Enter the season" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: TEAM }),
    ).toBeVisible();
  });

  await test.step("sign everyone", async () => {
    await page.getByRole("link", { name: /Sign a primary sponsor/ }).click();
    await sign(page, "Primary sponsor");
    await page
      .getByRole("link", { name: "Next: Pick an engine supplier" })
      .click();
    await sign(page, "Engine supplier");
    await page
      .getByRole("link", { name: "Next: Hire a technical director" })
      .click();
    await sign(page, "Technical director");
    await page.getByRole("link", { name: "Next: Sign two drivers" }).click();
    // Two from the same pool. Nobody else can sign until one of them goes.
    const pool = page.getByRole("group", { name: "Drivers", exact: true });
    const drivers = pool.getByRole("checkbox");
    await expect(drivers).toHaveCount(10);
    await drivers.nth(0).check();
    await drivers.nth(1).check();
    await expect(drivers.nth(2)).toBeDisabled();
    await drivers.nth(1).uncheck();
    await drivers.nth(2).check();
    await expect(drivers.nth(1)).toBeDisabled();
  });

  await page.getByRole("button", { name: "Start the season" }).click();
  await expect(page.getByText(/^Race 1 of \d+/)).toBeVisible();
  const before = await balance(page).innerText();

  await page.getByRole("link", { name: "Start Race Weekend" }).click();
  await expect(
    page.getByRole("heading", { name: "Pick a plan for each driver" }),
  ).toBeVisible();
  const grandPrix = await page.getByRole("heading", { level: 1 }).innerText();

  await test.step("race", async () => {
    const plans = page.getByRole("group", { name: /starts \d+$/ });
    await expect(plans).toHaveCount(2);
    const [first, second] = [plans.nth(0), plans.nth(1)];
    for (const plan of [first, second]) {
      await expect(plan.getByRole("radio")).toHaveCount(3);
      await expect(plan.getByText("Fastest", { exact: true })).toHaveCount(1);
    }
    // A change stays with its plan while the player looks at another one.
    await first.getByRole("radio", { name: /^2 stops/ }).check();
    const lap = first.getByText(/^Stop after lap/).first();
    const planned = await lap.innerText();
    await first
      .getByRole("button", { name: "Stop a lap later" })
      .first()
      .click();
    const moved = await lap.innerText();
    expect(moved).not.toBe(planned);
    await first.getByRole("radio", { name: /^1 stop/ }).check();
    await first.getByRole("radio", { name: /^2 stops/ }).check();
    await expect(lap).toHaveText(moved);
    await second.getByRole("radio", { name: /^3 stops/ }).check();

    await page.getByRole("button", { name: "Start the race" }).click();
    await expect(page.getByText("Cars to the grid")).toBeVisible();
    await page.clock.runFor(1600);
    await expect(page.getByText("Cars on the grid")).toBeVisible();
    await page.clock.runFor(700);
    await page.getByRole("button", { name: "3 times speed" }).click();
    await playRace(page);
  });

  const line = (name: string) =>
    page
      .getByRole("main")
      .locator("dl > div", { has: page.getByText(name, { exact: true }) })
      .getByRole("definition");
  await expect(line("Balance before the race")).toHaveText(before);
  const after = await line("New balance").innerText();
  expect(after).not.toBe(before);

  await test.step("the mood moved, for a reason", async () => {
    const mood = page.locator("section", {
      has: page.getByRole("heading", { name: "Race team", exact: true }),
    });
    await expect(mood.getByText("You trusted their advice")).toBeVisible();
  });

  await page.getByRole("link", { name: "Continue" }).click();
  const expectSettled = async () => {
    await expect(
      page.getByRole("heading", { level: 1, name: TEAM }),
    ).toBeVisible();
    await expect(page.getByText(/^Race 2 of \d+/)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: `Last Race: ${grandPrix}` }),
    ).toBeVisible();
    await expect(balance(page)).toHaveText(after);
  };
  await test.step("the result counts", expectSettled);

  await page.reload();
  await test.step("the save is still there", expectSettled);

  await test.step("the race can be replayed from its record", async () => {
    const text = await page.evaluate(() =>
      localStorage.getItem("team-principal:save"),
    );
    const { races } = JSON.parse(text!) as SaveGame;
    expect(races[0].record!.orders).not.toHaveLength(0);
    expect(replayRace(races[0])).not.toBeNull();
  });

  expect(errors).toEqual([]);
});
