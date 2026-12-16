// Masks customer data before it goes into the model or onto the screen, and redacts anything that looks like a live token.

const TOKEN = /\b(?:sk-[A-Za-z0-9_-]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|ck_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,})\b/g;
const EMAIL = /\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;
const PHONE_SPACED = /\b[6-9]\d{4}[- ]\d{5}\b/g;
const PHONE = /\b[6-9]\d{9}\b/g;
const PAN = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const ISIN = /\bINE[A-Z0-9]{9}\b/g;
const LONG_DIGITS = /\b\d{9,18}\b/g;
const NOTE_KEY = /^(internal_?notes?|notes?|agent_?notes?)$/i;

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
 * Masks a free text message. Counts only the token-shaped strings it removed: those are the ones that
 * must not have been in the data at all, so they are worth showing to the person reading the chat.
 */
export function maskText(text: string): { text: string; tokens: number } {
  let tokens = 0;
  const out = text
    .replace(TOKEN, () => { tokens++; return "[redacted]"; })
    .replace(EMAIL, (_m, local: string, domain: string) => `${local.slice(0, 1)}…@${domain}`)
    .replace(PAN, (m) => `…${m.slice(-4)}`)
    .replace(ISIN, (m) => `…${m.slice(-4)}`)
    .replace(PHONE_SPACED, (m) => `…${m.replace(/\D/g, "").slice(-4)}`)
    .replace(PHONE, (m) => `…${m.slice(-4)}`)
    .replace(LONG_DIGITS, (m) => `…${m.slice(-4)}`);
  return { text: out, tokens };
}

/**
 * Drops the internal notes from Robylon turns: they have been seen to carry live access tokens, so they
 * never reach the model. The count is what the chat shows, so the TL knows something was withheld.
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
