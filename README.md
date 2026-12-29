# Team Principal

A Formula One team management game. The full design and build plan are in
[docs/design-doc.md](docs/design-doc.md).

## Run it

You need Node 22.12 or newer.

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

## Folders

| Folder           | What goes there                                         |
| ---------------- | ------------------------------------------------------- |
| `src/app`        | Pages                                                   |
| `src/components` | Shared interface pieces                                 |
| `src/sim`        | The simulation: plain TypeScript, no React, seeded only |
| `src/game`       | Game rules: offers, budget and the opening checklist    |
| `src/data`       | Teams, drivers, calendar and all prices                 |
| `src/db`         | Supabase login and saves                                |
