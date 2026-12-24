// Robylon read-only connector for RCA: direct Robylon OAuth MCP primary, Composio custom_robylon fallback,
// and local robylon_tickets fallback. Always strips internal_notes and trims verbose UI wrappers.
import "server-only";
import { pool } from "@/core/db";
import { openMcp } from "@/modules/composio/client";
import { accessToken, BASE, NotConnected } from "@/modules/robylon/connection";
import { when } from "../dates";
import { stripNotes } from "../mask";
import { checkReadOnlyGate, sanitizeArgs } from "./index";

const WORKSPACE = "869519a6-ac5d-4ace-8694-a0f4667bd3bb";
const CHAT_CHANNELS = [
  "ROBYLON", "WHATSAPP", "INSTAGRAM", "FACEBOOK", "SLACK", "APP_STORE", "GOOGLE_MY_BUSINESS", "GOOGLE_PLAY_STORE",
];

type DirectClient = {
  call: (tool: string, args: Record<string, unknown>) => Promise<unknown>;
};

export type RobylonGateway = {
  getConversation: (ticketId: string) => Promise<{ raw: string; ref: string; customer: string; source: "robylon_oauth" | "composio" }>;
  searchConversations: (opts: {
    query: string;
    limit?: number;
  }) => Promise<{ raw: string; source: "robylon_oauth" | "composio" | "local_index" }>;
};

/** The chat's own details: Robylon nests them under `conversation`, beside the turns. */
function conversationMeta(raw: unknown): Record<string, unknown> {
  let value = raw;
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { return {}; }
  }
  if (!value || typeof value !== "object") return {};
  const obj = value as Record<string, unknown>;
  const data = (obj.data ?? {}) as Record<string, unknown>;
  return (obj.conversation ?? data.conversation ?? obj) as Record<string, unknown>;
}

/** Compacts a Robylon conversation payload into essential timeline turns while stripping internal notes. */
export function compactConversation(raw: unknown): string {
  if (typeof raw === "string") {
    try {
      return compactConversation(JSON.parse(raw));
    } catch {
      return raw.slice(0, 12_000);
    }
  }
  if (!raw || typeof raw !== "object") return "";
  const obj = raw as Record<string, unknown>;
  const turnsRaw = Array.isArray(obj.turns)
    ? (obj.turns as Record<string, unknown>[])
    : Array.isArray((obj.data as Record<string, unknown> | undefined)?.turns)
      ? ((obj.data as Record<string, unknown>).turns as Record<string, unknown>[])
      : null;

  if (!turnsRaw) return JSON.stringify(obj).slice(0, 12_000);

  const { turns, withheld } = stripNotes(turnsRaw);
  const compactTurns = turns.slice(-80).map((t) => ({
    at: t.created_at ?? t.timestamp ?? t.at ?? undefined,
    by: t.author_type ?? t.sender_type ?? t.role ?? undefined,
    text: t.text ?? t.message ?? t.content ?? t.body ?? undefined,
  }));

  const meta = conversationMeta(obj);
  // Robylon says how many notes it left out in a line of its own.
  const left = (Array.isArray(obj.notes) ? obj.notes : []).map((n) => Number(String(n).match(/^(\d+) internal note/)?.[1] ?? 0));
  const notes = Math.max(withheld, ...left);
  const day = (v: unknown) => (v ? when(String(v)) : undefined);
  return JSON.stringify({
    ticket_id: meta.ticket_id ?? meta.id,
    short_id: meta.short_id,
    status: meta.chat_status ?? meta.status ?? meta.resolution_status,
    channel: meta.channel,
    times_are: "IST",
    created_at: day(meta.created_at),
    handed_over_at: day(meta.handed_over_at),
    closed_at: day(meta.closed_at),
    customer_rating: meta.rating ?? undefined,
    customer_phone: meta.customer_phone ?? meta.phone ?? meta.mobile,
    customer_email: meta.customer_email ?? meta.email,
    withheld_internal_notes: notes || undefined,
    turns: compactTurns,
  });
}

/** Compacts a Robylon conversation search list to key fields so prior-chat history stays lean. */
export function compactSearchList(raw: unknown): string {
  if (typeof raw === "string") {
    try {
      return compactSearchList(JSON.parse(raw));
    } catch {
      return raw.slice(0, 8_000);
    }
  }
  if (!raw || typeof raw !== "object") return "";
  const obj = raw as Record<string, unknown>;
  const convs = Array.isArray(obj.conversations)
    ? (obj.conversations as Record<string, unknown>[])
    : Array.isArray((obj.data as Record<string, unknown> | undefined)?.conversations)
      ? ((obj.data as Record<string, unknown>).conversations as Record<string, unknown>[])
      : null;
  if (!convs) return JSON.stringify(obj).slice(0, 8_000);
  if (!convs.length) return "";

  return JSON.stringify({
    total_count: obj.total_count ?? convs.length,
    conversations: convs.slice(0, 20).map((c) => ({
      ticket_id: c.ticket_id ?? c.id,
      short_id: c.short_id,
      status: c.chat_status ?? c.status ?? c.resolution_status,
      channel: c.channel,
      created_at: c.created_at ? when(String(c.created_at)) : undefined,
      last_activity_at: c.last_activity_at ? when(String(c.last_activity_at)) : undefined,
      agent: c.assigned_human_agent ?? c.owner,
      subject: c.subject ?? c.last_message ?? c.preview,
      share_url: c.short_id ? `https://app.robylon.ai/unified-inbox/share/${c.short_id}` : undefined,
    })),
  });
}

