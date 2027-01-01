// Finds names on the roster sheet that are not in the portal yet, using the New Team table for their role and TL,
// and then any other unmatched names from the week's cells as associates. Pure, so it is unit tested without the sheet.
import type { Pod, SheetDay } from "./grid";
import { isIgnored, matchPerson, norm, type PersonRef } from "./parse";

export type NewPerson = {
  /** Temporary negative id used while planning; the real id is assigned when the sync writes them. */
  id: number;
  name: string;
  team: "ir" | "tl";
  tlName: string | null;
  /** Real TL id, or the temporary id of a new TL added in the same sync. */
  tlId: number | null;
  /** Other sheet spellings for the same person, so later syncs match them. */
  aliases: string[];
};

/** Sheet spellings that are the same person under a cleaner name. */
const NAME_FIXES: Record<string, string> = { druv: "Dhruv" };
const EXTRA_ALIASES: Record<string, string[]> = { dhruv: ["Druv"] };

function stripSheetName(raw: string): string {
  let s = raw.replace(/\s+/g, " ").trim();
  s = s.replace(/\s*\([^)]*\)/g, "").trim();
  s = s.replace(/\s+-\s+.*$/, "").trim();
  s = s.replace(/\s+(?:avl|working|swap|extra half|not available)\b.*$/i, "").trim();
  for (let i = 0; i < 3; i++) {
    const next = s.replace(/\s+(?:L[1-5]|EL|E|C|SIP|ORM|BOT|MLD|Repayment|12\s*-\s*9)$/i, "").trim();
    if (next === s) break;
    s = next;
  }
  return s;
}

/** A cell like "Sheryl (Swap Dhawal)" or "Dhawal C" to the person's name: "Sheryl", "Dhawal". */
export function cleanSheetName(raw: string): string {
  const s = stripSheetName(raw);
  return NAME_FIXES[norm(s)] ?? s;
}

const validName = (s: string) => s.length >= 2 && s.length <= 80 && /[A-Za-z]/.test(s);

/** Returns the new associates and TLs the sheet has, with temporary ids so planning can treat them as people. */
export function findNewPeople(pods: Pod[], days: SheetDay[], active: PersonRef[], known: PersonRef[] = active): NewPerson[] {
  const knownSpellings = new Set(known.flatMap((p) => [p.name, ...p.aliases].map(norm)));
  const alreadyKnown = (name: string) => Boolean(matchPerson(name, active) || matchPerson(name, known) || knownSpellings.has(norm(name)));
  const candidates = new Map<string, { name: string; team: "ir" | "tl"; tlName: string | null }>();

  const add = (raw: string, team: "ir" | "tl", tlName: string | null) => {
    const name = cleanSheetName(raw);
    if (!validName(name) || isIgnored(raw) || isIgnored(name) || alreadyKnown(name) || matchPerson(raw, active) || matchPerson(raw, known)) return;
    const key = norm(name);
    const prev = candidates.get(key);
    if (prev) {
      if (prev.team !== "tl" && team === "tl") candidates.set(key, { name, team: "tl", tlName: null });
      else if (team === "ir" && prev.tlName === null && tlName) candidates.set(key, { ...prev, tlName });
      return;
    }
    candidates.set(key, { name, team, tlName });
  };

  // The New Team table has clean names and says who the TLs are and who sits under each of them.
  for (const pod of pods) {
    const tl = cleanSheetName(pod.tl);
    add(pod.tl, "tl", null);
    for (const member of pod.members) add(member, "ir", tl || null);
  }
  // Any other name on the week's cells that is not a pod member yet becomes an associate with no TL.
  for (const day of days) for (const row of day.rows) {
    if (isIgnored(row.n) || matchPerson(row.n, active) || matchPerson(row.n, known)) continue;
    const name = cleanSheetName(row.n);
    if (!validName(name) || candidates.has(norm(name))) continue;
    add(row.n, "ir", null);
  }

  const sorted = [...candidates.values()].sort((a, b) => norm(a.name).localeCompare(norm(b.name)));
  const ids = new Map(sorted.map((c, i) => [norm(c.name), -(i + 1)]));
  return sorted.map((c, i) => {
    const id = -(i + 1);
    let tlId: number | null = null;
    if (c.team === "ir" && c.tlName) {
      const existingTl = matchPerson(c.tlName, active)?.person;
      if (existingTl?.team === "tl") tlId = existingTl.id;
      else tlId = ids.get(norm(c.tlName)) ?? null;
    }
    const aliases = EXTRA_ALIASES[norm(c.name)] ?? [];
    return { ...c, id, tlId, aliases };
  });
}

export const newPersonLabel = (p: NewPerson) => `${p.name} (${p.team === "tl" ? "Team lead" : p.tlName ? `Associate, ${p.tlName}` : "Associate"})`;
