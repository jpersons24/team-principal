# Team Principal

## Keep the notes on the game's rules complete

`docs/game-notes` explains every rule of the game. A change that adds, changes or
removes a rule or a number in `src/sim`, `src/game` or `src/data` updates the
notes in the same pull request:

- **New rule:** explain it in the note it belongs to, or in a new note that
  others link to. Plain English first, then the formula and a link to the code.
- **Do this also when no test fails.** The test in `scripts/notes` sees new
  functions, constants and settings, but not a new rule inside a function that
  exists already, or a plain number within one. Add a `!check` line for those.
- **`scripts/notes/not-in-notes.json`** is for helpers only, never for a way
  around explaining a rule.
- **Changed numbers:** read the words around them before `npm run notes:accept`.

"Notes on how the game works" in the README has the details.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
