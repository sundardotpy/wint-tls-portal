// Route /rca: an empty chat where a TL hands the agent a phone number, a Robylon chat link or a Slack thread link.
import Link from "next/link";
import { requireSession } from "@/core/auth";
import { listCases } from "@/modules/rca/queries";
import { Chat } from "@/modules/rca/components/Chat";
import { Tag } from "@/core/ui/Tag";

export const dynamic = "force-dynamic";

export default async function RcaPage() {
  await requireSession();
  const cases = await listCases(12);
  return (
    <div className="px-5 pb-10 md:px-8">
      <header className="pb-5 pt-4 md:pt-5">
        <h1 className="display text-[48px] md:text-[44px]">RCA</h1>
        <p className="mt-2 max-w-[70ch] text-sm text-ink-2">
          Root cause analysis. Paste a phone number, a Robylon chat link or a Slack thread link: the agent reads
          the sources, finds where the case broke, and drafts the record for you to confirm.
        </p>
      </header>

      <Chat />

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="rounded-[18px] border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">What it produces</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-2">
            <li>A dated timeline with a link to every source it read.</li>
            <li>The break point in the handoff chain, with the cause attached to it.</li>
            <li>What made it escalate, the action, the owner and the date.</li>
            <li>A saved record per case, for the monthly pattern review.</li>
          </ul>
        </section>
      </div>

      {cases.length > 0 && (
        <section className="mt-8">
          <h2 className="pb-3 text-sm font-semibold">Saved records</h2>
          <ul className="divide-y divide-line rounded-[18px] border border-line bg-surface">
            {cases.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-5 py-3">
                <Link href={`/rca/${c.id}`} className="min-w-0 flex-1 truncate text-sm underline-offset-2 hover:underline">
                  {c.caseKey || "Untitled case"}
                </Link>
                <span className="hidden shrink-0 text-xs text-ink-2 sm:block">{c.problem}</span>
                {c.cause && <Tag kind="leave">{c.cause.replace(/_/g, " ")}</Tag>}
                <Tag kind={c.confirmedAt ? "edited" : "neutral"}>{c.confirmedAt ? "confirmed" : "draft"}</Tag>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
