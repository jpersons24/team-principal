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

## Folders

| Folder           | What goes there                                         |
| ---------------- | ------------------------------------------------------- |
| `src/app`        | Pages                                                   |
| `src/components` | Shared interface pieces                                 |
| `src/sim`        | The simulation: plain TypeScript, no React, seeded only |
| `src/data`       | Teams, drivers, tracks and calendar                     |
| `src/db`         | Supabase login and saves                                |
