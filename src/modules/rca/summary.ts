// What an RCA says: what happened, what went wrong, what to do next, and the one database check that would settle what is left. Used by both sides.
import type { BREAK_POINTS, CAUSES, JOURNEYS, OUTCOMES, PATTERNS } from "./framework";
import { plainCited, type Citation } from "./citations";
import type { DataCheck } from "./query";

export type Summary = {
  verdict: string;
  whatHappened: { at: string; what: string; ref: string }[];
  whatWentWrong: string[];
  nextSteps: { owner: string; step: string }[];
  confidence: "high" | "medium" | "low";
  stillUnclear: string;
  dataCheck?: DataCheck;
  /** The knowledge base passages the [KB1] tags in the text stand for. Missing on summaries from before there were any. */
  citations?: Citation[];
  // Saved with the record for the monthly patterns, not shown.
  journey: (typeof JOURNEYS)[number];
  breakPoint: (typeof BREAK_POINTS)[number];
  cause: (typeof CAUSES)[number];
  outcome: (typeof OUTCOMES)[number];
  patternTags: (typeof PATTERNS)[number][];
};

/** The summary as plain text: for pasting into Slack, and for the saved record. */
export function summaryText(s: Summary): string {
  const bullets = (title: string, lines: string[]) => (lines.length ? `*${title}*\n${lines.map((l) => `• ${l}`).join("\n")}` : "");
  const cited = (text: string) => plainCited(text, s.citations);
  return [
    s.verdict,
    bullets("What happened", s.whatHappened.map((h) => [h.at, h.what].filter(Boolean).join(": "))),
    bullets("What went wrong", s.whatWentWrong.map(cited)),
    bullets("Next steps", s.nextSteps.map((n) => [n.owner, cited(n.step)].filter(Boolean).join(": "))),
    s.stillUnclear && `*Still unclear*\n${cited(s.stillUnclear)}`,
  ].filter(Boolean).join("\n\n");
}
