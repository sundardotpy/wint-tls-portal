// Minimal two-model RCA harness:
// - Stage 1 (fetch / hy4-flash): parallel read-only tool calling across Robylon, Slack, CX QA Ops KB, and SQL templates.
// - Stage 2 (analyst / deepseek-v4.1-flash, medium thinking): skill orchestration (interview-me, wint-sql-queries,
//   cx-rca-playbook), confidence gating, structured write-up framing, and interactive node-of-cards generation.

import { parseDraft, type Draft } from "./draft";
import { sourceContacts, type Contact } from "./found";
import { BREAK_POINTS, CAUSES, JOURNEYS, OUTCOMES, PATTERNS } from "./framework";
import { BADGE_TONES, EDGE_TONES, NODE_KINDS, ROW_TONES, RcaGraphSchema, normaliseGraph, type RcaGraph } from "./graph";
import { hintFromValues, mergeIdentifiers, type IdHandle } from "./identifiers";
import { streamCompletion, type ChatMessage, type LlmRole, type StreamResult, type ToolCallOut, type ToolSpec } from "./llm";
import { maskText } from "./mask";
import { SKILL_NAMES, loadSkill } from "./skills";
import { substituteHandles } from "./sources/handles";
import { normaliseTree, validateTree, type TreeNode } from "./tree";

export type EvidenceRecord = {
  tool: string;
  label: string;
  queryPreview: string;
  status: "ok" | "empty" | "error";
  text: string;
  ref?: string;
  error?: string;
  /** Customer name and contact handles seen in this source, for the TL's screen only. */
  customer?: string;
  contacts?: Contact[];
};

export type AskTlCardPayload = {
  kind: "ask_tl";
  question: string;
  hypothesis: string;
  options: string[];
  allowFreeText: boolean;
  allowEvidence: boolean;
};

export type SqlCardPayload = {
  kind: "propose_sql";
  title: string;
  reason: string;
  sql: string;
  displaySql: string;
  guessedColumns: string[];
  templateKey?: string;
};

export type PromptCardPayload = AskTlCardPayload | SqlCardPayload;

export type RcaPublishedPayload = {
  confidence: "high" | "medium" | "low";
  confidenceReason: string;
  writeup: string;
  draft: Draft;
  tree: TreeNode | null;
  graph: RcaGraph;
};

export type HarnessEvent =
  | { type: "phase"; phase: string }
  | { type: "tool_start"; id: string; tool: string; label: string; queryPreview: string }
  | { type: "tool_done"; id: string; tool: string; label: string; status: "ok" | "empty" | "error"; ref?: string; error?: string; text?: string; customer?: string; contacts?: Contact[] }
  | { type: "text_delta"; delta: string }
  | { type: "prompt_card"; card: PromptCardPayload }
  | { type: "rca_published"; result: RcaPublishedPayload };

/** A source read on an earlier turn of this chat, so follow-ups still have the evidence. */
export type PriorSource = {
  label: string;
  queryPreview: string;
  status: "ok" | "empty" | "error";
  ref: string | null;
  text: string;
  customer?: string | null;
  contacts?: Contact[] | null;
};

export type FetchExecutors = {
  robylonSearch: (args: { query: string; limit?: number }) => Promise<{ raw: string; ref?: string }>;
  robylonGet: (args: { ticketId: string }) => Promise<{ raw: string; ref?: string; customer?: string }>;
  slackSearch: (args: { query: string; channel?: string; count?: number }) => Promise<{ raw: string; ref?: string }>;
  slackReadThread: (args: { channel: string; ts: string }) => Promise<{ raw: string; ref?: string }>;
  kbSearch: (args: { query: string }) => Promise<{ raw: string; ref?: string }>;
  kbGetGapTopic: (args: { topic: string }) => Promise<{ raw: string; ref?: string }>;
  kbListOpenIssues: () => Promise<{ raw: string; ref?: string }>;
  listSqlTemplates: (args: { search?: string }) => Promise<string>;
};

export type HarnessCompleteFn = (opts: {
  role: LlmRole;
  messages: ChatMessage[];
  tools?: ToolSpec[];
  onTextDelta?: (delta: string) => void;
  onToolName?: (name: string) => void;
}) => Promise<StreamResult>;

