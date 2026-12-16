"use client";
// Live search indicator & collapsible audit trail showing what the fetcher is actively searching.
import { useState } from "react";
import { ChevronRight, ExternalLink, Loader2 } from "lucide-react";
import { Tag } from "@/core/ui/Tag";
import type { ToolRow } from "./types";

const STATUS_KIND: Record<string, "edited" | "neutral" | "leave" | "warn"> = {
  running: "warn",
  ok: "edited",
  empty: "neutral",
  error: "leave",
};

export function toolName(slug: string) {
  if (slug.toLowerCase().includes("robylon")) return "Robylon";
  if (slug.toLowerCase().includes("slack")) return "Slack";
  if (slug.toLowerCase().includes("kb") || slug.toLowerCase().includes("cx_qa_ops")) return "Knowledge base";
  if (slug.toLowerCase().includes("sql")) return "SQL templates";
  return slug;
}

export function Activity({ calls, live }: { calls: ToolRow[]; live: boolean }) {
  const [open, setOpen] = useState(false);
  const running = calls.filter((c) => c.status === "running");
  const empty = calls.filter((c) => c.status === "empty").length;
  const failed = calls.filter((c) => c.status === "error").length;
  const shown = live || running.length > 0 || open;

  return (
    <div className="rounded-[14px] border border-line bg-sunken/60">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={shown}
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors duration-150 hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        {running.length > 0 ? (
          <Loader2 aria-hidden className="size-4 shrink-0 animate-spin text-brand-600" />
        ) : (
          <ChevronRight
            aria-hidden
            className={`size-4 shrink-0 text-ink-3 transition-transform duration-150 ${shown ? "rotate-90" : ""}`}
          />
        )}
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-2">
          {running.length > 0
            ? running[running.length - 1].queryPreview || `Searching ${toolName(running[running.length - 1].tool)}…`
            : `Checked ${calls.length} source${calls.length === 1 ? "" : "s"}`}
        </span>
        {empty > 0 && <span className="shrink-0 text-[12px] text-ink-3">· {empty} empty</span>}
        {failed > 0 && <span className="shrink-0 text-[12px] text-leave">· {failed} failed</span>}
      </button>
      {shown && (
        <ul className="border-t border-line px-3 py-2 space-y-1">
          {calls.map((c, i) => (
            <li key={c.id ?? `${c.tool}-${i}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-0.5 text-[13px]">
              <span className="font-medium text-ink-2">{c.label || toolName(c.tool)}</span>
              <span className="min-w-0 flex-1 truncate text-ink-3">{c.queryPreview || c.tool}</span>
              <Tag kind={STATUS_KIND[c.status] ?? "neutral"}>{c.status}</Tag>
              {c.ref && (
                <a
                  href={c.ref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-brand-100 bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700 no-underline transition-colors hover:bg-brand-100"
                >
                  Open <ExternalLink className="size-3" />
                </a>
              )}
              {c.error && <span className="w-full truncate text-[12px] text-leave">{c.error}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
