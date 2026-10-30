// AI for cases. summarizeCase sends the whole thread, masked, to Ollama with the caller's own key and saves the latest
// summary; nameCase asks OpenRouter's free router for a short title.
import "server-only";
import { z } from "zod";
import { pool } from "@/core/db";
import { getSetting } from "@/core/config";
import { mask, unmask } from "./mask";
import { cleanTitle } from "./title";
import { displayText, mentionIds } from "./format";
import { resolveNames } from "./names";

const Out = z.object({ happened: z.string().min(1), rootCause: z.string().default(""), pending: z.array(z.string()), unanswered: z.array(z.string()).default([]) });

const SYSTEM = `You summarise an escalated customer-support case for team leads. The messages come from Slack threads and are anonymised: placeholders like [PAN_1] or [NUM_2] stand for private values, so keep them exactly as written.
Use only the messages and the earlier pending list the user sends. Reply with JSON only:
{"happened": string, "rootCause": string, "pending": string[], "unanswered": string[]}
"happened": 3 to 6 plain sentences: what the problem is, what has been done so far, where it stands now, and who is waiting on whom.
"rootCause": why this happened, in one or two sentences, only if the messages say or clearly show it. If it is not known yet, write "Not identified yet" and, in a few words, what is being checked. Never guess.
"pending": the issues still open now, one short line each. Keep earlier pending items that later messages did not resolve, drop resolved ones, add new ones. Empty array if nothing is left.
"unanswered": every question anyone asked in the thread, at any point and not only recently, that has not been answered or acted on since. Go through the thread from the first message. One line each: who asked, roughly when (the date and time shown), and the question. Do not list a question that a later message answers or that was dealt with. Empty array if none.`;

/** Runs on the key it is given: the signed-in person's own, or the shared one from the admin page when they have none. */
async function ask(key: string, user: string): Promise<{ ok: true; out: z.infer<typeof Out>; model: string } | { ok: false; error: string }> {
  const host = ((await getSetting("OLLAMA_HOST")) || "https://ollama.com").replace(/\/$/, "");
  const model = (await getSetting("OLLAMA_MODEL")) || "gpt-oss:120b";
  try {
    const res = await fetch(`${host}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, stream: false, format: "json", options: { temperature: 0.2 }, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }] }),
      signal: AbortSignal.timeout(120_000),
    });
    if (res.status === 401 || res.status === 403) return { ok: false, error: "Ollama rejected your API key. Add a new one in Settings." };
    if (!res.ok) return { ok: false, error: `The AI service answered ${res.status}` };
    const body = (await res.json()) as { message?: { content?: string } };
    const parsed = Out.safeParse(JSON.parse((body.message?.content ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "")));
    return parsed.success ? { ok: true, out: parsed.data, model } : { ok: false, error: "The AI answered in a shape we could not read. Try again." };
  } catch {
    return { ok: false, error: "Could not get an answer from the AI service." };
  }
}

/** Sends the whole thread (last 150 messages, sensitive values masked) to the AI and saves the answer on the case as its latest summary. */
export async function summarizeCase(caseId: number, key: string, by: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const c = await pool.query("select title, summary_pending from cases where id = $1", [caseId]);
  if (!c.rowCount) return { ok: false, error: "Case not found." };
  const msgs = await pool.query(
    `select * from (select m.id, m.thread_id, m.posted_at, to_char(m.posted_at at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') as at, m.author, m.body
       from case_messages m join case_threads t on t.id = m.thread_id where t.case_id = $1 order by m.posted_at desc limit 150) x order by posted_at`, [caseId]);
  if (!msgs.rowCount) return { ok: false, error: "This case has no messages yet." };
  const map = new Map<string, string>();
  const m = (s: string) => mask(s, map).text;
  const threads = await pool.query("select id from case_threads where case_id = $1 order by is_main desc, id", [caseId]);
  const label = (id: number) => (threads.rows[0]?.id === id ? "main" : `sub ${threads.rows.findIndex((t) => t.id === id)}`);
  const names = await resolveNames(msgs.rows.flatMap((x) => mentionIds(String(x.body))));
  const tag = (x: { thread_id: number }) => (threads.rowCount! > 1 ? `[${label(x.thread_id)}] ` : "");
  const user = `Case: ${m(c.rows[0].title)}\nEarlier pending:\n${(c.rows[0].summary_pending as string[]).map((p) => "- " + m(p)).join("\n") || "- none"}\n\nMessages, oldest first:\n${msgs.rows.map((x) => `${tag(x)}[${x.at}] ${x.author}: ${m(displayText(String(x.body), names))}`).join("\n")}`;
  const a = await ask(key, user);
  if (!a.ok) return a;
  const upto = Math.max(...msgs.rows.map((x) => Number(x.id)));
  await pool.query(
    "update cases set summary_happened = $2, summary_root_cause = $7, summary_pending = $3, summary_unanswered = $8, summary_at = now(), summary_by = $4, summary_model = $5, summary_upto = $6 where id = $1",
    [caseId, unmask(a.out.happened, map), a.out.pending.map((p) => unmask(p, map)), by, a.model, upto, a.out.rootCause.trim() ? unmask(a.out.rootCause, map) : null, a.out.unanswered.map((q) => unmask(q, map))]);
  return { ok: true };
}

/** A short case title from the first messages, via OpenRouter's free-models router. Null when two tries give nothing usable (the caller falls back to the first line of the first message). */
export async function nameCase(texts: string[]): Promise<string | null> {
  const key = await getSetting("OPENROUTER_API_KEY");
  if (!key || !texts.length) return null;
  const orModel = (await getSetting("OPENROUTER_MODEL")) || "openrouter/free";
  const map = new Map<string, string>();
  const body = texts.slice(0, 12).map((t) => mask(t.replace(/<[^>]+>/g, " "), map).text.slice(0, 500)).join("\n");
  for (let attempt = 0; attempt < 2; attempt++) { // the router may pick a different model the second time
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "X-Title": "Wint TL Portal" },
        body: JSON.stringify({
          model: orModel, temperature: 0.2, max_tokens: 500,
          reasoning: { exclude: true }, // keep a model's thinking out of the answer
          messages: [
            { role: "system", content: "You name escalated customer-support cases. Write a title of at most 8 words naming the issue, for example: KYC rejected after PAN name mismatch. No names, numbers, PAN, emails or placeholders. Answer with the title inside <title></title> tags and nothing else, no explanation." },
            { role: "user", content: body },
          ],
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) continue;
      const out = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const t = cleanTitle(out.choices?.[0]?.message?.content, body);
      if (t) return t;
    } catch { /* try again */ }
  }
  return null;
}
