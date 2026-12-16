// POST /api/rca/chat: runs one root cause analysis and streams what the agent does. Body: { sessionId?: number, text: string }.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { pool } from "@/core/db";
import { runAgent, type ModelMessage } from "@/modules/rca/agent";
import { when } from "@/modules/rca/dates";
import { complete } from "@/modules/rca/llm";
import { caseKey, identifierHint, parseIdentifiers } from "@/modules/rca/identifiers";
import { maskText } from "@/modules/rca/mask";
import { BREAK_POINT_LABEL, CAUSE_LABEL, PATTERN_LABEL } from "@/modules/rca/framework";
import { SYSTEM_PROMPT } from "@/modules/rca/prompt";
import { substituteHandles } from "@/modules/rca/sources/handles";
import { readTools, runSourceTool, type SourceTool } from "@/modules/rca/sources/live";
import { listEvidence, listMessages } from "@/modules/rca/queries";
import { normaliseTree, validateTree, type TreeNode } from "@/modules/rca/tree";
import type { Draft } from "@/modules/rca/draft";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** The tool list the model is given: the name, one line of what it does, and what it needs. */
function toolList(tools: SourceTool[]) {
  return tools.map((t) => {
    const required = (t.schema as { required?: string[] } | undefined)?.required;
    return `- ${t.name}: ${t.description.split("\n")[0].slice(0, 300)}${required?.length ? ` (needs: ${required.join(", ")})` : ""}`;
  }).join("\n");
}

/** The chat session this analysis belongs to: the one it was sent from, or a new one. */
async function openSession(sessionId: number | undefined, name: string, title: string): Promise<number> {
  if (sessionId) {
    const r = await pool.query(`select id from rca_sessions where id = $1 and name = $2`, [sessionId, name]);
    if (r.rowCount) return sessionId;
  }
  const r = await pool.query(`insert into rca_sessions (name, title) values ($1, $2) returning id`, [name, title]);
  return (r.rows[0] as { id: number }).id;
}

/** The chat so far, so a correction in the second message is read against the first answer. */
const historyOf = async (sessionId: number): Promise<ModelMessage[]> => {
  const prior = await listMessages(sessionId);
  return prior
    .filter((m) => (m.role === "tl" || m.role === "agent") && m.body.trim())
    .slice(-8)
    .map((m) => ({
      role: m.role === "tl" ? ("user" as const) : ("assistant" as const),
      content: m.body.slice(0, 2_000),
    }));
};

