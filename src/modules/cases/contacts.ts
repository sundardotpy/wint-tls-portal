// The customer's number and email, picked out of the thread text so TLs can search by them. First match wins; staff addresses are ignored.
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const MOBILE = /(?<!\d)(?:\+?91[\s-]?|0)?([6-9]\d{4}[\s-]?\d{5})(?!\d)/; // ponytail: a 10-digit bank or ticket number starting 6-9 can be mistaken for a mobile

export function findContacts(texts: string[]): { mobile: string | null; email: string | null } {
  let mobile: string | null = null, email: string | null = null;
  for (const t of texts) {
    if (!email) email = (t.match(EMAIL) ?? []).map((e) => e.toLowerCase()).find((e) => !e.endsWith("@wintwealth.com")) ?? null;
    if (!mobile) { const m = t.match(MOBILE); if (m) mobile = m[1].replace(/\D/g, ""); }
    if (mobile && email) break;
  }
  return { mobile, email };
}
