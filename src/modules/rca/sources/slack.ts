// Cuts a Slack reply down to who said what and when. The raw JSON is mostly layout blocks, which pushed the later replies out of view.
import { when } from "../dates";

type Message = {
  ts?: string; user?: string; username?: string; bot_id?: string; text?: string; permalink?: string;
  channel?: { id?: string; name?: string }; files?: { name?: string }[]; attachments?: { text?: string; fallback?: string }[];
};

const at = (ts?: string) => (ts ? when(new Date(Number(ts) * 1000).toISOString()) : "");
const said = (m: Message) => [
  m.text, ...(m.attachments ?? []).map((a) => a.text || a.fallback), ...(m.files ?? []).map((f) => `[file, not readable: ${f.name ?? "unnamed"}]`),
].filter(Boolean).join("\n");

/** A thread as lines. People are "Person 1", "Person 2": the analysis is about the process, not about who. */
export function compactThread(raw: string): string {
  let messages: Message[] | undefined;
  try { messages = (JSON.parse(raw) as { messages?: Message[] }).messages; } catch { return raw; }
  if (!messages) return raw;
  const people = new Map<string, string>();
  return messages.map((m) => {
    const id = m.user ?? m.bot_id ?? m.username ?? "?";
    if (!people.has(id)) people.set(id, m.bot_id ? "Slack bot" : `Person ${people.size + 1}`);
    return `[${at(m.ts)}] ${people.get(id)}: ${said(m)}`;
  }).join("\n");
}

/** Search hits as lines with their link. Nothing found is an empty string, so it is shown as empty. */
export function compactSearch(raw: string): string {
  let matches: Message[] | undefined;
  try { matches = (JSON.parse(raw) as { messages?: { matches?: Message[] } }).messages?.matches; } catch { return raw; }
  if (!matches) return raw;
  return matches.map((m) => `[${at(m.ts)}] #${m.channel?.name ?? "?"}: ${said(m).slice(0, 700)}\n${m.permalink ?? ""}`).join("\n\n");
}
