// Case search: every space-separated word must match somewhere in the case, case-insensitively. A word is read as a regex
// (so "esign|kyc" or "98.*10" work) and falls back to plain text when it is not valid regex. Pure, so it is tested.
export function makeMatcher(query: string): (haystack: string) => boolean {
  const words = query.trim().split(/\s+/).filter(Boolean).slice(0, 8);
  const res = words.map((w) => {
    w = w.slice(0, 60);
    try { return new RegExp(w, "i"); } catch { return new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); }
  });
  return (h) => res.every((r) => r.test(h));
}
