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
- `--manage balanced` plays whole games as a player who runs the team, winters
  included, and prints how each season went. `careful` keeps plenty of cash and
  buys little, `spender` buys all it can, and `all` compares the three
- `--games 10` and `--seasons 3` set how many games `--manage` plays and how
  long each one lasts. The first game uses the seed, and each next one adds 1

## Put it online

The site runs on [Vercel](https://vercel.com), which builds it straight from
GitHub. `vercel.json` has the build settings, and `engines` in `package.json`
picks the Node version. Saves stay in each player's browser for now, so there are
no keys or other settings to add.

To connect it, once:

1. Sign in to Vercel with GitHub, choose **Add New > Project** and import this
   repository. Give Vercel access to it if it is not in the list.
2. Leave the settings as they are and choose **Deploy**.

After that, every merge to `main` updates the live site, and every pull request
gets a preview address of its own. Each address has separate saves, as they
belong to the browser and the address.

If a release goes wrong, open the last good deployment in Vercel and choose
**Instant Rollback**.

## Folders

| Folder           | What goes there                                         |
| ---------------- | ------------------------------------------------------- |
| `src/app`        | Pages                                                   |
| `src/components` | Shared interface pieces                                 |
| `src/sim`        | The simulation: plain TypeScript, no React, seeded only |
| `src/game`       | Game rules: offers, budget and the opening checklist    |
| `src/data`       | Teams, drivers, calendar and all prices                 |
| `src/db`         | Supabase login and saves                                |
