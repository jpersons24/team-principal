import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NOTES, ROOT } from "./build.ts";

// Finds the rules and settings that no note mentions. What counts as one:
//   every function that src/sim and src/game share with the rest
//   every constant in capitals in src/sim, src/game and src/data
//   every setting inside such a constant in src/data, such as RESCUE.interest
// A note mentions it by linking to it, by using it in a {{= expression}} or by
// quoting it in a !check. Using it for a table in tables.ts counts too.

const FOLDERS = ["src/sim", "src/game", "src/data"];
const TABLES = "scripts/notes/tables.ts";

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const filesIn = (folder: string, ending: string) =>
  readdirSync(join(ROOT, folder), { recursive: true, encoding: "utf8" })
    .map((file) => `${folder}/${file.replaceAll("\\", "/")}`)
    .filter((file) => file.endsWith(ending))
    .sort();

const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Every rule and setting in a file, as its name or NAME.setting. */
async function rulesIn(path: string): Promise<string[]> {
  const names = [
    ...read(path).matchAll(
      /^(export )?(?:async )?(?:const|let|function|class) (\w+)/gm,
    ),
  ]
    .filter(
      ([, shared, name]) =>
        /^[A-Z][A-Z0-9_]+$/.test(name) ||
        (shared && !path.startsWith("src/data")),
    )
    .map(([, , name]) => name);
  if (!path.startsWith("src/data")) return names;
  const values: Record<string, unknown> = await import(
    /* @vite-ignore */ join(ROOT, path)
  );
  return names.flatMap((name) => {
    const value = values[name];
    const settings = isPlain(value) ? Object.keys(value) : [];
    return [name, ...settings.map((key) => `${name}.${key}`)];
  });
}

/** All rules and settings that no note mentions, as path#name. */
export async function unmentioned(): Promise<string[]> {
  const notes = filesIn(NOTES, ".md").map(read).join("\n");
  const tables = read(TABLES);
  const body = tables.slice(tables.lastIndexOf("\nimport "));
  const found: string[] = [];
  for (const folder of FOLDERS) {
    for (const path of filesIn(folder, ".ts")) {
      if (path.endsWith(".test.ts") || path.includes("/fixtures/")) continue;
      const file = path.replaceAll(".", "\\.");
      const alias = new RegExp(
        `import \\* as (\\w+) from "\\.\\./\\.\\./${file}"`,
      ).exec(tables)?.[1];
      const named =
        new RegExp(`import \\{([^}]*)\\} from "\\.\\./\\.\\./${file}"`).exec(
          tables,
        )?.[1] ?? "";
      const quoted = [
        ...notes.matchAll(new RegExp(`^!check ${file} :: (.*)$`, "gm")),
      ]
        .map(([, text]) => text)
        .join("\n");
      const has = (text: string, pattern: string) =>
        new RegExp(`${pattern}(?![\\w$])`).test(text);
      for (const rule of await rulesIn(path)) {
        const [name] = rule.split(".");
        // Once a constant is not in the notes, neither are its settings.
        if (rule !== name && found.includes(`${path}#${name}`)) continue;
        const dotted = rule.replace(".", "\\.");
        const isMentioned =
          has(notes, `\\{\\{${file}#${dotted}`) ||
          rule.split(".").every((part) => has(quoted, `\\b${part}`)) ||
          (alias && has(notes, `\\b${alias}\\.${dotted}`)) ||
          // An expression that goes through all of a constant, or a table of
          // it, shows new settings as well.
          (alias && has(notes, `\\b${alias}\\.${name}(?!\\.)`)) ||
          (alias && has(body, `\\b${alias}\\.${name}`)) ||
          (has(named, `\\b${name}`) && has(body, `\\b${name}`));
        if (!isMentioned) found.push(`${path}#${rule}`);
      }
    }
  }
  return found;
}
