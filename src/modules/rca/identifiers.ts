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
const ROBYLON_LINK = /robylon\.ai\/(?:[^/\s]+\/)?(?:unified-inbox\/share|inbox\/[a-z-]+|conversations?)\/([0-9a-f]{8}-[0-9a-f-]{27}|\d{4,9})/gi;
const ROBYLON_TICKET = /(?:^|\s)#(\d{5,8})(?=\s|$|[.,!?])/g;
// The link of a reply carries its parent as thread_ts: that is the thread to read, the reply alone is one message.
const SLACK_LINK = /slack\.com\/archives\/([A-Z0-9]+)\/p(\d{10})(\d{6})(?:\?[^\s>|]*?thread_ts=(\d{10}\.\d{6}))?/gi;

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
    const ts = m[4] ?? `${m[2]}.${m[3]}`;
    add("slack_thread", `${m[1]}/${ts}`, `${m[1]} ${ts}`);
  }
  for (const m of text.matchAll(ROBYLON_TICKET)) {
    add("robylon_ticket", m[1], `#${m[1]}`);
  }
  return found;
}

/** Handles are named by what they hold, so the model can write {{mobile}} in a query and the TL can fill one that is missing. */
const HANDLE: Record<IdKind, string> = {
  phone: "mobile", email: "email", pan: "pan", user_id: "userid", robylon_ticket: "ticket", slack_thread: "thread",
};

/** What a stored handle holds. Chats from before handles were named by kind are read by the look of the value. */
export function kindOf(handle: string, value: string): IdKind {
  const named = (Object.keys(HANDLE) as IdKind[]).find((k) => handle.replace(/_\d+$/, "") === HANDLE[k]);
  if (named) return named;
  if (/^\d{10}$/.test(value)) return "phone";
  if (value.includes("@")) return "email";
  if (/^[A-Z]{5}\d{4}[A-Z]$/.test(value)) return "pan";
  return value.includes("/") ? "slack_thread" : "robylon_ticket";
}

/** Adds the identifiers found in `text` to a chat's handles. One already known keeps its handle. */
export function mergeIdentifiers(existing: Record<string, string>, text: string): { values: Record<string, string>; added: IdHandle[] } {
  const values = { ...existing };
  const added: IdHandle[] = [];
  for (const item of extractRaw(text)) {
    if (Object.values(values).includes(item.value)) continue;
    const base = HANDLE[item.kind];
    let handle = base;
    for (let n = 2; values[handle] !== undefined; n++) handle = `${base}_${n}`;
    values[handle] = item.value;
    added.push({ handle, kind: item.kind, label: item.label });
  }
  return { values, added };
}

export function parseIdentifiers(text: string): Identifiers {
  const { values, added } = mergeIdentifiers({}, text);
  return { ids: added, values };
}

/** A safe one-line summary of what the TL typed, for the list of chats and the saved record. */
export function caseKey(text: string): string {
  const { ids } = parseIdentifiers(text);
  const said = text.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
  const name = ids.map((i) => (i.kind === "slack_thread" ? "Slack thread" : i.kind === "robylon_ticket" ? `Chat ${i.label}` : i.label)).join(" · ");
  return name || said.slice(0, 60);
}

/** The line the model gets about the identifiers: a phone, email or PAN only by its handle and masked end. */
export function hintFromValues(values: Record<string, string>): string {
  const entries = Object.entries(values);
  if (!entries.length) return "none";
  return entries.map(([handle, v]) => {
    const kind = kindOf(handle, v);
    if (kind === "phone") return `{{${handle}}} = customer or staff phone ${maskPhone(v)}`;
    if (kind === "email") return `{{${handle}}} = email ${maskEmail(v)}`;
    if (kind === "pan") return `{{${handle}}} = PAN …${v.slice(-4)}`;
    return `{{${handle}}} = ${kind.replace("_", " ")} ${v}`;
  }).join(", ");
}
