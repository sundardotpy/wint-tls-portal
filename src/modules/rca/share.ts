// What a public share link shows. Anyone holding the link reads it, so it is built by picking fields, never by removing
// them: no links, contacts, source reads, pasted query results, SQL or knowledge base passages.
import { maskText } from "./mask";
import type { RcaMessage } from "./queries";
import type { Summary } from "./summary";

export type SharedSummary = {
  verdict: string;
  confidence: Summary["confidence"];
  whatHappened: { at: string; what: string }[];
  whatWentWrong: string[];
  nextSteps: { owner: string; step: string }[];
  stillUnclear: string;
};
export type SharedBlock = { role: "tl" | "agent"; body: string } | { role: "summary"; summary: SharedSummary };
export type Snapshot = { title: string; blocks: SharedBlock[] };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * `names` and `values` are what this chat knows about the customer.
 * ponytail: only known names are caught; one the sources never labelled stays, so the TL is told to read before sending.
 */
function cleaner(names: string[], values: string[]) {
  const hide = (terms: string[]) => {
    const list = [...new Set(terms.filter((t) => t.length >= 3))].sort((a, b) => b.length - a.length);
    return list.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.map(escape).join("|")})(?![\\p{L}\\p{N}])`, "giu") : null;
  };
  const who = hide(names.flatMap((n) => [n.trim(), ...n.trim().split(/\s+/)]));
  const what = hide(values);
  return (text: string) => {
    let out = text
      .replace(/\[KB\d+(?:\s*,\s*KB\d+)*\]/g, "")
      .replace(/\[([^\]]*)\]\(https?:\/\/[^)]*\)/g, "$1")
      .replace(/https?:\/\/[^\s)<>"]+/g, "[link removed]")
      .replace(/\{\{[^}]*\}\}/g, "[hidden]");
    if (what) out = out.replace(what, "[hidden]");
    if (who) out = out.replace(who, "the customer");
    return maskText(out).text.replace(/ +([.,])/g, "$1").trim();
  };
}

export function buildSnapshot(messages: RcaMessage[], handles: Record<string, string>): Snapshot {
  const names = messages.flatMap((m) => {
    const meta = m.metadata as { customer?: string; found?: { name?: string } };
    return [meta.customer, meta.found?.name].filter((n): n is string => !!n);
  });
  const clean = cleaner(names, Object.values(handles));
  const blocks = messages.flatMap((m): SharedBlock[] => {
    const { kind, summary: s } = m.metadata as { kind?: string; summary?: Summary };
    if (m.role === "tl") return kind === "sql_result" ? [] : [{ role: "tl", body: clean(m.body) }];
    if (m.role !== "agent") return [];
    if (!s) return [{ role: "agent", body: clean(m.body) }];
    return [{ role: "summary", summary: {
      verdict: clean(s.verdict),
      confidence: s.confidence,
      whatHappened: s.whatHappened.map((h) => ({ at: clean(h.at), what: clean(h.what) })),
      whatWentWrong: s.whatWentWrong.map(clean),
      nextSteps: s.nextSteps.map((n) => ({ owner: clean(n.owner), step: clean(n.step) })),
      stillUnclear: clean(s.stillUnclear),
    } }];
  });
  const last = blocks.findLast((b) => b.role === "summary");
  return { title: last?.role === "summary" ? last.summary.verdict : "Root cause analysis", blocks };
}
