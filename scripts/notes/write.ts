import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Note } from "./build.ts";

const markOf = (text: string) =>
  createHash("sha256").update(text).digest("hex").slice(0, 12);

/** Whether a note is still as it was written here, going by its own mark. */
function isUntouched(path: string): boolean {
  const old = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
  const parts = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(old);
  const mark = parts && /^built: "?(\w+)"?$/m.exec(parts[1])?.[1];
  return !!parts && mark === markOf(parts[2]);
}

/**
 * Puts the notes in a folder. A note that someone has edited there is left
 * alone, unless `force` is set. Returns the files that were left alone.
 */
export function writeNotes(
  notes: Note[],
  folder: string,
  { ref, date, force = false }: { ref: string; date: string; force?: boolean },
): string[] {
  const edited: string[] = [];
  for (const { file, text } of notes) {
    const path = join(folder, file);
    if (!force && existsSync(path) && !isUntouched(path)) {
      edited.push(file);
      continue;
    }
    const head = [
      "---",
      "tags:",
      "  - team-principal",
      "  - game-rules",
      `source: ${ref.slice(0, 7)}`,
      `updated: ${date}`,
      `built: "${markOf(text)}"`,
      "---",
    ];
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${head.join("\n")}\n${text}`);
  }
  return edited;
}
