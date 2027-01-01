// POST /api/rca/chat: runs one RCA turn (read the sources, then write the summary) and streams it as SSE events.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { pool } from "@/core/db";
import { getTemplates } from "@/modules/sql/queries";
import { plainCited, type Citation } from "@/modules/rca/citations";
import { buildFound, revealFound, typedIn } from "@/modules/rca/found";
import { runHarnessTurn, type FetchExecutors } from "@/modules/rca/harness";
import { caseKey, mergeIdentifiers, parseIdentifiers } from "@/modules/rca/identifiers";
import { maskText } from "@/modules/rca/mask";
import {
  getSessionHandles, listEvidence, listMessages, listPriorSources, listTyped, saveSessionHandles, showSummary,
} from "@/modules/rca/queries";
import { streamCompletion, type ChatMessage } from "@/modules/rca/llm";
import { createComposioRunner } from "@/modules/rca/sources/live";
import { createRobylonGateway } from "@/modules/rca/sources/robylon";
import { compactSearch, compactThread } from "@/modules/rca/sources/slack";
import { summaryText, type Summary } from "@/modules/rca/summary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_INPUT = 20_000;

async function openSession(sessionId: number | undefined, name: string, title: string): Promise<number> {
  if (sessionId) {
    const r = await pool.query(`select id from rca_sessions where id = $1 and name = $2 and status <> 'archived'`, [sessionId, name]);
    if (r.rowCount) return sessionId;
  }
  const r = await pool.query(`insert into rca_sessions (name, title) values ($1, $2) returning id`, [name, title || "New RCA"]);
  return (r.rows[0] as { id: number }).id;
}

// What was said, not what was read: sources are passed separately, so they cannot push the chat out of the window.
async function buildHistory(sessionId: number): Promise<ChatMessage[]> {
  return (await listMessages(sessionId))
    .filter((m) => (m.role === "tl" || m.role === "agent") && m.body.trim())
    .slice(-10)
    .map((m) => {
      const sql = (m.metadata.summary as Summary | undefined)?.dataCheck?.sql;
      return {
        role: m.role === "tl" ? "user" as const : "assistant" as const,
        // A pasted query result is long, and later questions are about it.
        content: `${plainCited(m.body, m.metadata.citations as Citation[] | undefined).slice(0, 6_000)}${sql ? `\n\nDatabase check given to the team lead:\n${sql}` : ""}`,
      };
    });
}

