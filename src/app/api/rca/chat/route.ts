// POST /api/rca/chat: runs one conversational RCA turn (hy4-flash fetch -> deepseek-v4.1-flash analyst) and streams SSE events.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { pool } from "@/core/db";
import { getTemplates } from "@/modules/sql/queries";
import { when } from "@/modules/rca/dates";
import { buildFound, revealFound, typedIn } from "@/modules/rca/found";
import { runHarnessTurn, type FetchExecutors, type PromptCardPayload, type RcaPublishedPayload } from "@/modules/rca/harness";
import { caseKey, mergeIdentifiers } from "@/modules/rca/identifiers";
import { maskText } from "@/modules/rca/mask";
import { streamCompletion, type ChatMessage } from "@/modules/rca/llm";
import {
  getSessionHandles, listEvidence, listMessages, listPriorSources, listTyped, saveSessionHandles,
} from "@/modules/rca/queries";
import { createComposioRunner } from "@/modules/rca/sources/live";
import { createRobylonGateway } from "@/modules/rca/sources/robylon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function openSession(sessionId: number | undefined, name: string, title: string): Promise<number> {
  if (sessionId) {
    const r = await pool.query(`select id from rca_sessions where id = $1 and name = $2`, [sessionId, name]);
    if (r.rowCount) return sessionId;
  }
  const r = await pool.query(`insert into rca_sessions (name, title) values ($1, $2) returning id`, [name, title || "New RCA"]);
  return (r.rows[0] as { id: number }).id;
}

// What was said, not what was read: sources are passed separately, so they cannot push the chat out of the window.
async function buildHistory(sessionId: number): Promise<ChatMessage[]> {
  const prior = await listMessages(sessionId);
  return prior
    .filter((m) => (m.role === "tl" || m.role === "agent") && m.body.trim())
    .slice(-10)
    .map((m) => {
      const card = m.metadata.card as PromptCardPayload | undefined;
      const body = card?.kind === "ask_tl"
        ? `Asked: ${card.question}\nHypothesis: ${card.hypothesis}\nOptions: ${card.options.join(" | ")}`
        : card?.kind === "propose_sql"
          ? `Asked the TL to run "${card.title}":\n${card.sql}`
          : m.body;
      return { role: m.role === "tl" ? "user" as const : "assistant" as const, content: body.slice(0, 2_500) };
    });
}

