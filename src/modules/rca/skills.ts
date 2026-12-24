// The analyst's skills: markdown files bundled with the app and put in its prompt.
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

const SKILLS = ["cx-rca-playbook", "wint-sql-queries", "wint-tools-context"];
let loaded: Promise<string> | null = null;

export function loadSkills(): Promise<string> {
  loaded ??= Promise.all(SKILLS.map((name) => readFile(path.join(process.cwd(), "src/modules/rca/skills", `${name}.md`), "utf8")))
    .then((all) => all.join("\n\n"))
    .catch((e) => { loaded = null; throw e; });
  return loaded;
}
