import { appendFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildNotes } from "./build.ts";
import { writeNotes } from "./write.ts";

const { notes, problems } = buildNotes("staging");

describe("the notes on how the game works", () => {
  it("fit the code", () => {
    expect(
      problems,
      "Notes in docs/game-notes are out of date. Read them, and correct them.",
    ).toEqual([]);
  });

  // The numbers follow the code by themselves, but the words around them do not.
  it.each(notes)("has the numbers it was written for: $name", (note) => {
    expect(
      note.values.join("\n"),
      `Numbers in docs/game-notes/${note.file} have changed. Check that its words still fit, then run: npm run notes:accept`,
    ).toMatchSnapshot();
  });
});

describe("writing the notes to a folder", () => {
  let folder: string;
  beforeEach(() => (folder = mkdtempSync(join(tmpdir(), "notes-"))));
  afterEach(() => rmSync(folder, { recursive: true }));

  const some = notes.slice(0, 2);
  const [first, second] = some;
  const read = (file: string) => readFileSync(join(folder, file), "utf8");
  const write = (ref: string, force = false) =>
    writeNotes(some, folder, { ref, date: "2027-01-02", force });

  it("replaces its own notes, and leaves edited ones alone", () => {
    expect(write("aaaaaaa")).toEqual([]);
    appendFileSync(join(folder, first.file), "\nMy own remark.\n");
    expect(write("bbbbbbb")).toEqual([first.file]);
    expect(read(first.file)).toContain("My own remark.");
    expect(read(first.file)).toContain("source: aaaaaaa");
    expect(read(second.file)).toContain("source: bbbbbbb");
  });

  it("replaces edited notes when told to", () => {
    write("aaaaaaa");
    appendFileSync(join(folder, first.file), "\nMy own remark.\n");
    expect(write("bbbbbbb", true)).toEqual([]);
    expect(read(first.file)).not.toContain("My own remark.");
  });
});
