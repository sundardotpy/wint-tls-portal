// Reads what the TL typed or what a tool returned into server-side handles. Raw customer PII stays on the server.
import { maskEmail, maskPhone } from "./mask";

export type IdKind = "phone" | "email" | "pan" | "user_id" | "robylon_ticket" | "slack_thread";
export type IdHandle = { handle: string; kind: IdKind; label: string };
export type Identifiers = { ids: IdHandle[]; values: Record<string, string> };

const PHONE_SPACED = /(?:\+?91[\s-]?)?\b([6-9]\d{4})[- ](\d{5})\b/g;
const PHONE = /\b(?:\+?91[\s-]?)?([6-9]\d{9})\b/g;
const EMAIL = /\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;
const PAN = /\b([A-Za-z]{5}\d{4}[A-Za-z])\b/g;
const USER_ID = /\b(?:user|uid)\s*(?:id)?\s*#?:?\s*(\d{4,9})\b/gi;
const ROBYLON_LINK = /robylon\.ai\/(?:[^/\s]+\/)?(?:unified-inbox\/share|conversations?)\/([A-Za-z0-9-]{4,40})/gi;
const ROBYLON_TICKET = /(?:^|\s)#(\d{5,8})(?=\s|$|[.,!?])/g;
const SLACK_LINK = /slack\.com\/archives\/([A-Z0-9]+)\/p(\d{10})(\d{6})/gi;
const SLACK_LINK_FALLBACK = /slack\.com\/archives\/([A-Z0-9]+)\/p(\d+)/gi;

function extractRaw(text: string): { kind: IdKind; value: string; label: string }[] {
  const found: { kind: IdKind; value: string; label: string }[] = [];
  const add = (kind: IdKind, value: string, label: string) => {
    if (value && !found.some((f) => f.kind === kind && f.value === value)) found.push({ kind, value, label });
  };

  for (const m of text.matchAll(PHONE_SPACED)) {
    const digits = `${m[1]}${m[2]}`;
    add("phone", digits, maskPhone(digits));
  }
  for (const m of text.matchAll(PHONE)) {
    add("phone", m[1], maskPhone(m[1]));
  }
  for (const m of text.matchAll(EMAIL)) {
    add("email", m[1].toLowerCase(), maskEmail(m[1]));
  }
  for (const m of text.matchAll(PAN)) {
    const pan = m[1].toUpperCase();
    add("pan", pan, `…${pan.slice(-4)}`);
  }
  for (const m of text.matchAll(USER_ID)) {
    add("user_id", m[1], `user ${m[1]}`);
  }
  for (const m of text.matchAll(ROBYLON_LINK)) {
    const id = m[1];
    add("robylon_ticket", id, /^\d+$/.test(id) ? `#${id}` : id.slice(0, 8));
  }
  for (const m of text.matchAll(SLACK_LINK)) {
    const ts = `${m[2]}.${m[3]}`;
    add("slack_thread", `${m[1]}/${ts}`, `${m[1]} ${ts}`);
  }
  if (!found.some((f) => f.kind === "slack_thread")) {
    for (const m of text.matchAll(SLACK_LINK_FALLBACK)) {
      add("slack_thread", `${m[1]}/${m[2]}`, `${m[1]} ${m[2]}`);
    }
  }
  for (const m of text.matchAll(ROBYLON_TICKET)) {
    add("robylon_ticket", m[1], `#${m[1]}`);
  }
  return found;
}

/**
 * Extracts identifiers from text starting at handle index `start`.
 */
export function parseIdentifiers(text: string, start = 0): Identifiers {
  const found = extractRaw(text);
  const ids: IdHandle[] = [];
  const values: Record<string, string> = {};
  found.forEach((f, i) => {
    const g = start + i;
    const handle = g === 0 ? "primary" : `secondary_${g}`;
    ids.push({ handle, kind: f.kind, label: f.label });
    values[handle] = f.value;
  });
  return { ids, values };
}

/**
 * Merges newly discovered identifiers into an existing session handle map without duplicating values or overwriting `primary`.
 */
export function mergeIdentifiers(
  existing: Record<string, string>,
  text: string,
): { values: Record<string, string>; added: IdHandle[] } {
  const next = { ...existing };
  const knownValues = new Set(Object.values(existing));
  const raw = extractRaw(text);
  const added: IdHandle[] = [];
  let idx = Object.keys(existing).length;

  for (const item of raw) {
    if (knownValues.has(item.value)) continue;
    knownValues.add(item.value);
    const handle = idx === 0 && !next.primary ? "primary" : `secondary_${idx}`;
    idx++;
    next[handle] = item.value;
    added.push({ handle, kind: item.kind, label: item.label });
  }
  return { values: next, added };
}

/** A safe one-line summary of what the TL typed, for the chat header and the saved record. */
export function caseKey(text: string): string {
  const { ids } = parseIdentifiers(text);
  if (ids.length) return ids.map((i) => i.label).join(" · ");
  const bare = text.match(/\b\d{5,8}\b/);
  if (bare) return `#${bare[0]}`;
  const clean = text.replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, 60) : "";
}

/**
 * The line the model gets about the identifiers. A ticket, user id, and Slack thread are non-PII, so the
 * model can use them directly; a phone, email, and PAN stay behind their handle.
 */
export function identifierHint(ids: IdHandle[]): string {
  if (!ids.length) return "none";
  return ids.map((i) => {
    if (i.kind === "robylon_ticket") return `${i.handle} = Robylon ticket ${i.label.replace(/^#/, "")} (use this value)`;
    if (i.kind === "user_id") return `${i.handle} = user id ${i.label.replace(/^user /, "")} (use this value)`;
    if (i.kind === "slack_thread") return `${i.handle} = Slack thread ${i.label} (channel and ts: use these values)`;
    return `${i.handle} = ${i.kind} (put {{${i.handle}}} or ${i.handle} in the tool argument)`;
  }).join(", ");
}

/** Builds a masked hint string from a full session handle map. */
export function hintFromValues(values: Record<string, string>): string {
  const entries = Object.entries(values);
  if (!entries.length) return "none";
  const ids: IdHandle[] = entries.map(([handle, val]) => {
    if (/^\d{10}$/.test(val)) return { handle, kind: "phone", label: maskPhone(val) };
    if (val.includes("@")) return { handle, kind: "email", label: maskEmail(val) };
    if (/^[A-Z]{5}\d{4}[A-Z]$/.test(val)) return { handle, kind: "pan", label: `…${val.slice(-4)}` };
    if (val.includes("/")) return { handle, kind: "slack_thread", label: val.replace("/", " ") };
    if (/^\d{4,9}$/.test(val)) return { handle, kind: "robylon_ticket", label: `#${val}` };
    return { handle, kind: "robylon_ticket", label: val.slice(0, 12) };
  });
  return identifierHint(ids);
}
