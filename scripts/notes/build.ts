import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { scope, TABLES } from "./tables.ts";

// Turns docs/game-notes into notes for Obsidian. The notes can hold:
//   {{path#symbol}} or {{path#symbol|label}}  a link to that line of the code
//   {{= expression}}                          a number worked out from the code
//   {{table:name}}                            a table from tables.ts
//   !check path :: text                       a line that is left out, and is a
//                                             problem once the code lacks the text

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const NOTES = "docs/game-notes";
const SOURCE = join(ROOT, NOTES);
const REPOSITORY = "https://github.com/jpersons24/team-principal/blob";
const HOME = "How Team Principal Works";
/** The note that links to these, which is not one of them. */
const OUTSIDE = "Team Principal";

export interface Note {
  file: string;
  name: string;
  text: string;
  /** What the code filled in, to notice when a number changes. */
  values: string[];
}

const squash = (text: string) => text.replace(/\s+/g, " ").trim();
const nameOf = (file: string) => basename(file, ".md");

function evaluate(expression: string): string {
  // The notes are part of this repository, so they are as trusted as its code.
  const run = new Function(...Object.keys(scope), `return (${expression})`);
  const value: unknown = run(...Object.values(scope));
  const text = String(
    typeof value === "number" ? Number(value.toFixed(4)) : value,
  );
  if (/NaN|undefined|Infinity/.test(text)) throw new Error(`gives ${text}`);
  return text;
}

/** The line that something is defined on, or else first named. */
function lineOf(code: string, symbol: string): number | null {
  const lines = code.split("\n");
  const name = symbol.replace(/[$.*+?^()[\]{}|\\]/g, "\\$&");
  const patterns = [
    `^(export )?(async )?(const|let|function|interface|type|class) ${name}\\b`,
    `^\\s+${name}[?]?[:(]`,
    `\\b${name}\\b`,
  ];
  for (const pattern of patterns) {
    const index = lines.findIndex((line) => new RegExp(pattern).test(line));
    if (index >= 0) return index + 1;
  }
  return null;
}

/** All notes, and what is wrong with them. Links go to the code at `ref`. */
export function buildNotes(ref: string): { notes: Note[]; problems: string[] } {
  const problems: string[] = [];
  const files = readdirSync(SOURCE, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file.endsWith(".md"))
    .sort();
  const names = new Set(files.map(nameOf));
  const code = new Map<string, string>();

  const notes = files.map((file): Note => {
    const values: string[] = [];
    /** Notes down what goes wrong, and carries on with the rest. */
    const attempt = (what: string, work: () => string): string => {
      try {
        return work();
      } catch (error) {
        problems.push(`${file}: ${what}: ${(error as Error).message}`);
        return "?";
      }
    };
    const read = (path: string) => {
      if (!code.has(path)) {
        code.set(path, readFileSync(join(ROOT, path), "utf8"));
      }
      return code.get(path)!;
    };

    const text = readFileSync(join(SOURCE, file), "utf8")
      .replace(
        /^!check (\S+) :: (.*)(\n|$)/gm,
        (_, path: string, want: string) =>
          attempt(`check of ${path}`, () => {
            if (squash(read(path)).includes(squash(want))) return "";
            throw new Error(`the code no longer has “${want}”`);
          }),
      )
      .replace(/\{\{table:(\w+)\}\}/g, (_, name: string) =>
        attempt(`table ${name}`, () => {
          if (!TABLES[name]) throw new Error("there is no such table");
          const table = TABLES[name]();
          values.push(table);
          return table;
        }),
      )
      .replace(/\{\{=\s*(.*?)\}\}/g, (_, expression: string) =>
        attempt(expression, () => {
          const value = evaluate(expression);
          values.push(`${expression} = ${value}`);
          return value;
        }),
      )
      .replace(
        /\{\{([\w./-]+)(?:#([^|}]+))?(?:\|([^}]+))?\}\}/g,
        (_, path: string, symbol?: string, label?: string) =>
          attempt(path, () => {
            const line = symbol ? lineOf(read(path), symbol) : null;
            if (!symbol) read(path);
            else if (!line) throw new Error(`there is no ${symbol} in it`);
            const shown = label ?? `\`${symbol ?? basename(path)}\``;
            return `[${shown}](${REPOSITORY}/${ref}/${path}${line ? `#L${line}` : ""})`;
          }),
      );

    const leftOver = /\{\{.{0,40}/.exec(text);
    if (leftOver) problems.push(`${file}: cannot read ${leftOver[0]}`);
    for (const [, target] of text.matchAll(/\[\[([^\]|#\\]+)/g)) {
      if (!names.has(target) && target !== OUTSIDE) {
        problems.push(`${file}: there is no note ${target}`);
      }
    }
    return { file, name: nameOf(file), text: `${text.trim()}\n`, values };
  });

  for (const { name, file } of notes) {
    const isLinked = notes.some(
      (note) => note.name !== name && note.text.includes(`[[${name}`),
    );
    if (name !== HOME && !isLinked) {
      problems.push(`${file}: no other note links to it`);
    }
  }
  return {
    notes: notes.map((note) => ({
      ...note,
      text: `Part of [[${note.name === HOME ? OUTSIDE : HOME}]].\n\n${note.text}`,
    })),
    problems,
  };
}
