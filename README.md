# Team Principal

A Formula One team management game. The full design and build plan are in
[docs/design-doc.md](docs/design-doc.md).

## Run it

You need Node 22, version 22.12 or newer.

```sh
npm install
npm run dev
```

Then open http://localhost:3000.

## Commands

| Command            | What it does                                      |
| ------------------ | ------------------------------------------------- |
| `npm run dev`      | Runs the game locally                             |
| `npm test`         | Runs the tests                                    |
| `npm run test:e2e` | Plays the game in a real browser                  |
| `npm run format`   | Formats the code                                  |
| `npm run check`    | Runs formatting, lint, types, tests and the build |
| `npm run season`   | Simulates a full season and prints the results    |

`npm run season` takes options after `--`:

- `--seed 7` picks the season; the same seed always gives the same results
- `--race 10` shows one race in detail
- `--stats 20` runs 20 seasons and prints averages, for checking the balance
- `--manage balanced` plays whole games as a player who runs the team, winters
  included, and prints how each season went. `careful` keeps plenty of cash and
  buys little, `spender` buys all it can, and `all` compares the three
- `--games 10` and `--seasons 3` set how many games `--manage` plays and how
  long each one lasts. The first game uses the seed, and each next one adds 1

## Browser test

`npm run test:e2e` names a team, signs everyone, plays the first race to the end
and checks that the result is saved. It also opens saves from older versions. It
takes less than a minute, as the test
moves the browser's clock itself.

It plays the last build, on port 3210, so build first. The browser only has to
be installed once:

```sh
npx playwright install chromium
npm run build
npm run test:e2e
```

If it fails, `npx playwright show-report` shows what happened at every step.
GitHub runs it on every pull request, and keeps that report when it fails.

## Change what is saved

Players have games under way, so a change must not break their saves:

- **Something extra:** mark the field as optional in `SaveGame`, and handle saves
  without it. Nothing else is needed.
- **Shape of the save:** raise `SAVE_SCHEMA` in `src/game/save-upgrades.ts` and add
  a step there. Put a save from the live version in `src/game/fixtures` first.
- **Anything that makes the same race end differently:** a test fails. Raise
  `RACE_RULES` in `src/sim/rules.ts` and update that test. Races from before can
  then not be replayed, but their results stay.

## Simulation lab

The lab runs races, seasons or full games in bulk, in the browser, to see what a change
to the game's numbers does. Open http://localhost:3000/lab while `npm run dev`
runs, or the lab address below. Pick how much to run, change any setting and
press Run. It can play today's game with the same seeds next to it, so that what
differs comes mostly from the settings and less from luck.

A full game has everything between the races too: signing people, sponsors, car
parts, facilities and winters, played by `src/game/autoplay.ts` under the game's
own rules. Prices can be changed there, and the results show how often a team
runs out of money. "Try several values of" runs the same games again for each
value of one setting, such as the running cost per race, and puts them in a chart.

Nothing in the lab changes the game. To keep a setting, change it in the code:

- pace, tires, trouble and rival development are in `GAME_TUNING` in
  `src/sim/tuning.ts`
- prices are in `src/data`, and `src/game/prices.ts` is where the lab adjusts them.
  A new kind of cost or income needs a line there
- teams, drivers and circuits are in `src/data`

The page only exists where `NEXT_PUBLIC_ENABLE_LAB` is `1`, which Vercel sets for
everything but production, and on your own machine with `npm run dev`. The live
site answers with "not found".

## Notes on how the game works

`docs/game-notes` explains every rule in the game. The notes take their numbers,
tables and code links from the code, and are made to be read in Obsidian. To
write them to a folder there, from an up-to-date `staging`:

```bash
npm run notes -- "/path/to/vault/Projects/Team Principal"
```

Notes that you edited in that folder are left alone and listed. Move such edits
to `docs/game-notes`, then run it again with `--force`.

A test fails when the notes no longer fit the code:

- **A quoted rule or a linked name is gone:** correct the note.
- **A number has changed:** the note shows the new one by itself. Read whether
  its words still fit, then run `npm run notes:accept` and commit the result.
- **A new rule or setting is in no note:** explain it in the note it belongs to,
  or in a new one, with a link to the code or a number taken from it. The test
  sees functions and constants in capitals. Only a helper that is no rule of the
  game goes into `scripts/notes/not-in-notes.json` instead.

Some things the test cannot see: words that quote no code, a rule added inside a
function that exists already, and plain numbers within one. **A new or changed
rule belongs in the notes in the same pull request, also when no test asks for
it.** The top of `scripts/notes/build.ts` lists what a note can hold.

## Put it online

The site runs on [Vercel](https://vercel.com), which builds it straight from
GitHub. `vercel.json` has the build settings, and `engines` in `package.json`
picks the Node version. Saves stay in each player's browser for now, so there are
no keys or other settings to add.

To connect it, once:

1. Sign in to Vercel with GitHub, choose **Add New > Project** and import this
   repository. Give Vercel access to it if it is not in the list.
2. Leave the settings as they are and choose **Deploy**.

After that, Vercel builds each branch to its own address:

| Environment | Branch       | Address                                     | Who can open it   |
| ----------- | ------------ | ------------------------------------------- | ----------------- |
| Production  | `main`       | https://team-principal.vercel.app           | Anyone            |
| Staging     | `staging`    | https://team-principal-staging.vercel.app   | Vercel login only |
| Preview     | Pull request | A new one per branch, linked on the request | Vercel login only |
| Lab         | `staging`    | https://team-principal-lab.vercel.app       | Vercel login only |

Saves belong to the browser and the address, so each environment has its own.

### Release a change

1. Branch from `staging` and open the pull request against `staging`.
2. Merge it. Staging updates by itself; play the change there.
3. When it is good, open a pull request from `staging` to `main` and merge it with
   a merge commit, not a squash, so the two branches keep the same history. That
   updates the live site.

For an urgent fix, branch from `main` and merge straight to `main`, then merge
`main` back into `staging`.

GitHub closes linked issues when the work reaches `main`, not `staging`.

If a release goes wrong, open the last good deployment in Vercel and choose
**Instant Rollback**.

## Folders

| Folder            | What goes there                                         |
| ----------------- | ------------------------------------------------------- |
| `src/app`         | Pages                                                   |
| `src/components`  | Shared interface pieces                                 |
| `src/sim`         | The simulation: plain TypeScript, no React, seeded only |
| `src/lab`         | The simulation lab: settings, bulk runs and statistics  |
| `src/game`        | Game rules: offers, budget and the opening checklist    |
| `src/data`        | Teams, drivers, calendar and all prices                 |
| `src/db`          | Supabase login and saves                                |
| `docs/game-notes` | The notes on how the game works                         |
| `e2e`             | The browser tests                                       |
