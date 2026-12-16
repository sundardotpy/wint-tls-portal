"use client";
// What the agent did while it worked: the tools it ran and what each one returned.
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Tag } from "@/core/ui/Tag";
import type { ToolRow } from "./types";

const STATUS_KIND: Record<string, "edited" | "neutral" | "leave"> = {
  ok: "edited", empty: "neutral", error: "leave",
};

/** What each read tool did, so a row says more than a slug. */
const OPERATIONS: Record<string, string> = {
  CUSTOM_ROBYLON_SEARCH_CONVERSATIONS: "searched chats",
  CUSTOM_ROBYLON_GET_CONVERSATION: "read a chat",
  CUSTOM_ROBYLON_LIST_WORKSPACES: "listed workspaces",
  SLACK_SEARCH_MESSAGES: "searched messages",
  SLACK_FETCH_CONVERSATION_HISTORY: "read a channel",
  SLACK_FETCH_MESSAGE_THREAD_FROM_A_CONVERSATION: "read a thread",
  SLACK_FIND_CHANNELS: "listed channels",
  CUSTOM_CX_QA_OPS_SEARCH_KB: "searched the knowledge base",
  CUSTOM_CX_QA_OPS_GET_GAP_TOPIC: "read a knowledge base topic",
  CUSTOM_CX_QA_OPS_LIST_OPEN_AGENT_ISSUES: "listed open agent issues",
};

/** The source label a tool slug is read as. */
export function toolName(slug: string) {
  if (slug.includes("ROBYLON")) return "Robylon";
  if (slug.includes("SLACK")) return "Slack";
  if (slug.includes("CX_QA_OPS")) return "Knowledge base";
  return slug;
}

/** What the tool did in that source. */
export function toolOperation(slug: string) {
  return OPERATIONS[slug] ?? slug.replace(/^(CUSTOM|COMPOSIO)_/, "").replace(/_/g, " ").toLowerCase();
}

export function Activity({ calls, live }: { calls: ToolRow[]; live: boolean }) {
  const [open, setOpen] = useState(false);
  const shown = live || open;
  const empty = calls.filter((c) => c.status === "empty").length;
  const failed = calls.filter((c) => c.status === "error").length;

  return (
    <div className="rounded-[14px] border border-line bg-sunken/60">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={shown}
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors duration-150 hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <ChevronRight
          aria-hidden
          className={`size-4 shrink-0 text-ink-3 transition-transform duration-150 ${shown ? "rotate-90" : ""}`}
        />
        <span className="text-[13px] font-medium text-ink-2">
          {live ? "Reading the sources" : `Read ${calls.length} source${calls.length === 1 ? "" : "s"}`}
        </span>
        {empty > 0 && <span className="text-[13px] text-ink-3">· {empty} returned nothing</span>}
        {failed > 0 && <span className="text-[13px] text-leave">· {failed} failed</span>}
      </button>
      {shown && (
        <ul className="border-t border-line px-3 py-2">
          {calls.map((c, i) => (
            <li key={`${c.tool}-${i}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1 text-[13px]">
              <span className="font-medium text-ink-2">{toolName(c.tool)}</span>
              <span className="text-ink-3">{toolOperation(c.tool)}</span>
              <Tag kind={STATUS_KIND[c.status] ?? "neutral"}>{c.status}</Tag>
              {c.error && <span className="min-w-0 flex-1 truncate text-leave">{c.error}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