async function upsertCase(sessionId: number, pub: RcaPublishedPayload): Promise<number> {
  const s = await pool.query(`select active_case_id as "activeCaseId" from rca_sessions where id = $1`, [sessionId]);
  const existingId = (s.rows[0] as { activeCaseId?: number | null } | undefined)?.activeCaseId ?? null;
  const d = pub.draft;

  if (existingId) {
    await pool.query(
      `update rca_cases
          set journey = $1, problem = $2, expected = $3, actual = $4,
              break_point = $5, break_reason = $6, cause = $7, escalation_trigger = $8,
              action = $9, action_owner = $10, action_due = $11, outcome = $12,
              confidence = $13, confidence_reason = $14, pattern_tags = $15,
              timeline = $16, tree = $17, sources = $18, writeup = $19, graph = $20, updated_at = now()
        where id = $21`,
      [
        d.journey, d.problem, d.expected, d.actual,
        d.breakPoint, d.breakReason, d.cause, d.escalationTrigger,
        d.action, d.actionOwner, d.actionDue ?? null, d.outcome,
        pub.confidence, pub.confidenceReason, d.patternTags,
        JSON.stringify(d.timeline), JSON.stringify(pub.tree ?? {}), JSON.stringify(d.sources),
        pub.writeup, JSON.stringify(pub.graph), existingId,
      ],
    );
    await pool.query(`update rca_sessions set status = 'draft', confidence = $1, updated_at = now() where id = $2`, [pub.confidence, sessionId]);
    return existingId;
  }

  const r = await pool.query(
    `insert into rca_cases (session_id, case_key, journey, problem, expected, actual, break_point, break_reason, cause,
        escalation_trigger, action, action_owner, action_due, outcome, confidence, confidence_reason, pattern_tags,
        timeline, tree, sources, writeup, graph)
     values ($1,(select title from rca_sessions where id = $1),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) returning id`,
    [
      sessionId, d.journey, d.problem, d.expected, d.actual, d.breakPoint, d.breakReason,
      d.cause, d.escalationTrigger, d.action, d.actionOwner, d.actionDue ?? null, d.outcome,
      pub.confidence, pub.confidenceReason, d.patternTags,
      JSON.stringify(d.timeline), JSON.stringify(pub.tree ?? {}), JSON.stringify(d.sources),
      pub.writeup, JSON.stringify(pub.graph),
    ],
  );
  const caseId = (r.rows[0] as { id: number }).id;
  await pool.query(
    `update rca_sessions set status = 'draft', confidence = $1, active_case_id = $2, updated_at = now() where id = $3`,
    [pub.confidence, caseId, sessionId],
  );
  return caseId;
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });

  let body: {
    sessionId?: number;
    text?: string;
    answer?: { kind: "option" | "sql_result" | "free" | "conclude"; body: string };
  };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Body is not valid JSON." }, { status: 400 }); }

  const rawText = String(body.answer?.body ?? body.text ?? "").trim().slice(0, 6_000);
  if (!rawText) return NextResponse.json({ error: "Describe the issue, or share a phone number, Robylon link, or Slack thread." }, { status: 400 });

  const rcaSessionId = await openSession(body.sessionId, session.name, caseKey(rawText));
  const maskedUserDisplay = maskText(rawText).text;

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
        send({ type: "session", sessionId: rcaSessionId });

        const [history, prior, typedBefore, existingHandles, evidenceRows, sqlTplResult] = await Promise.all([
          buildHistory(rcaSessionId),
          listPriorSources(rcaSessionId),
          listTyped(rcaSessionId),
          getSessionHandles(rcaSessionId),
          listEvidence(rcaSessionId),
          getTemplates().catch(() => ({ templates: [], problems: [] })),
        ]);

        const mergedInput = mergeIdentifiers(existingHandles, rawText);
        if (Object.keys(mergedInput.values).length) {
          await saveSessionHandles(rcaSessionId, mergedInput.values);
        }

        const typed = typedIn(rawText, mergedInput.values);
        await pool.query(
          `insert into rca_messages (session_id, role, body, metadata) values ($1, 'tl', $2, $3)`,
          [rcaSessionId, maskedUserDisplay, JSON.stringify({ answerKind: body.answer?.kind ?? "free", typed })],
        );
        send({ type: "tl", body: maskedUserDisplay });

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
          robylonSearch: async ({ query, limit }) => {
            const r = await robylon.searchConversations({ query, limit });
            return { raw: r.raw };
          },
          slackSearch: async ({ query, channel, count }) => {
            const raw = await callSlug("SLACK_SEARCH_MESSAGES", {
              query: channel ? `${query} in:${channel}` : query,
              count: Math.min(count ?? 15, 25),
            });
            return { raw };
          },
          slackReadThread: async ({ channel, ts }) => {
            const raw = await callSlug("SLACK_FETCH_MESSAGE_THREAD_FROM_A_CONVERSATION", { channel, ts });
            return { raw, ref: `https://wint-wealth.slack.com/archives/${channel}/p${ts.replace(".", "")}` };
          },
          kbSearch: async ({ query }) => ({ raw: await callSlug("CUSTOM_CX_QA_OPS_SEARCH_KB", { query }) }),
          kbGetGapTopic: async ({ topic }) => ({ raw: await callSlug("CUSTOM_CX_QA_OPS_GET_GAP_TOPIC", { topic }) }),
          kbListOpenIssues: async () => ({ raw: await callSlug("CUSTOM_CX_QA_OPS_LIST_OPEN_AGENT_ISSUES", {}) }),
          listSqlTemplates: async ({ search }) => {
            const q = (search ?? "").toLowerCase().trim();
            const list = sqlTplResult.templates
              .filter((t) => !q || `${t.key} ${t.title} ${t.description} ${t.category}`.toLowerCase().includes(q))
              .slice(0, 12)
              .map((t) => ({ key: t.key, title: t.title, category: t.category, risk: t.risk, params: t.params.map((p) => p.key), sql: t.sql }));
            return JSON.stringify(list);
          },
        };

        const evidenceText = evidenceRows
          .map((e) => `[${e.kind}] ${e.title}${e.ref ? ` ${e.ref}` : ""}\n${e.body}`)
          .join("\n\n");

        // A follow-up with nothing new to look up goes straight to the analyst, which can still ask for a fetch.
        const skipInitialFetch = body.answer?.kind === "conclude" ||
          (mergedInput.added.length === 0 && prior.length > 0 && history.some((m) => m.role === "assistant"));

        const toolIds = new Map<string, string>();
        const writes: Promise<unknown>[] = [];
        const result = await runHarnessTurn({
          input: maskedUserDisplay,
          history,
          handles: mergedInput.values,
          evidenceContext: evidenceText || undefined,
          skipInitialFetch,
          prefetchHandles: mergedInput.added.map((a) => a.handle),
          prior,
          forceAllowConclude: body.answer?.kind === "conclude",
          sessionKey: `rca-${rcaSessionId}`,
          executors,
          complete: (cOpts) => streamCompletion({ ...cOpts, sessionKey: `rca-${rcaSessionId}`, signal: req.signal }),
          onEvent: (ev) => {
            // The source text stays on the server.
            send(ev.type === "tool_done" ? { ...ev, text: undefined, customer: undefined, contacts: undefined } : ev);
            if (ev.type === "tool_start") toolIds.set(ev.id, ev.queryPreview);
            if (ev.type === "tool_done") {
              const preview = toolIds.get(ev.id) ?? ev.label;
              writes.push(pool.query(
                `insert into rca_messages (session_id, role, body, tool_name, tool_status, source_ref, metadata)
                 values ($1, 'tool', $2, $3, $4, $5, $6)`,
                [
                  rcaSessionId,
                  ev.error ? ev.error.slice(0, 1_500) : preview,
                  ev.tool,
                  ev.status,
                  ev.ref ?? null,
                  JSON.stringify({ label: ev.label, queryPreview: preview, error: ev.error, result: ev.text?.slice(0, 8_000), customer: ev.customer, contacts: ev.contacts }),
                ],
              ).catch((e: unknown) => console.warn("RCA tool row not saved:", e)));
            }
          },
        });

        await Promise.all(writes);

        if (Object.keys(result.handles).length > Object.keys(mergedInput.values).length) {
          await saveSessionHandles(rcaSessionId, result.handles);
        }

        if (result.published) {
          const caseId = await upsertCase(rcaSessionId, result.published);
          const timeline = result.published.draft.timeline.map((t) => ({
            at: when(t.at),
            source: t.source,
            ref: t.ref,
            what: maskText(t.what).text,
          }));
          const found = buildFound(
            [
              ...timeline.map((t) => ({ ref: t.ref, note: t.what })),
              ...result.published.graph.nodes.map((n) => ({ ref: n.ref ?? "", note: maskText(n.title).text })),
            ],
            {
              contacts: [typed, ...typedBefore].flatMap((t) => t.contacts),
              refs: [typed, ...typedBefore].flatMap((t) => t.refs),
            },
            [...prior.map((p) => ({ ...p, tool: p.tool ?? "" })), ...result.evidence.map((e) => ({ ...e, ref: e.ref ?? null }))],
          );
          const payload = {
            caseId,
            confidence: result.published.confidence,
            confidenceReason: result.published.confidenceReason,
            writeup: result.published.writeup,
            draft: { ...result.published.draft, tree: result.published.tree },
            graph: result.published.graph,
            timeline,
          };
          await pool.query(
            `insert into rca_messages (session_id, role, body, metadata) values ($1, 'agent', $2, $3)`,
            [rcaSessionId, result.published.writeup.slice(0, 12_000), JSON.stringify({ kind: "rca_published", ...payload, found })],
          );
          send({ type: "rca_saved", ...payload, found: revealFound(found, result.handles) });
        } else if (result.promptCard) {
          // Store only masked/handle SQL in DB; live SSE already delivered displaySql.
          const storedCard = result.promptCard.kind === "propose_sql"
            ? { ...result.promptCard, displaySql: result.promptCard.sql }
            : result.promptCard;
          await pool.query(
            `insert into rca_messages (session_id, role, body, metadata) values ($1, 'agent', $2, $3)`,
            [rcaSessionId, result.text.slice(0, 4_000), JSON.stringify({ kind: "prompt_card", card: storedCard })],
          );
        } else {
          await pool.query(
            `insert into rca_messages (session_id, role, body, metadata) values ($1, 'agent', $2, $3)`,
            [rcaSessionId, result.text.slice(0, 8_000), JSON.stringify({ kind: "text" })],
          );
          send({ type: "agent", body: result.text });
        }

        send({ type: "done", sessionId: rcaSessionId });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        console.warn("RCA harness error:", message);
        send({ type: "error", message: `The analysis stopped: ${message}` });
      } finally {
        clearInterval(heartbeat);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" },
  });
}
