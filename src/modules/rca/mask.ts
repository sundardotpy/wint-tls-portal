// Masks customer PII before it goes into the model or onto the screen, while preserving non-PII operational IDs (Slack ts, links, public bond ISINs, labeled order/UTR refs).

const TOKEN = /\b(?:sk-[A-Za-z0-9_-]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|ck_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,})\b/g;
const EMAIL = /\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;
const PHONE_SPACED = /(?:\+?91[\s-]?)?\b([6-9]\d{4})[- ](\d{5})\b/g;
const PHONE = /\b(?:\+?91[\s-]?)?([6-9]\d{9})\b/g;
const PAN = /\b([A-Za-z]{5}\d{4}[A-Za-z])\b/g;
const LONG_DIGITS = /\b\d{9,18}\b/g;
const NOTE_KEY = /^(internal_?notes?|notes?|agent_?notes?)$/i;

// Operational identifiers that are NOT customer PII and must survive masking so tools/links remain valid.
const PRESERVE = [
  /https?:\/\/[^\s]*slack\.com\/archives\/[A-Z0-9]+\/p\d{10,18}[^\s]*/gi,
  /\b1\d{9}\.\d{6}\b/g,
  /\b(?:order|utr|ref|txn|transaction|ticket|app(?:lication)?)\s*(?:id|no|#)?\s*[:#-]?\s*\d{9,18}\b/gi,
];

/** …9876 from a phone number. */
export function maskPhone(v: string) {
  const d = v.replace(/\D/g, "");
  return d.length >= 4 ? `…${d.slice(-4)}` : "…";
}

/** s…@wintwealth.com from an email address. */
export function maskEmail(v: string) {
  const at = v.indexOf("@");
  if (at < 1) return "…";
  return `${v.slice(0, 1)}…${v.slice(at)}`;
}

/**
 * Masks free text (transcripts, Slack messages, pasted SQL output).
 * Preserves Slack ts/links, public bond ISINs (INE...), and labeled order/UTR references.
 */
export function maskText(text: string): { text: string; tokens: number } {
  let tokens = 0;
  const kept: string[] = [];
  let work = text;

  for (const rx of PRESERVE) {
    work = work.replace(rx, (m) => {
      const idx = kept.length;
      kept.push(m);
      return `\u0000KEEP_${idx}\u0000`;
    });
  }

  work = work
    .replace(TOKEN, () => { tokens++; return "[redacted]"; })
    .replace(EMAIL, (_m, local: string, domain: string) => `${local.slice(0, 1)}…@${domain}`)
    .replace(PAN, (m) => `…${m.slice(-4).toUpperCase()}`)
    .replace(PHONE_SPACED, (_m, _a: string, b: string) => `…${b.slice(-4)}`)
    .replace(PHONE, (_m, p: string) => `…${p.slice(-4)}`)
    .replace(LONG_DIGITS, (m) => `…${m.slice(-4)}`);

  const out = work.replace(/\u0000KEEP_(\d+)\u0000/g, (_m, idx) => kept[Number(idx)] ?? "");
  return { text: out, tokens };
}

/**
 * Drops internal notes from Robylon turns: they have been seen to carry live access tokens, so they
 * never reach the model. The count is shown in chat so the TL knows notes were withheld.
 */
export function stripNotes(turns: Record<string, unknown>[]): { turns: Record<string, unknown>[]; withheld: number } {
  let withheld = 0;
  const out = turns.map((turn) => {
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(turn)) {
      if (NOTE_KEY.test(k)) { withheld++; continue; }
      copy[k] = v;
    }
    return copy;
  });
  return { turns: out, withheld };
}
