// Reads what the TL typed - a phone number, a Robylon chat link, a Slack thread link - into the handles the agent searches by. The raw value stays on the server.

import { maskEmail, maskPhone } from "./mask";

export type IdKind = "phone" | "email" | "pan" | "user_id" | "robylon_ticket" | "slack_thread";
export type IdHandle = { handle: string; kind: IdKind; label: string };
export type Identifiers = { ids: IdHandle[]; values: Record<string, string> };

const PHONE = /\b([6-9]\d{9})\b/;
const EMAIL = /\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/;
const PAN = /\b([A-Z]{5}\d{4}[A-Z])\b/;
const USER_ID = /\b(?:user|uid)\s*(?:id)?\s*#?\s*(\d{4,9})\b/i;
const ROBYLON_LINK = /robylon\.ai\/(?:[^/\s]+\/)?(?:unified-inbox\/share|conversations?)\/(\d+)/i;
const ROBYLON_TICKET = /(?:^|\s)#(\d{5,8})(?=\s|$)/;
const SLACK_LINK = /slack\.com\/archives\/([A-Z0-9]+)\/p(\d+)/i;

/**
 * The identifiers in what the TL typed. The first one found is the primary handle; the rest are secondary.
 * Each handle carries a label that is safe to put in front of the model. `start` is the number of handles
 * already in use, so a second batch of identifiers does not reuse a handle.
 */
export function parseIdentifiers(text: string, start = 0): Identifiers {
  const found: { kind: IdKind; value: string; label: string }[] = [];
  const add = (kind: IdKind, value: string, label: string) => {
    if (value && !found.some((f) => f.value === value)) found.push({ kind, value, label });
  };

  const phone = text.match(PHONE);
  if (phone) add("phone", phone[1], maskPhone(phone[1]));
  const email = text.match(EMAIL);
  if (email) add("email", email[1], maskEmail(email[1]));
  const pan = text.match(PAN);
  if (pan) add("pan", pan[1], `…${pan[1].slice(-4)}`);
  const user = text.match(USER_ID);
  if (user) add("user_id", user[1], `user ${user[1]}`);
  const robylon = text.match(ROBYLON_LINK);
  if (robylon) add("robylon_ticket", robylon[1], `#${robylon[1]}`);
  const slack = text.match(SLACK_LINK);
  if (slack) add("slack_thread", `${slack[1]}/${slack[2]}`, `${slack[1]} ${slack[2]}`);
  const ticket = text.match(ROBYLON_TICKET);
  if (ticket) add("robylon_ticket", ticket[1], `#${ticket[1]}`);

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

/** A safe one-line summary of what the TL typed, for the chat header and the saved record. */
export function caseKey(text: string): string {
  const { ids } = parseIdentifiers(text);
  if (ids.length) return ids.map((i) => i.label).join(" · ");
  // Nothing that reads as an identifier: a bare reference number is still a better title than nothing.
  const bare = text.match(/\b\d{5,8}\b/);
  return bare ? `#${bare[0]}` : "";
}

/**
 * The line the model gets about the identifiers. A ticket, a user id and a Slack thread are not customer
 * data, so the model can use them directly; a phone, an email and a PAN stay behind their handle.
 */
export function identifierHint(ids: IdHandle[]): string {
  if (!ids.length) return "none";
  return ids.map((i) => {
    if (i.kind === "robylon_ticket") return `${i.handle} = Robylon ticket ${i.label.replace(/^#/, "")} (use this value)`;
    if (i.kind === "user_id") return `${i.handle} = user id ${i.label.replace(/^user /, "")} (use this value)`;
    if (i.kind === "slack_thread") return `${i.handle} = Slack thread ${i.label} (channel and timestamp: use this value)`;
    return `${i.handle} = ${i.kind} (put the handle itself in the tool argument)`;
  }).join(", ");
}