/** Opens one shared Robylon gateway for the lifetime of a single request (avoids per-call OAuth locks). */
export function createRobylonGateway(
  composioFallback: (slug: string, args: Record<string, unknown>) => Promise<string>,
): RobylonGateway {
  let directPromise: Promise<DirectClient | null> | null = null;

  const getDirect = (): Promise<DirectClient | null> => {
    if (directPromise) return directPromise;
    directPromise = (async () => {
      try {
        const token = await accessToken();
        const mcp = await openMcp({
          name: "Robylon",
          url: `${BASE}/mcp/`,
          headers: { authorization: `Bearer ${token}` },
          refused: "Robylon OAuth sign-in expired.",
        });
        return {
          call: async (tool: string, args: Record<string, unknown>) => {
            const refusal = checkReadOnlyGate(tool);
            if (refusal) throw new Error(refusal);
            const text = await mcp.callTool(tool, sanitizeArgs({ workspace: WORKSPACE, ...args }));
            try { return JSON.parse(text); } catch { return text; }
          },
        };
      } catch (e) {
        if (!(e instanceof NotConnected)) {
          console.warn("RCA Robylon OAuth unavailable, falling back to Composio:", e instanceof Error ? e.message : e);
        }
        return null;
      }
    })();
    return directPromise;
  };

  const searchConversations: RobylonGateway["searchConversations"] = async ({ query, limit = 15 }) => {
    const args: Record<string, unknown> = {
      workspace: WORKSPACE,
      search: query,
      limit: Math.min(limit, 25),
      filters: { channels: CHAT_CHANNELS },
    };

    const direct = await getDirect();
    if (direct) {
      try {
        const res = await direct.call("search_conversations", args);
        return { raw: compactSearchList(res), source: "robylon_oauth" };
      } catch (e) {
        console.warn("Direct Robylon search failed, trying Composio:", e instanceof Error ? e.message : e);
      }
    }

    try {
      const res = await composioFallback("CUSTOM_ROBYLON_SEARCH_CONVERSATIONS", args);
      return { raw: compactSearchList(res), source: "composio" };
    } catch (e) {
      // Fallback to local robylon_tickets metadata index if both live paths fail.
      try {
        const r = await pool.query(
          `select ticket_id, channel, status, owner, subject, created_at::text, updated_at::text
             from robylon_tickets
            where ticket_id ilike $1 or subject ilike $1
            order by updated_at desc limit 10`,
          [`%${query}%`],
        );
        if (r.rowCount) {
          return { raw: JSON.stringify({ note: "Live Robylon unavailable; local ticket metadata fallback", tickets: r.rows }), source: "local_index" };
        }
      } catch { /* ignore */ }
      throw e;
    }
  };

  const getConversation: RobylonGateway["getConversation"] = async (ticketId: string) => {
    const cleanId = ticketId.replace(/^#/, "").trim();
    const shareRef = /^\d+$/.test(cleanId) ? `https://app.robylon.ai/unified-inbox/share/${cleanId}` : "";

    const done = (res: unknown, source: "robylon_oauth" | "composio") => {
      const meta = conversationMeta(res);
      const ref = shareRef || (meta.short_id ? `https://app.robylon.ai/unified-inbox/share/${meta.short_id}` : "");
      // Robylon stars out some names ("****kumar"). Half a name helps nobody, so it counts as unknown.
      const name = String(meta.requester_name ?? "");
      return { raw: compactConversation(res), ref, customer: name.includes("*") ? "" : name, source };
    };

    const tryDirect = async (id: string) => {
      const direct = await getDirect();
      if (!direct) return null;
      return direct.call("get_conversation", { ticket_id: id });
    };

    const tryComposio = async (id: string) => {
      return composioFallback("CUSTOM_ROBYLON_GET_CONVERSATION", { workspace: WORKSPACE, ticket_id: id });
    };

    // Primary: Direct Robylon OAuth MCP
    try {
      const directRes = await tryDirect(cleanId);
      if (directRes) {
        return done(directRes, "robylon_oauth");
      }
    } catch {
      // If numeric short_id failed on get_conversation, try resolving UUID via search_conversations.
      if (/^\d+$/.test(cleanId)) {
        try {
          const found = await searchConversations({ query: cleanId, limit: 5 });
          const parsed = JSON.parse(found.raw) as { conversations?: { ticket_id?: string; short_id?: number }[] };
          // Search is free text: only the chat with this number will do, the first hit can be another customer's.
          const uuid = parsed.conversations?.find((c) => String(c.short_id) === cleanId)?.ticket_id;
          if (uuid && uuid !== cleanId) {
            const retry = await tryDirect(uuid);
            if (retry) return done(retry, "robylon_oauth");
          }
        } catch { /* fall through to Composio */ }
      }
    }

    // Fallback: Composio custom_robylon
    const compRes = await tryComposio(cleanId);
    return done(compRes, "composio");
  };

  return { getConversation, searchConversations };
}