/** Saves the summary as the chat's record. A record changed after it was confirmed has to be confirmed again. */
async function saveCase(sessionId: number, s: Summary): Promise<number> {
  const cited = (text: string) => plainCited(text, s.citations);
  const values: Record<string, unknown> = {
    journey: s.journey, problem: s.verdict, actual: s.whatWentWrong.map(cited).join("\n"), break_point: s.breakPoint, cause: s.cause,
    action: s.nextSteps.map((n) => [n.owner, cited(n.step)].filter(Boolean).join(": ")).join("\n"),
    action_owner: s.nextSteps[0]?.owner ?? "", outcome: s.outcome, confidence: s.confidence, confidence_reason: cited(s.stillUnclear),
    pattern_tags: s.patternTags, timeline: JSON.stringify(s.whatHappened), writeup: summaryText(s),
  };
  const columns = Object.keys(values);
  const params = Object.values(values);
  const updated = await pool.query(
    `update rca_cases set ${columns.map((c, i) => `${c} = $${i + 2}`).join(", ")}, confirmed_by = null, confirmed_at = null, updated_at = now()
      where id = (select active_case_id from rca_sessions where id = $1) returning id`,
    [sessionId, ...params],
  );
  const row = updated.rowCount ? updated : await pool.query(
    `insert into rca_cases (session_id, case_key, ${columns.join(", ")})
     values ($1, (select title from rca_sessions where id = $1), ${columns.map((_, i) => `$${i + 2}`).join(", ")}) returning id`,
    [sessionId, ...params],
  );
  const caseId = Number((row.rows[0] as { id: number }).id);
  await pool.query(
    `update rca_sessions set status = 'draft', confidence = $2, active_case_id = $3, title = $4, updated_at = now() where id = $1`,
    [sessionId, s.confidence, caseId, s.verdict.slice(0, 160)],
  );
  return caseId;
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });

  let body: { sessionId?: number; text?: string; kind?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Body is not valid JSON." }, { status: 400 }); }

  const text = String(body.text ?? "").trim();
  if (!text) return NextResponse.json({ error: "Paste a Slack or Robylon link, or describe the issue." }, { status: 400 });
  if (text.length > MAX_INPUT) {
    return NextResponse.json({ error: `That is ${text.length.toLocaleString("en-IN")} characters; the limit is ${MAX_INPUT.toLocaleString("en-IN")}. Paste only the rows or messages that matter.` }, { status: 400 });
  }
  const isResult = body.kind === "sql_result";

  const sessionId = await openSession(body.sessionId, session.name, caseKey(text));
  const masked = maskText(text).text;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) => {
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)); } catch { /* stream closed */ }
      };
      const heartbeat = setInterval(() => {
        try { controller.enqueue(encoder.encode(": keepalive\n\n")); } catch { /* stream closed */ }
      }, 8_000);

      try {
        send({ type: "session", sessionId });

        const [history, prior, typedBefore, storedHandles, evidenceRows, { templates }] = await Promise.all([
          buildHistory(sessionId),
          listPriorSources(sessionId),
          listTyped(sessionId),
          getSessionHandles(sessionId),
          listEvidence(sessionId),
          getTemplates().catch(() => ({ templates: [] })),
        ]);

        const { values: handles, added } = mergeIdentifiers(storedHandles, text);
        await saveSessionHandles(sessionId, handles);

        const typed = typedIn(text, handles);
        await pool.query(
          `insert into rca_messages (session_id, role, body, metadata) values ($1, 'tl', $2, $3)`,
          [sessionId, masked, JSON.stringify({ kind: isResult ? "sql_result" : "text", typed })],
        );

        // Connected on first use: a follow-up that reads nothing should not wait for it.
        let composio: ReturnType<typeof createComposioRunner> | null = null;
        const callSlug = async (slug: string, args: Record<string, unknown>) =>
          (await (composio ??= createComposioRunner())).callSlug(slug, args);
        const robylon = createRobylonGateway(callSlug);

        const executors: FetchExecutors = {
          robylonGet: async ({ ticketId }) => {
            const r = await robylon.getConversation(ticketId);
            return { raw: r.raw, ref: r.ref || undefined, customer: r.customer };
          },
          robylonSearch: async ({ query }) => ({ raw: (await robylon.searchConversations({ query })).raw }),
          slackSearch: async ({ query }) => ({ raw: compactSearch(await callSlug("SLACK_SEARCH_MESSAGES", { query, count: 15 })) }),
          slackReadThread: async ({ channel, ts }) => ({
            raw: compactThread(await callSlug("SLACK_FETCH_MESSAGE_THREAD_FROM_A_CONVERSATION", { channel, ts, limit: 200 })),
            ref: `https://wint-wealth.slack.com/archives/${channel}/p${ts.replace(".", "")}`,
          }),
          kbSearch: async ({ query }) => ({ raw: await callSlug("CUSTOM_CX_QA_OPS_SEARCH_KB", { query }) }),
        };

        // Until something has been read, everything typed is tried again; after that only what is new.
        const readBefore = prior.some((p) => p.status === "ok");
        const typedValues = new Set(Object.values(parseIdentifiers(text).values));
        const toRead = readBefore
          ? added.map((a) => a.handle)
          : Object.keys(handles).filter((h) => typedValues.has(handles[h]));

        const writes: Promise<unknown>[] = [];
        const result = await runHarnessTurn({
          input: isResult ? `Result of the database check:\n${masked}` : masked,
          history,
          handles,
          toRead,
          evidenceContext: evidenceRows.map((e) => `[${e.kind}] ${e.title}${e.ref ? ` ${e.ref}` : ""}\n${e.body}`).join("\n\n"),
          skipFetch: isResult || (readBefore && !added.length),
          prior,
          sqlTemplates: templates.map((t) => (t.risk === "read" ? `### ${t.key}: ${t.title}\n${t.sql}` : `### ${t.key}: ${t.title} (changes data: name it in a next step, never as a dataCheck)`)).join("\n\n"),
          sessionKey: `rca-${sessionId}`,
          executors,
          complete: (c) => streamCompletion({ ...c, sessionKey: `rca-${sessionId}`, signal: req.signal }),
          onEvent: send,
          onRead: (e) => {
            writes.push(pool.query(
              `insert into rca_messages (session_id, role, body, tool_name, tool_status, source_ref, metadata) values ($1, 'tool', $2, $3, $4, $5, $6)`,
              [
                sessionId, (e.error ?? e.queryPreview).slice(0, 1_500), e.tool, e.status, e.ref ?? null,
                JSON.stringify({ label: e.label, queryPreview: e.queryPreview, error: e.error, result: e.text, customer: e.customer, contacts: e.contacts }),
              ],
            ).catch((err: unknown) => console.warn("RCA source not saved:", err)));
          },
        });

        await Promise.all(writes);
        await saveSessionHandles(sessionId, result.handles);

        if (result.summary) {
          const { summary } = result;
          const caseId = await saveCase(sessionId, summary);
          const found = buildFound(
            summary.whatHappened.map((h) => ({ ref: h.ref, note: h.what })),
            { contacts: [typed, ...typedBefore].flatMap((t) => t.contacts), refs: [typed, ...typedBefore].flatMap((t) => t.refs) },
            [...prior, ...result.evidence.map((e) => ({ ...e, ref: e.ref ?? null }))],
          );
          // Saved with handles; the real values are filled in only on the way to the signed-in TL.
          await pool.query(
            `insert into rca_messages (session_id, role, body, metadata) values ($1, 'agent', $2, $3)`,
            [sessionId, summaryText(summary), JSON.stringify({ kind: "rca_summary", caseId, summary, found })],
          );
          send({ type: "summary", caseId, summary: showSummary(summary, result.handles), found: revealFound(found, result.handles) });
        } else {
          await pool.query(
            `insert into rca_messages (session_id, role, body, metadata) values ($1, 'agent', $2, $3)`,
            [sessionId, result.text.slice(0, 8_000), JSON.stringify({ kind: "text", citations: result.citations })],
          );
          send({ type: "agent", body: result.text, citations: result.citations });
        }
        send({ type: "done", sessionId });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        console.warn("RCA harness error:", message);
        send({ type: "error", message: `The analysis stopped: ${message}` });
      } finally {
        clearInterval(heartbeat);
        try { controller.close(); } catch { /* already closed */ }
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" },
  });
}
