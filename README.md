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

| Command          | What it does                                      |
| ---------------- | ------------------------------------------------- |
| `npm run dev`    | Runs the game locally                             |
| `npm test`       | Runs the tests                                    |
| `npm run format` | Formats the code                                  |
| `npm run check`  | Runs formatting, lint, types, tests and the build |
| `npm run season` | Simulates a full season and prints the results    |

`npm run season` takes options after `--`:

- `--seed 7` picks the season; the same seed always gives the same results
- `--race 10` shows one race in detail
- `--stats 20` runs 20 seasons and prints averages, for checking the balance

## Simulation lab

The lab runs races or whole seasons in bulk, in the browser, to see what a change
to the game's numbers does. Open http://localhost:3000/lab while `npm run dev`
runs, or the lab address below. Pick how much to run, change any setting and
press Run. It can play today's game with the same seeds next to it, so that what
differs comes mostly from the settings and less from luck.

Nothing in the lab changes the game. To keep a setting, change it in the code:

- pace, tires, trouble and rival development are in `GAME_TUNING` in
  `src/sim/tuning.ts`
- teams, drivers and circuits are in `src/data`

The page only exists where `NEXT_PUBLIC_ENABLE_LAB` is `1`, which Vercel sets for
everything but production, and on your own machine with `npm run dev`. The live
site answers with "not found".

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

| Folder           | What goes there                                         |
| ---------------- | ------------------------------------------------------- |
| `src/app`        | Pages                                                   |
| `src/components` | Shared interface pieces                                 |
| `src/sim`        | The simulation: plain TypeScript, no React, seeded only |
| `src/lab`        | The simulation lab: settings, bulk runs and statistics  |
| `src/game`       | Game rules: offers, budget and the opening checklist    |
| `src/data`       | Teams, drivers, calendar and all prices                 |
| `src/db`         | Supabase login and saves                                |
