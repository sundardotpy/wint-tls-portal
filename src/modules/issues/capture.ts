// Turns one Slack message into an item: reads its thread, asks the AI, saves, and replies in the thread. One thread has one open item.
import "server-only";
import { z } from "zod";
import { pool } from "@/core/db";
import { postSlack } from "@/modules/analytics/alert";
import { maskText } from "@/modules/rca/mask";
import { escapeSlack, namesIn, plain, readThread, threadText, type SlackMessage } from "./slack";
import { triage, type Triage } from "./triage";
import { issueKey } from "./types";

export const SlackEvent = z.object({
  event: z.object({ channel: z.string().min(1), ts: z.string().min(1), thread_ts: z.string().optional(), user: z.string().min(1), text: z.string().default(""), files: z.array(z.object({ name: z.string().optional() })).optional() }),
  authorizations: z.array(z.object({ user_id: z.string().nullish() })).optional(),
});
export type SlackEvent = z.infer<typeof SlackEvent>;

export type Captured = "created" | "already open" | "not a request";

export async function capture({ event, authorizations }: SlackEvent, origin: string): Promise<Captured> {
  const root = event.thread_ts ?? event.ts;
  const open = await pool.query("select 1 from issues where channel_id = $1 and thread_ts = $2 and status in ('raised', 'in_progress')", [event.channel, root]);
  if (open.rowCount) return "already open";

  // If Slack will not give the thread, the message that was sent is still enough to file.
  const messages: SlackMessage[] = await readThread(event.channel, root).catch((e) => { console.error("[issues] thread not read:", e.message); return [event]; });
  const names = await namesIn(messages);
  const botId = authorizations?.[0]?.user_id;
  const botTagged = Boolean(botId && event.text.includes(`<@${botId}`));

  let t: Triage;
  try {
    t = await triage(maskText(threadText(messages, names, event.ts)).text);
  } catch (e) {
    console.error("[issues] AI failed, filing the message as it is:", e instanceof Error ? e.message : e);
    const text = maskText(plain(event.text, names)).text.trim();
    t = { is_request: true, type: "issue", title: text.split("\n")[0].slice(0, 140) || "Request from Slack", description: text };
  }
  if (!t.is_request && !botTagged) return "not a request";

  const reporter = messages[0]?.user ?? event.user;
  const saved = await pool.query(
    `insert into issues (type, title, description, channel_id, thread_ts, reporter_id, reporter_name) values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (channel_id, thread_ts) where status in ('raised', 'in_progress') do nothing returning id`,
    [t.type, t.title, t.description, event.channel, root, reporter, names.get(reporter) ?? "Someone on Slack"],
  );
  if (!saved.rowCount) return "already open"; // Slack delivered it twice and the other one got here first
  const id = saved.rows[0].id as number;
  const said = await postSlack(`Raised as ${issueKey(id)}: ${escapeSlack(t.title)}\n<${origin}/issues/${id}|Open in the TL portal>`, { channel: event.channel, ts: root });
  if (!said.ok) console.error(`[issues] ${issueKey(id)} saved, reply not sent:`, said.error);
  return "created";
}
