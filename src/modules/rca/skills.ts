// Loads bundled markdown skill files for the RCA agent harness.
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const SKILL_NAMES = ["interview-me", "wint-sql-queries", "cx-rca-playbook", "wint-tools-context"] as const;
export type SkillName = (typeof SKILL_NAMES)[number];

const cache = new Map<string, string>();

export async function loadSkill(name: string): Promise<{ ok: true; name: SkillName; content: string } | { ok: false; error: string }> {
  const clean = name.trim().toLowerCase() as SkillName;
  if (!SKILL_NAMES.includes(clean)) {
    return { ok: false, error: `Unknown skill "${name}". Available skills: ${SKILL_NAMES.join(", ")}.` };
  }
  const hit = cache.get(clean);
  if (hit) return { ok: true, name: clean, content: hit };

  const filePath = path.join(process.cwd(), "src", "modules", "rca", "skills", `${clean}.md`);
  const content = await readFile(filePath, "utf8");
  cache.set(clean, content);
  return { ok: true, name: clean, content };
}
