// Forgiving search for the template list. Every word you type has to match something in the template, but "match"
// is loose: a prefix, a missing or swapped letter ("esgn", "e-sing" for "esign"), or a typo. Pure, so it is tested.

const words = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** Edit distance with swapped neighbours counted as one edit, stopping early once it exceeds `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** Letters of `t` appear in `w` in order, starting at the same first letter: "esgn" in "esign". */
function isSubsequence(t: string, w: string): boolean {
  if (t[0] !== w[0] || w.length > t.length + 4) return false;
  let i = 0;
  for (const c of w) if (c === t[i]) i++;
  return i === t.length;
}

function tokenMatches(t: string, docWords: string[]): boolean {
  const tol = t.length >= 7 ? 2 : t.length >= 4 ? 1 : 0;
  return docWords.some((w) => {
    if (w.includes(t)) return true;
    if (t.length < 3) return false;
    if (t.length >= 3 && isSubsequence(t, w)) return true;
    if (tol && (editDistance(t, w, tol) <= tol || editDistance(t, w.slice(0, t.length), tol) <= tol)) return true;
    return false;
  });
}

/** `fuzzy` text is searched loosely; `exact` (the SQL body) only for plain substrings, so typos don't drag in everything. */
export function matchesQuery(query: string, fuzzy: string, exact = ""): boolean {
  const tokens = words(query);
  if (!tokens.length) return true;
  const docWords = [...new Set(words(fuzzy))];
  const body = exact.toLowerCase();
  return tokens.every((t) => tokenMatches(t, docWords) || body.includes(t));
}
