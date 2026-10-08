// Customer data never goes to the LLM. Sensitive values are swapped for placeholders before the call and put back in the
// answer afterwards, on our side. Patterns are for Indian KYC data; free-text names cannot be caught by a pattern.
const PATTERNS: [string, RegExp][] = [
  ["EMAIL", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ["PAN", /\b[A-Z]{5}\d{4}[A-Z]\b/g],
  ["IFSC", /\b[A-Z]{4}0[A-Z0-9]{6}\b/g],
  ["AADHAAR", /\b\d{4}\s\d{4}\s\d{4}\b/g],
  ["NUM", /(?<![\d-])(?:\+91[\s-]?)?\d{9,18}(?!\d)/g], // phone, bank account, long ids
];

export function mask(text: string, map: Map<string, string> = new Map()): { text: string; map: Map<string, string> } {
  const seen = new Map([...map].map(([k, v]) => [v, k])); // value -> placeholder, so the same value gets the same token
  let out = text;
  for (const [kind, re] of PATTERNS) {
    out = out.replace(re, (v) => {
      let tok = seen.get(v);
      if (!tok) {
        tok = `[${kind}_${[...map.keys()].filter((k) => k.startsWith(`[${kind}_`)).length + 1}]`;
        map.set(tok, v);
        seen.set(v, tok);
      }
      return tok;
    });
  }
  return { text: out, map };
}

export function unmask(text: string, map: Map<string, string>): string {
  let out = text;
  for (const [tok, v] of map) out = out.split(tok).join(v);
  return out;
}
