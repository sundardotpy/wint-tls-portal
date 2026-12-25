"use client";
// Saved chats as rows to open or archive: the list on the start screen and in the History panel.
import Link from "next/link";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/core/ui/ConfirmButton";
import type { Chat } from "../queries";

export function ChatRows({ chats, current, onPick, onArchived }: {
  chats: Chat[]; current?: number | null; onPick?: (chat: Chat, e: React.MouseEvent) => void; onArchived: (id: number) => void;
}) {
  const [error, setError] = useState("");
  const archive = async (id: number) => {
    const r = await fetch(`/api/rca/sessions/${id}`, { method: "DELETE" }).catch(() => null);
    setError(r?.ok ? "" : "That was not archived. Try again.");
    if (r?.ok) onArchived(id);
  };
  return (
    <>
      {error && <p role="alert" className="mb-2 text-sm text-leave">{error}</p>}
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {chats.map((s) => (
          <li key={s.id} className={cn("flex items-center gap-2 pr-2", s.id === current && "bg-fill")}>
            <Link href={`/rca?session=${s.id}`} prefetch={false} aria-current={s.id === current ? "page" : undefined} onClick={(e) => onPick?.(s, e)}
              className="flex min-w-0 flex-1 flex-col gap-1 px-4 py-3 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
              <span className="line-clamp-2 leading-5 break-words">{s.title}</span>
              <span className="flex items-center gap-2 text-xs text-ink-2">{s.when}{s.status === "confirmed" && <Badge className="bg-brand-50 text-brand-700">Confirmed</Badge>}</span>
            </Link>
            <ConfirmButton variant="ghost" size="icon" danger aria-label={`Archive: ${s.title}`} className="text-ink-3" title="Archive this analysis?"
              detail="It leaves this list, and the customer’s details saved with it are removed." action="Archive" onConfirm={() => void archive(s.id)}><Trash2 /></ConfirmButton>
          </li>
        ))}
      </ul>
    </>
  );
}
