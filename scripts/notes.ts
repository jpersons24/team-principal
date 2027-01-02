import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { buildNotes } from "./notes/build.ts";
import { writeNotes } from "./notes/write.ts";

// Writes the notes on how the game works to a folder, such as one in Obsidian.
//   npm run notes -- "<folder>" [--force]

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const git = (...args: string[]) =>
  execFileSync("git", args, {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
  }).trim();

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { force: { type: "boolean", default: false } },
});
if (positionals.length !== 1)
  fail('Use: npm run notes -- "<folder>" [--force]');
// The links go to the code as committed, so the notes have to be about that.
if (git("status", "--porcelain", "--", "src", "docs", "scripts", "README.md")) {
  fail("Commit your changes first: the notes link to lines of a commit.");
}

const ref = git("rev-parse", "HEAD");
const { notes, problems } = buildNotes(ref);
if (problems.length) fail(`Nothing was written.\n${problems.join("\n")}`);
const date = new Date().toLocaleDateString("sv");
const edited = writeNotes(notes, positionals[0], {
  ref,
  date,
  force: values.force,
});
console.log(`Wrote ${notes.length - edited.length} of ${notes.length} notes.`);
if (edited.length) {
  fail(
    `Left alone, as they were edited in the folder:\n${edited.join("\n")}\n` +
      "Carry the edits over to docs/game-notes, then run this with --force.",
  );
}
