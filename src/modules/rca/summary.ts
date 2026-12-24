// What an RCA says: what happened, what went wrong, what to do next, and the one database check that would settle what is left. Used by both sides.
import type { BREAK_POINTS, CAUSES, JOURNEYS, OUTCOMES, PATTERNS } from "./framework";
import type { DataCheck } from "./query";

export type Summary = {
  verdict: string;
  whatHappened: { at: string; what: string; ref: string }[];
  whatWentWrong: string[];
  nextSteps: { owner: string; step: string }[];
  confidence: "high" | "medium" | "low";
  stillUnclear: string;
  dataCheck?: DataCheck;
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
  return [
    s.verdict,
    bullets("What happened", s.whatHappened.map((h) => [h.at, h.what].filter(Boolean).join(": "))),
    bullets("What went wrong", s.whatWentWrong),
    bullets("Next steps", s.nextSteps.map((n) => [n.owner, n.step].filter(Boolean).join(": "))),
    s.stillUnclear && `*Still unclear*\n${s.stillUnclear}`,
  ].filter(Boolean).join("\n\n");
}