const FETCH_TOOLS: ToolSpec[] = [
  {
    type: "function",
    function: {
      name: "robylon_get_chat",
      description: "Fetch a full Robylon conversation transcript by ticket ID (numeric short ID or UUID).",
      parameters: { type: "object", properties: { ticketId: { type: "string" } }, required: ["ticketId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "robylon_search_chats",
      description: "Search a customer's current and previous Robylon conversations by handle (e.g. {{primary}}), phone, email, or keyword.",
      parameters: { type: "object", properties: { query: { type: "string" }, limit: { type: "number" } }, required: ["query"] },
    },
  },
  {
    type: "function",
    function: {
      name: "slack_search",
      description: "Search Slack messages across CX channels by handle ({{primary}}), PAN handle, bond ISIN, or ticket/order ID.",
      parameters: {
        type: "object",
        properties: { query: { type: "string" }, channel: { type: "string", description: "Optional channel ID or name" }, count: { type: "number" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "slack_read_thread",
      description: "Read a Slack thread and all its replies given channel ID (e.g. C04GPTW0H1S) and dotted timestamp ts (e.g. 1797415128.426029).",
      parameters: { type: "object", properties: { channel: { type: "string" }, ts: { type: "string" } }, required: ["channel", "ts"] },
    },
  },
  {
    type: "function",
    function: {
      name: "kb_search",
      description: "Search the CX QA Ops Knowledge Base for expected policy, SOP, or product behavior.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    },
  },
  {
    type: "function",
    function: {
      name: "kb_get_gap_topic",
      description: "Check CX QA Ops prior QA gap history on a topic or journey.",
      parameters: { type: "object", properties: { topic: { type: "string" } }, required: ["topic"] },
    },
  },
  {
    type: "function",
    function: {
      name: "kb_list_open_agent_issues",
      description: "List open agent/KB issues waiting in CX QA Ops.",
      parameters: { type: "object", properties: {} },
    },
  },
];

const str = { type: "string" };
const oneOf = (values: readonly string[]) => ({ type: "string", enum: values });
const list = (items: unknown) => ({ type: "array", items });
const obj = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({ type: "object", properties, required });

// Real schemas, so the model gets the shape right first time: a failed publish means writing it all again.
// The tree and source list are not asked for; the graph shows the chain and the server knows what it read.
const DRAFT_PARAMS = obj({
  journey: oneOf(JOURNEYS), problem: str, expected: str, actual: str, breakPoint: oneOf(BREAK_POINTS), breakReason: str,
  cause: oneOf(CAUSES), escalationTrigger: str, action: str, actionOwner: str,
  actionDue: { type: "string", description: "YYYY-MM-DD, or empty" }, outcome: oneOf(OUTCOMES), patternTags: list(oneOf(PATTERNS)),
  timeline: list(obj({ at: str, source: oneOf(["robylon", "slack", "kb", "tl", "system"]), ref: str, what: str })),
});

const GRAPH_PARAMS = obj({
  nodes: list(obj({
    id: str, column: { type: "integer" }, kind: oneOf(NODE_KINDS), typeLabel: str, title: str,
    badge: obj({ label: str, tone: oneOf(BADGE_TONES) }), owner: str, ref: str,
    rows: list(obj({ id: str, label: str, value: str, tone: oneOf(ROW_TONES) }, ["id", "label", "value"])),
  }, ["id", "column", "kind", "typeLabel", "title", "rows"])),
  edges: list(obj({ id: str, fromNode: str, toNode: str, tone: oneOf(EDGE_TONES) }, ["id", "fromNode", "toNode"])),
});

const ANALYST_TOOLS: ToolSpec[] = [
  {
    type: "function",
    function: {
      name: "sql_list_templates",
      description: "Inspect verified read/update templates in /sql before drafting a Postgres SELECT query.",
      parameters: { type: "object", properties: { search: { type: "string" } } },
    },
  },
  {
    type: "function",
    function: {
      name: "request_fetch",
      description: "Ask the fast data-fetcher (hy4-flash) to run a targeted follow-up search across Robylon, Slack, or CX QA Ops KB.",
      parameters: { type: "object", properties: { focus: { type: "string" }, hints: { type: "string" } }, required: ["focus"] },
    },
  },
  {
    type: "function",
    function: {
      name: "ask_tl",
      description: "Pause and ask the TL ONE focused question with clickable quick-reply options and your hypothesis (interview-me style).",
      parameters: {
        type: "object",
        properties: {
          question: { type: "string" },
          hypothesis: { type: "string", description: "Your best guess and why" },
          options: { type: "array", items: { type: "string" }, description: "2-4 crisp clickable choices" },
          allowFreeText: { type: "boolean" },
          allowEvidence: { type: "boolean" },
        },
        required: ["question", "hypothesis", "options"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_sql",
      description: "Pause and give the TL a read-only Postgres SELECT query to run in Metabase (using '{{primary}}' etc. for PII handles) and paste the result back.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          reason: { type: "string" },
          sql: { type: "string" },
          guessedColumns: { type: "array", items: { type: "string" } },
          templateKey: { type: "string" },
        },
        required: ["title", "reason", "sql"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "publish_rca",
      description: "Publish the final RCA write-up, structured draft record, and interactive node-of-cards graph once confidence is sufficient.",
      parameters: {
        type: "object",
        properties: {
          confidence: { type: "string", enum: ["high", "medium", "low"] },
          confidenceReason: { type: "string" },
          writeup: { type: "string", description: "Markdown, about 120 words and never over 150: verdict (2-3 lines), key gaps (max 5 bullets), next action (max 2 bullets). No tables, no source list; the timeline and map already show those." },
          draft: DRAFT_PARAMS,
          graph: { ...GRAPH_PARAMS, description: "Node-of-cards map across columns 0..4: at most 6 cards, 3 short rows each." },
        },
        required: ["confidence", "confidenceReason", "writeup", "draft", "graph"],
      },
    },
  },
];

const FETCHER_SYSTEM = [
  "You are the fast CX evidence fetcher for Wint Wealth.",
  "Your ONLY job is to call read-only tools in parallel to gather evidence STRICTLY for the active case:",
  "(1) target Robylon chat transcript + this customer's prior conversations,",
  "(2) Slack threads that explicitly mention THIS case's ticket IDs, customer handles ({{primary}}, {{secondary_1}}), PAN/ISIN/order ID, or the exact Slack thread link given,",
  "(3) CX QA Ops Knowledge Base context for the specific product/process.",
  "STRICT CASE-ANCHOR RULES:",
  "- NEVER run generic topical Slack searches (like 'ticket hygiene', 'security review', 'unauthorized access', 'suspicious caller', 'SEBI', 'freeze', 'data privacy') without a case-specific ticket ID or customer handle.",
  "- NEVER call slack_read_thread on a thread unless its snippet/link clearly belongs to THIS case's ticket, customer, or thread.",
  "- Use identifier handles ({{primary}}, {{secondary_1}}) in arguments for PII — the server substitutes real values.",
  "- Make every call you can in your first reply. One slack_search per identifier with no channel already covers every channel; never repeat a search per channel.",
  "When you have the case-specific sources (or confirmed they are empty), reply with just: done. The analyst reads the raw results, so do not summarise.",
].join("\n");

const ANALYST_SYSTEM = [
  "You are the CX Root Cause Analyst for Wint Wealth.",
  "You receive masked evidence gathered from Robylon, Slack, CX QA Ops KB, and TL inputs.",
  "Your skills are included below: follow `cx-rca-playbook`, use `wint-tools-context` when asking the TL to check Finder / Mixpanel / CleverTap, `interview-me` for gaps, and `wint-sql-queries` + `sql_list_templates` for Metabase DB lookups.",
  "Controlled answers, case-anchoring & confidence gate:",
  "- Always check the Current time (IST) provided in context: if an agent scheduled a callback for 'tomorrow morning' tonight, it is pending/upcoming, NOT overdue or missed.",
  "- Robylon internal notes are withheld by security policy: if Slack or Robylon mentions 'check internal note' or `withheld_internal_notes > 0`, ask the TL to paste that internal note (or Finder calculation) via `ask_tl` instead of guessing what it says.",
  "- Stay 100% anchored to the active case. Verify every Slack thread or Robylon ticket you cite actually matches this case's ticket ID, thread, or customer handle — discard any unrelated thread from another customer. Never mention a discarded source, its ticket or its customer anywhere (reply, record, confidence reason), not even to say it was unrelated.",
  "- Never guess or fill gaps from memory. Every claim must cite a source.",
  "- Keep every response, question, and write-up crisp and scannable: lead with the bottom line, use short bullets (max 5), and avoid long paragraphs. In `ask_tl`, keep `question` to 1 short sentence and `hypothesis` to 1-2 short lines.",
  "- If the TL already answered your `ask_tl` question and no new ticket/handle was introduced, do NOT call `request_fetch` for generic Slack keywords — proceed to `publish_rca` (or `propose_sql` if DB state is needed).",
  "- If confidence is low because critical facts are missing (DB state, internal note, Finder export, missing context), do NOT call `publish_rca` yet: use `propose_sql` (for DB state) or `ask_tl` (one focused question with clickable options + hypothesis).",
  "- Only call `publish_rca` when confidence is medium/high OR the TL explicitly asked to conclude with current evidence.",
  "- Once an RCA is published, answer a follow-up question in plain text, in 1-4 lines, without calling publish_rca. Publish again only when the TL gives a new fact that changes the record, or asks for a rewrite.",
  "- Assess processes, not people: in every reply, follow-up answers included, say 'the agent', never an agent's name.",
  "- Read-only: never propose modifying external systems; reference `/sql` templates for fixes inside the final action.",
].join("\n");

function describeToolCall(name: string, args: Record<string, unknown>, handles: Record<string, string>): { label: string; preview: string } {
  const maskArg = (v: unknown) => {
    const s = String(v ?? "");
    for (const [h, real] of Object.entries(handles)) {
      if (s.includes(real)) return s.replaceAll(real, `{{${h}}}`);
    }
    return maskText(s).text;
  };
  switch (name) {
    case "robylon_get_chat":
      return { label: "Robylon", preview: `Reading chat #${String(args.ticketId ?? "").replace(/^#/, "")}` };
    case "robylon_search_chats":
      return { label: "Robylon", preview: `Searching chats & history for ${maskArg(args.query)}` };
    case "slack_search":
      return { label: "Slack", preview: `Searching ${args.channel ? `#${args.channel}` : "Slack"} for ${maskArg(args.query)}` };
    case "slack_read_thread":
      return { label: "Slack", preview: `Reading thread ${String(args.channel ?? "")} (${String(args.ts ?? "")})` };
    case "kb_search":
      return { label: "Knowledge base", preview: `Searching KB for "${String(args.query ?? "").slice(0, 60)}"` };
    case "kb_get_gap_topic":
      return { label: "Knowledge base", preview: `Checking QA gap topic "${String(args.topic ?? "").slice(0, 50)}"` };
    case "kb_list_open_agent_issues":
      return { label: "Knowledge base", preview: "Checking open agent issues" };
    case "sql_list_templates":
      return { label: "SQL templates", preview: `Checking /sql templates${args.search ? ` for "${String(args.search)}"` : ""}` };
    default:
      return { label: name, preview: name };
  }
}

function normaliseSourceRef(ref: string): string {
  const r = ref.trim();
  if (!r) return "";
  if (/^https?:\/\//i.test(r)) return r;
  const rob = r.match(/(?:robylon|#)?\s*(\d{5,8})/i);
  if (rob && /robylon|^#?\d{5,8}$/i.test(r)) return `https://app.robylon.ai/unified-inbox/share/${rob[1]}`;
  return "";
}

function formatSqlWithHandles(sql: string, handles: Record<string, string>): { ok: true; displaySql: string } | { ok: false; missing: string[] } {
  const used = [...new Set([...sql.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].map((m) => m[1]))];
  const missing = used.filter((h) => handles[h] === undefined);
  if (missing.length) return { ok: false, missing };
  let displaySql = sql;
  for (const [h, val] of Object.entries(handles)) {
    displaySql = displaySql.replace(new RegExp(`\\{\\{\\s*${h}\\s*\\}\\}`, "g"), val.replace(/'/g, "''"));
  }
  return { ok: true, displaySql };
}

export type HarnessResult = {
  evidence: EvidenceRecord[];
  handles: Record<string, string>;
  addedHandles: IdHandle[];
  text: string;
  promptCard?: PromptCardPayload;
  published?: RcaPublishedPayload;
};

/** Shares a character budget across sources, so a turn with many reads does not swamp the analyst. */
function sourceBlock(items: { title: string; status: string; text: string }[], budget: number): string {
  const per = Math.max(2_000, Math.min(14_000, Math.floor(budget / Math.max(items.length, 1))));
  return items.map((i) => `### ${i.title} — ${i.status}\n${i.text.slice(0, per)}`).join("\n\n");
}

const asBlockItem = (e: EvidenceRecord) => ({ title: `${e.label} (${e.queryPreview})`, status: e.status, text: e.error ? `Error: ${e.error}` : e.text });

export async function runHarnessTurn(opts: {
  input: string;
  history: ChatMessage[];
  handles: Record<string, string>;
  evidenceContext?: string;
  skipInitialFetch?: boolean;
  /** Handles to read before the fetcher runs; defaults to all of them. */
  prefetchHandles?: string[];
  prior?: PriorSource[];
  forceAllowConclude?: boolean;
  sessionKey: string;
  executors: FetchExecutors;
  complete?: HarnessCompleteFn;
  onEvent: (event: HarnessEvent) => void;
  maxFetchRounds?: number;
}): Promise<HarnessResult> {
  const completeFn: HarnessCompleteFn = opts.complete ?? ((cOpts) =>
    streamCompletion({ ...cOpts, sessionKey: opts.sessionKey })
  );

  let handles = { ...opts.handles };
  const addedHandles: IdHandle[] = [];
  const evidence: EvidenceRecord[] = [];
  const seenCalls = new Set<string>();
  let callCounter = 0;

  const execOneFetch = async (name: string, rawArgs: Record<string, unknown>): Promise<EvidenceRecord> => {
    const fingerprint = `${name}:${JSON.stringify(rawArgs)}`;
    const { label, preview } = describeToolCall(name, rawArgs, handles);
    if (seenCalls.has(fingerprint)) {
      return { tool: name, label, queryPreview: preview, status: "empty", text: "(already fetched in this turn)" };
    }
    seenCalls.add(fingerprint);

    const id = `t_${++callCounter}`;
    opts.onEvent({ type: "tool_start", id, tool: name, label, queryPreview: preview });

    const args = substituteHandles(rawArgs, handles);
    try {
      let res: { raw: string; ref?: string; customer?: string } = { raw: "" };
      switch (name) {
        case "robylon_get_chat":
          res = await opts.executors.robylonGet({ ticketId: String(args.ticketId ?? "") });
          break;
        case "robylon_search_chats":
          res = await opts.executors.robylonSearch({ query: String(args.query ?? ""), limit: Number(args.limit ?? 15) });
          break;
        case "slack_search":
          res = await opts.executors.slackSearch({
            query: String(args.query ?? ""),
            channel: args.channel ? String(args.channel) : undefined,
            count: args.count ? Number(args.count) : undefined,
          });
          break;
        case "slack_read_thread":
          res = await opts.executors.slackReadThread({ channel: String(args.channel ?? ""), ts: String(args.ts ?? "") });
          break;
        case "kb_search":
          res = await opts.executors.kbSearch({ query: String(args.query ?? "") });
          break;
        case "kb_get_gap_topic":
          res = await opts.executors.kbGetGapTopic({ topic: String(args.topic ?? "") });
          break;
        case "kb_list_open_agent_issues":
          res = await opts.executors.kbListOpenIssues();
          break;
        default:
          throw new Error(`Unknown or disallowed fetch tool: ${name}`);
      }

      const merged = mergeIdentifiers(handles, `${res.raw}\n${res.customer ?? ""}`);
      handles = merged.values;
      addedHandles.push(...merged.added);

      const masked = maskText(res.raw);
      const status: "ok" | "empty" = masked.text.trim() ? "ok" : "empty";
      const note = merged.added.length
        ? `\n\n[New handles discovered: ${merged.added.map((a) => `${a.handle} = ${a.kind} (${a.label})`).join(", ")}]`
        : "";
      const record: EvidenceRecord = {
        tool: name,
        label,
        queryPreview: preview,
        status,
        text: masked.text.slice(0, 14_000) + note,
        ref: res.ref,
        customer: res.customer ? maskText(res.customer).text : undefined,
        contacts: sourceContacts(name, res.raw, res.customer ?? "", handles),
      };
      evidence.push(record);
      opts.onEvent({ type: "tool_done", id, tool: name, label, status, ref: res.ref, text: record.text, customer: record.customer, contacts: record.contacts });
      return record;
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      const record: EvidenceRecord = { tool: name, label, queryPreview: preview, status: "error", text: "", error };
      evidence.push(record);
      opts.onEvent({ type: "tool_done", id, tool: name, label, status: "error", error });
      return record;
    }
  };

  // Deterministic Turn-1 pre-fetch fast-path for explicit tickets / Slack links / phones.
  const preFetchCalls: { name: string; args: Record<string, unknown> }[] = [];
  if (!opts.skipInitialFetch) {
    for (const handle of opts.prefetchHandles ?? Object.keys(handles)) {
      const val = handles[handle] ?? "";
      if (val.includes("/") && /^C[A-Z0-9]+\/1\d{9}\.\d{6}$/.test(val)) {
        const [channel, ts] = val.split("/");
        preFetchCalls.push({ name: "slack_read_thread", args: { channel, ts } });
      } else if (/^\d{5,8}$/.test(val)) {
        preFetchCalls.push({ name: "robylon_get_chat", args: { ticketId: val } });
      } else if (/^\d{10}$/.test(val) && handle === "primary") {
        preFetchCalls.push({ name: "robylon_search_chats", args: { query: `{{${handle}}}`, limit: 15 } });
      }
    }
  }

  if (preFetchCalls.length) {
    opts.onEvent({ type: "phase", phase: "Fetching initial sources" });
    await Promise.all(preFetchCalls.slice(0, 3).map((c) => execOneFetch(c.name, c.args)));
  }

  const runFetcherStage = async (instruction: string, roundsCap = opts.maxFetchRounds ?? 3): Promise<void> => {
    opts.onEvent({ type: "phase", phase: "Searching Robylon, Slack & Knowledge Base" });
    const preSummary = evidence.length
      ? `\n\nAlready fetched in fast-path:\n${evidence.map((e) => `[${e.tool} -> ${e.status}]\n${e.text.slice(0, 4_000)}`).join("\n\n")}`
      : "";
    const fetchMsgs: ChatMessage[] = [
      { role: "system", content: FETCHER_SYSTEM },
      {
        role: "user",
        content: `${instruction}\n\nKnown handles: ${hintFromValues(handles)}.${preSummary}`,
      },
    ];

    for (let r = 0; r < roundsCap; r++) {
      const res = await completeFn({ role: "fetch", messages: fetchMsgs, tools: FETCH_TOOLS });
      if (!res.toolCalls.length) break;
      const calls = res.toolCalls.slice(0, 6); // every listed call must get a reply, so trim before listing

      fetchMsgs.push({
        role: "assistant",
        content: res.content || null,
        tool_calls: calls.map((tc) => ({
          id: tc.id,
          type: "function" as const,
          function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
        })),
      });

      const results = await Promise.all(calls.map(async (tc) => ({ tc, result: await execOneFetch(tc.name, tc.arguments) })));

      for (const { tc, result } of results) {
        fetchMsgs.push({
          role: "tool",
          tool_call_id: tc.id,
          name: tc.name,
          content: result.error ? `Error: ${result.error}` : (result.text || "(empty)"),
        });
      }
    }
  };

  if (!opts.skipInitialFetch) {
    await runFetcherStage(
      `TL message: ${opts.input}${opts.evidenceContext ? `\n\nAttached TL evidence:\n${opts.evidenceContext}` : ""}`,
    );
  }

  // Stage 2: Analyst (DeepSeek v4.1 Flash with medium thinking)
  opts.onEvent({ type: "phase", phase: "Analyzing evidence & finding the resolution" });

  const nowIst = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
    hour12: true,
  }).format(new Date());

  // Inlined rather than loaded by tool call: each load cost a whole model round trip.
  const skills = await Promise.all(SKILL_NAMES.map(async (name) => {
    const skill = await loadSkill(name);
    return skill.ok ? `## Skill: ${name}\n${skill.content}` : "";
  }));
  const prior = opts.prior ?? [];
  const priorBlock = sourceBlock(prior.map((p) => ({ title: `${p.label} (${p.queryPreview})`, status: p.status, text: p.text })), 40_000);
  const evidenceBlock = evidence.length ? sourceBlock(evidence.map(asBlockItem), 60_000) : "No new connector calls ran on this turn.";

  const analystMsgs: ChatMessage[] = [
    {
      role: "system",
      content: `${ANALYST_SYSTEM}\n\n${skills.join("\n\n")}`,
    },
    ...opts.history,
    {
      role: "user",
      content: [
        `Current time (IST): ${nowIst}`,
        `TL input: ${opts.input}`,
        `Available handles: ${hintFromValues(handles)}.`,
        opts.evidenceContext ? `Attached TL evidence:\n${opts.evidenceContext}` : "",
        priorBlock ? `Evidence gathered on earlier turns of this chat:\n${priorBlock}` : "",
        `Evidence gathered this turn:\n${evidenceBlock}`,
      ].filter(Boolean).join("\n\n"),
    },
  ];

  let followUpBursts = 0;
  let repairRetries = 0;

  for (let step = 0; step < 6; step++) {
    const res = await completeFn({
      role: "analyst",
      messages: analystMsgs,
      tools: ANALYST_TOOLS,
      onTextDelta: (delta) => opts.onEvent({ type: "text_delta", delta }),
      onToolName: (name) => {
        if (name === "publish_rca") opts.onEvent({ type: "phase", phase: "Writing the RCA" });
      },
    });

    if (!res.toolCalls.length) {
      return {
        evidence,
        handles,
        addedHandles,
        text: maskText(res.content).text,
      };
    }

    analystMsgs.push({
      role: "assistant",
      content: res.content || null,
      tool_calls: res.toolCalls.map((tc) => ({
        id: tc.id,
        type: "function" as const,
        function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
      })),
    });

    for (const tc of res.toolCalls) {
      if (tc.name === "sql_list_templates") {
        const list = await opts.executors.listSqlTemplates({
          search: tc.arguments.search ? String(tc.arguments.search) : undefined,
        });
        analystMsgs.push({ role: "tool", tool_call_id: tc.id, name: tc.name, content: list });
        continue;
      }

      if (tc.name === "request_fetch") {
        if (followUpBursts >= 1) {
          analystMsgs.push({
            role: "tool",
            tool_call_id: tc.id,
            name: tc.name,
            content: "Follow-up fetch limit reached for this turn. Proceed with ask_tl, propose_sql, or publish_rca.",
          });
          continue;
        }
        followUpBursts++;
        const before = evidence.length;
        await runFetcherStage(
          `Active case context: ${opts.input}\nTargeted follow-up search (STAY STRICTLY ON THIS CASE'S TICKETS/HANDLES ONLY): ${String(tc.arguments.focus ?? "")}\nHints: ${String(tc.arguments.hints ?? "")}`,
          2,
        );
        opts.onEvent({ type: "phase", phase: "Analyzing follow-up evidence" });
        analystMsgs.push({
          role: "tool",
          tool_call_id: tc.id,
          name: tc.name,
          content: sourceBlock(evidence.slice(before).map(asBlockItem), 30_000) || "The follow-up search found nothing new.",
        });
        continue;
      }

      if (tc.name === "ask_tl") {
        const options = Array.isArray(tc.arguments.options)
          ? tc.arguments.options.map((o) => maskText(String(o)).text).filter(Boolean).slice(0, 5)
          : [];
        const card: AskTlCardPayload = {
          kind: "ask_tl",
          question: maskText(String(tc.arguments.question ?? "Can you share more details?")).text,
          hypothesis: maskText(String(tc.arguments.hypothesis ?? "")).text,
          options,
          allowFreeText: tc.arguments.allowFreeText !== false,
          allowEvidence: tc.arguments.allowEvidence !== false,
        };
        opts.onEvent({ type: "prompt_card", card });
        return {
          evidence,
          handles,
          addedHandles,
          text: maskText(res.content || card.question).text,
          promptCard: card,
        };
      }

      if (tc.name === "propose_sql") {
        const rawSql = String(tc.arguments.sql ?? "").trim();
        if (/\b(insert|update|delete|drop|alter|truncate|create|grant|revoke)\b/i.test(rawSql)) {
          analystMsgs.push({
            role: "tool",
            tool_call_id: tc.id,
            name: tc.name,
            content: "Refused: propose_sql only allows read-only SELECT/WITH queries. Reference /sql fix templates in the final action instead.",
          });
          continue;
        }
        const sub = formatSqlWithHandles(rawSql, handles);
        if (!sub.ok) {
          analystMsgs.push({
            role: "tool",
            tool_call_id: tc.id,
            name: tc.name,
            content: `Cannot propose SQL yet: unknown handle(s) ${sub.missing.join(", ")}. Ask the TL for the identifier via ask_tl first.`,
          });
          continue;
        }
        const card: SqlCardPayload = {
          kind: "propose_sql",
          title: maskText(String(tc.arguments.title ?? "Check customer details in Metabase")).text,
          reason: maskText(String(tc.arguments.reason ?? "")).text,
          sql: rawSql,
          displaySql: sub.displaySql,
          guessedColumns: Array.isArray(tc.arguments.guessedColumns)
            ? tc.arguments.guessedColumns.map((g) => String(g))
            : [],
          templateKey: tc.arguments.templateKey ? String(tc.arguments.templateKey) : undefined,
        };
        opts.onEvent({ type: "prompt_card", card });
        return {
          evidence,
          handles,
          addedHandles,
          text: maskText(res.content || card.reason || card.title).text,
          promptCard: card,
        };
      }

      if (tc.name === "publish_rca") {
        const confidence = (String(tc.arguments.confidence ?? "medium") as "high" | "medium" | "low");
        if (confidence === "low" && !opts.forceAllowConclude && ![...evidence, ...prior].some((e) => e.status === "ok")) {
          analystMsgs.push({
            role: "tool",
            tool_call_id: tc.id,
            name: tc.name,
            content: "Confidence is low and no sources returned data. Use ask_tl or propose_sql to gather missing details first, unless the TL asks to conclude.",
          });
          continue;
        }

        const confidenceReason = String(tc.arguments.confidenceReason ?? "");
        let draftRaw: unknown = tc.arguments.draft;
        if (typeof draftRaw === "string") {
          try { draftRaw = JSON.parse(draftRaw); } catch { /* parseDraft reports it */ }
        }
        // Filled here so the model does not have to write them twice.
        const draftParsed = parseDraft(JSON.stringify(
          draftRaw && typeof draftRaw === "object"
            ? { tree: { id: "n1", stage: "customer", label: "See the map", state: "unknown" }, ...draftRaw, confidence, confidenceReason }
            : draftRaw ?? null,
        ));

        if (!draftParsed.ok) {
          if (repairRetries < 1) {
            repairRetries++;
            analystMsgs.push({ role: "tool", tool_call_id: tc.id, name: tc.name, content: `Validation failed (${draftParsed.error}). Fix and call publish_rca again.` });
            continue;
          }
          throw new Error(draftParsed.error);
        }

        // Only a tree the model chose to send is kept; a bad one never costs the whole analysis.
        const sentTree = (draftRaw as { tree?: unknown }).tree
          ? normaliseTree(draftParsed.draft.tree as unknown as TreeNode, draftParsed.draft.cause)
          : null;
        const tree = sentTree && validateTree(sentTree).ok ? sentTree : null;

        // A bad map is dropped, not regenerated: the write-up and record are what matter.
        const graphParsed = RcaGraphSchema.safeParse(tc.arguments.graph);
        const graph = graphParsed.success ? normaliseGraph(graphParsed.data) : { nodes: [], edges: [] };

        const writeup = maskText(String(tc.arguments.writeup ?? "")).text;
        const cleanDraft = {
          ...draftParsed.draft,
          problem: maskText(draftParsed.draft.problem).text,
          timeline: draftParsed.draft.timeline.slice(0, 6).map((t) => ({
            ...t,
            ref: normaliseSourceRef(t.ref),
          })),
          sources: [...prior, ...evidence].slice(0, 20).map((e) => ({
            source: e.label, status: e.status, ref: e.ref ?? "", note: e.queryPreview,
          })),
        };
        const cleanGraph = {
          ...graph,
          nodes: graph.nodes.map((n) => ({
            ...n,
            ref: n.ref ? normaliseSourceRef(n.ref) || undefined : undefined,
          })),
        };
        const published: RcaPublishedPayload = {
          confidence,
          confidenceReason: maskText(confidenceReason).text,
          writeup,
          draft: cleanDraft,
          tree,
          graph: cleanGraph,
        };
        opts.onEvent({ type: "rca_published", result: published });
        return {
          evidence,
          handles,
          addedHandles,
          text: writeup,
          published,
        };
      }

      // Every call needs a reply or the next request is rejected.
      analystMsgs.push({ role: "tool", tool_call_id: tc.id, name: tc.name, content: "No such tool." });
    }
  }

  return {
    evidence,
    handles,
    addedHandles,
    text: "I ran out of reasoning steps for this turn. Reply with any extra detail or ask me to conclude with what we have.",
  };
}
