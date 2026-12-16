// Picks what the TL gets to see and click: the chats and Slack threads the RCA used, and the customer's contact.
// Contacts are kept as handles (no PII stored); they turn into real values only on the way to the signed-in TL.
import { parseIdentifiers } from "./identifiers";

export type Contact = { kind: "phone" | "email" | "user_id"; handle: string; from: string };
export type FoundLink = { kind: "robylon" | "slack"; url: string; note: string };
export type Found = { name: string; contacts: Contact[]; links: FoundLink[] };
export type FoundView = Omit<Found, "contacts"> & { contacts: { kind: Contact["kind"]; value: string; from: string }[] };
export type SourceHit = { tool: string; ref?: string | null; text: string; customer?: string | null; contacts?: Contact[] | null };
export type Typed = { contacts: Contact[]; refs: string[] };

/** One key per chat or Slack thread, however the link is written. */
function linkKey(url: string): string {
  const chat = url.match(/robylon\.ai\/unified-inbox\/share\/(\d+)/);
  if (chat) return `r:${chat[1]}`;
  const slack = url.match(/slack\.com\/archives\/([A-Z0-9]+)\/p(\d+)/i);
  if (!slack) return "";
  const thread = url.match(/thread_ts=(\d+)\.(\d+)/);
  return `s:${slack[1]}/${thread ? thread[1] + thread[2] : slack[2]}`;
}

export function contactsIn(text: string, handles: Record<string, string>, from: string): Contact[] {
  const handleOf = new Map(Object.entries(handles).map(([handle, value]) => [value, handle]));
  const { ids, values } = parseIdentifiers(text);
  return ids.flatMap((id) => {
    if (id.kind !== "phone" && id.kind !== "email" && id.kind !== "user_id") return [];
    const value = values[id.handle];
    const handle = handleOf.get(value);
    // Staff addresses are not the customer's.
    return handle && !value.endsWith("@wintwealth.com") ? [{ kind: id.kind, handle, from }] : [];
  });
}

/** Contacts in one source. Search results mix customers, so only a chat's own customer and a read thread count. */
export function sourceContacts(tool: string, raw: string, customer: string, handles: Record<string, string>): Contact[] {
  if (tool === "slack_read_thread") return contactsIn(raw, handles, "Slack thread");
  if (tool !== "robylon_get_chat") return [];
  let said = "";
  try {
    const turns = (JSON.parse(raw) as { turns?: { by?: string; text?: string }[] }).turns ?? [];
    said = turns.filter((t) => /customer|user/i.test(t.by ?? "")).map((t) => t.text ?? "").join("\n");
  } catch { /* not a transcript */ }
  return contactsIn(`${customer}\n${said}`, handles, "Robylon chat");
}

/** What the TL typed: their contacts for the customer, and the chats or threads they pointed at. */
export function typedIn(text: string, handles: Record<string, string>): Typed {
  const { ids, values } = parseIdentifiers(text);
  const refs = ids.flatMap((id) => {
    const value = values[id.handle];
    if (id.kind === "robylon_ticket") return [`r:${value}`];
    if (id.kind === "slack_thread") return [`s:${value.replace(".", "")}`];
    return [];
  });
  return { contacts: contactsIn(text, handles, "you typed"), refs };
}

export function buildFound(cited: { ref: string; note: string }[], typed: Typed, hits: SourceHit[]): Found {
  const read = new Set(hits.flatMap((h) => [h.ref ?? "", ...(h.text.match(/https?:\/\/[^\s"<>|\\]+/g) ?? [])].map(linkKey)));
  const links = new Map<string, FoundLink>();
  const add = (url: string, note: string) => {
    const key = linkKey(url);
    // A link no tool returned was made up by the model.
    if (!key || !read.has(key)) return;
    const had = links.get(key);
    if (!had) links.set(key, { kind: key.startsWith("r:") ? "robylon" : "slack", url, note });
    else if (!had.note) had.note = note;
  };
  for (const c of cited) add(c.ref, c.note);
  for (const h of hits) if (h.ref && typed.refs.includes(linkKey(h.ref))) add(h.ref, "");

  const used = hits.filter((h) => h.ref && links.has(linkKey(h.ref)));
  const contacts = new Map<string, Contact>();
  for (const c of [...typed.contacts, ...used.flatMap((h) => h.contacts ?? [])]) {
    if (!contacts.has(c.handle)) contacts.set(c.handle, c);
  }
  return { name: used.find((h) => h.customer)?.customer ?? "", contacts: [...contacts.values()], links: [...links.values()] };
}

/** Handles are wiped on confirm and archive, so contacts then drop out and the links stay. */
export function revealFound(found: Found, handles: Record<string, string>): FoundView {
  return {
    ...found,
    contacts: found.contacts.flatMap(({ kind, handle, from }) => (handles[handle] ? [{ kind, value: handles[handle], from }] : [])),
  };
}
