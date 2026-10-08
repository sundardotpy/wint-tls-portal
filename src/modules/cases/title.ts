// The free-models router sometimes answers with its thinking instead of a title. A title is only accepted when it is
// short, inside <title></title> (or a lone short line), and does not read like a sentence addressed to someone.
const META = /\b(the user|user wants|i need|i should|let me|let's|we need|here is|here's|as an ai)\b/i;

const GENERIC = new Set(["user", "users", "customer", "case", "issue", "query", "please", "check", "safe", "safety", "unsafe"]);
const stems = (t: string) => new Set((t.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !GENERIC.has(w)).map((w) => w.slice(0, 4)));

/** @param source the case text the title is for: some free models answer with something unrelated, so a title must share a word with it */
export function cleanTitle(raw: string | null | undefined, source?: string): string | null {
  const s = (raw ?? "").trim();
  const tagged = [...s.matchAll(/<title>\s*((?:(?!<\/?title>)[\s\S]){1,200}?)\s*<\/title>/gi)].pop()?.[1]; // the last tag: thinking may mention the tag earlier
  const cand = (tagged ?? (s.includes("\n") ? "" : s))
    .replace(/\[[A-Z]+_\d+\]/g, "")
    .replace(/^["'*#\s]+|["'*.\s]+$/g, "")
    .replace(/\s+/g, " ");
  if (cand.length < 3 || cand.length > 80 || cand.split(" ").length > 12) return null;
  if (META.test(cand) || /[.!?]\s+\S/.test(cand)) return null; // more than one sentence: thinking, not a title
  if (source !== undefined) { const have = stems(source); if (![...stems(cand)].some((w) => have.has(w))) return null; }
  return cand;
}

/** First line of the first message, shortened: the title used when the AI gives nothing usable. */
export const fallbackTitle = (firstMessage: string) =>
  firstMessage.replace(/[*_`~]/g, "").split("\n").map((l) => l.trim()).find((l) => l.length > 2)?.slice(0, 70) || "Untitled case";
