// Knowledge base citations. Each passage the analyst reads gets a tag, [KB1]; it ends a statement with the tag it rests on, and
// the tag becomes the article's name and the passage itself on the page. The KB has no links, so the passage is the proof. Used by both sides.

export type Citation = { id: string; title: string; text: string };

const TAG = /\s*\[\s*KB\s*\d+(?:\s*[,;]\s*(?:KB\s*)?\d+)*\s*\]/gi;
const idsIn = (tag: string) => [...tag.matchAll(/\d+/g)].map((m) => `KB${m[0]}`);

/** Tags the passages of one KB search ("--- Article › Section", then its text). A passage seen before keeps its tag. */
export function tagPassages(raw: string, seen: Citation[]): string {
  return raw.split(/^--- /m).map((part, i) => {
    if (i === 0) return part;
    const [title, ...rest] = part.split("\n");
    const text = rest.join("\n").trim();
    if (!text) return `--- ${part}`;
    let c = seen.find((s) => s.title === title.trim() && s.text === text);
    if (!c) seen.push(c = { id: `KB${seen.length + 1}`, title: title.trim(), text });
    return `--- [${c.id}] ${part}`;
  }).join("");
}

/** The passages these texts cite. A tag nobody was given is not among them, so it is never shown. */
export function citedIn(texts: string[], seen: Citation[]): Citation[] {
  const ids = new Set(texts.flatMap((t) => (t.match(TAG) ?? []).flatMap(idsIn)));
  return seen.filter((c) => ids.has(c.id));
}

/** Text and citations in order, for the page. */
export function splitCited(text: string, citations: Citation[] = []): (string | Citation)[] {
  const out: (string | Citation)[] = [];
  let from = 0;
  for (const m of text.matchAll(TAG)) {
    out.push(text.slice(from, m.index), ...idsIn(m[0]).flatMap((id) => citations.find((c) => c.id === id) ?? []));
    from = m.index + m[0].length;
  }
  return [...out, text.slice(from)].filter((p) => p !== "");
}

/** The same as plain text, for Slack, the saved record and the chat history: "(KB: Article)". */
export function plainCited(text: string, citations?: Citation[]): string {
  return splitCited(text, citations).map((p) => (typeof p === "string" ? p : ` (KB: ${p.title})`)).join("");
}