/** Writes the draft as the record for this case, so the TL can correct and confirm it. */
async function saveDraft(sessionId: number, draft: Draft, key: string, tree: TreeNode | null) {
  const r = await pool.query(
    `insert into rca_cases (session_id, case_key, journey, problem, expected, actual, break_point, break_reason, cause,
        escalation_trigger, action, action_owner, action_due, outcome, confidence, confidence_reason, pattern_tags,
        timeline, tree, sources)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) returning id`,
    [sessionId, key, draft.journey, draft.problem, draft.expected, draft.actual, draft.breakPoint, draft.breakReason,
      draft.cause, draft.escalationTrigger, draft.action, draft.actionOwner, draft.actionDue ?? null, draft.outcome,
      draft.confidence, draft.confidenceReason, draft.patternTags,
      JSON.stringify(draft.timeline), JSON.stringify(tree ?? {}), JSON.stringify(draft.sources)],
  );
  await pool.query(`update rca_sessions set status = 'draft', updated_at = now() where id = $1`, [sessionId]);
  return (r.rows[0] as { id: number }).id;
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });

  let body: { sessionId?: number; text?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Body is not valid JSON." }, { status: 400 }); }
  const text = String(body.text ?? "").trim().slice(0, 2_000);
  if (!text) return NextResponse.json({ error: "Type a phone number, a Robylon chat link or a Slack thread link." }, { status: 400 });

  const identifiers = parseIdentifiers(text);
  const rcaSessionId = await openSession(body.sessionId, session.name, caseKey(text));

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      try {
        const history = await historyOf(rcaSessionId);
        await pool.query(`insert into rca_messages (session_id, role, body) values ($1, 'tl', $2)`, [rcaSessionId, text]);
        send({ type: "tl", body: text });

        const { tools, sessionId } = await readTools();
        if (!tools.length) {
          send({ type: "error", message: "No read tools are available. Check the Composio connection on Admin." });
          controller.close();
          return;
        }

        const system = `${SYSTEM_PROMPT}\n\nTools you can call:\n${toolList(tools)}`;
        const evidence = await listEvidence(rcaSessionId);
        const evidenceText = evidence
          .map((e) => `[${e.kind}] ${e.title}${e.ref ? ` ${e.ref}` : ""}\n${e.body}`)
          .join("\n\n");
        const input = [
          text,
          "",
          `Identifiers: ${identifierHint(identifiers.ids)}.`,
          evidenceText ? `\n\nEvidence the TL attached (it is already masked):\n${evidenceText}` : "",
        ].join("\n");

        // The handles the model can use. They grow: the customer's mobile and email come out of the
        // transcript, so the model can search by them later without ever seeing the value.
        const values: Record<string, string> = { ...identifiers.values };
        let used = identifiers.ids.length;

        const run = await runAgent(input, system, complete, async (call) => {
          const tool = tools.find((t) => t.name === call.tool);
          if (!tool) return { tool: call.tool, status: "error" as const, text: "", error: "That tool is not available." };
          try {
            const raw = await runSourceTool(tool, substituteHandles(call.args, values), sessionId);
            const found = parseIdentifiers(raw, used);
            const extra: string[] = [];
            for (const id of found.ids) {
              if (values[id.handle] === undefined) {
                values[id.handle] = found.values[id.handle];
                extra.push(`${id.handle} = ${id.kind}`);
              }
            }
            used += found.ids.length;
            const masked = maskText(raw);
            const note = extra.length ? `\n\nMore identifiers are available now - use these handles in the next call: ${extra.join(", ")}` : "";
            return { tool: call.tool, status: masked.text.trim() ? ("ok" as const) : ("empty" as const), text: masked.text + note };
          } catch (e) {
            return { tool: call.tool, status: "error" as const, text: "", error: e instanceof Error ? e.message : String(e) };
          }
        }, 6, (result) => {
          send({ type: "tool", tool: result.tool, status: result.status, error: result.error ?? null });
          void pool.query(
            `insert into rca_messages (session_id, role, body, tool_name, tool_status) values ($1,'tool',$2,$3,$4)`,
            [rcaSessionId, (result.text || result.error || "").slice(0, 4_000), result.tool, result.status],
          );
        }, history);

        if (run.draft) {
          const tree = normaliseTree(run.draft.tree as unknown as TreeNode, run.draft.cause);
          const check = validateTree(tree);
          if (!check.ok) {
            console.warn("RCA: the tree could not be read:", check.error);
            await pool.query(`insert into rca_messages (session_id, role, body) values ($1,'agent',$2)`, [rcaSessionId, `The tree could not be read: ${check.error}`]);
            send({ type: "error", message: "The agent drew a tree I could not read. Ask it again, or attach what it missed." });
            send({ type: "done", sessionId: rcaSessionId });
            return;
          }
          const caseId = await saveDraft(rcaSessionId, run.draft, caseKey(text), tree);
          // The agent says what it did and what it found, in its own words, before the record appears.
          const summary = [
            `Read ${run.calls.length} source${run.calls.length === 1 ? "" : "s"}. ${run.draft.problem}`,
            `It broke at ${BREAK_POINT_LABEL[run.draft.breakPoint as keyof typeof BREAK_POINT_LABEL] ?? run.draft.breakPoint}. ${run.draft.breakReason} The cause is ${(CAUSE_LABEL[run.draft.cause as keyof typeof CAUSE_LABEL] ?? run.draft.cause).toLowerCase()}.`,
            [
              run.draft.escalationTrigger ? `What made it escalate: ${run.draft.escalationTrigger}` : "",
              run.draft.patternTags.length
                ? `It repeats a known pattern: ${run.draft.patternTags.map((p) => PATTERN_LABEL[p as keyof typeof PATTERN_LABEL] ?? p).join(", ")}.`
                : "",
              run.draft.confidence === "low" ? "The record does not settle the cause, so I left it open for you." : "",
            ].filter(Boolean).join(" "),
          ].filter(Boolean).join("\n\n");
          const said = maskText(summary).text;
          await pool.query(`insert into rca_messages (session_id, role, body) values ($1,'agent',$2)`, [rcaSessionId, said]);
          send({
            type: "agent",
            body: said,
            timeline: run.draft.timeline.map((t) => ({
              at: when(t.at), source: t.source, ref: t.ref, what: maskText(t.what).text,
            })),
            action: {
              what: maskText(run.draft.action).text,
              owner: run.draft.actionOwner,
              due: run.draft.actionDue,
            },
          });
          send({ type: "draft", caseId, draft: { ...run.draft, tree } });
        } else {
          const said = run.answer?.trim() ?? "";
          await pool.query(`insert into rca_messages (session_id, role, body) values ($1,'agent',$2)`, [rcaSessionId, said.slice(0, 4_000)]);
          if (said && !said.startsWith("{")) {
            // The agent answered in words rather than writing a record: that is a turn of the chat, not a failure.
            send({ type: "agent", body: maskText(said.slice(0, 2_000)).text });
          } else {
            console.warn("RCA: the agent did not write a record:", run.error, run.answer.slice(0, 400));
            send({ type: "error", message: "The agent read the sources but did not write a record. Ask it again with the same details." });
          }
        }
        send({ type: "done", sessionId: rcaSessionId });
      } catch (e) {
        console.warn("RCA: the run failed:", e);
        send({ type: "error", message: `The analysis stopped: ${e instanceof Error ? e.message : String(e)}` });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" },
  });
}
