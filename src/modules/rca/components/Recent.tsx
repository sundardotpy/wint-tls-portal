"use client";
// Earlier analyses of the signed-in TL.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/core/ui/ConfirmButton";
import type { RcaSession } from "../queries";

export function Recent({ sessions }: { sessions: (RcaSession & { when: string })[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  if (!sessions.length) return null;

  const archive = async (id: number) => {
    const r = await fetch(`/api/rca/sessions/${id}`, { method: "DELETE" }).catch(() => null);
    setError(r?.ok ? "" : "That was not archived. Try again.");
    router.refresh();
  };

  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">Recent</h2>
      {error && <p role="alert" className="mb-2 text-sm text-leave">{error}</p>}
      <ul className="divide-y rounded-xl border bg-card">
        {sessions.map((s) => (
          <li key={s.id} className="flex items-center gap-2 pr-2">
            <Link href={`/rca?session=${s.id}`} prefetch={false} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-4 py-3 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring">
              <span className="min-w-0 flex-1 truncate">{s.title}</span>
              {s.status === "confirmed" && <Badge className="bg-brand-50 text-brand-700">Confirmed</Badge>}
              <span className="shrink-0 text-xs text-ink-2">{s.when}</span>
            </Link>
            <ConfirmButton variant="ghost" size="icon" danger aria-label={`Archive: ${s.title}`} className="text-ink-3" title="Archive this analysis?"
              detail="It leaves this list, and the customer’s details saved with it are removed." action="Archive" onConfirm={() => void archive(s.id)}><Trash2 /></ConfirmButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
