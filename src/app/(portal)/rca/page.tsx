// Route /rca: an empty chat where a TL hands the agent a phone number, a Robylon chat link or a Slack thread link.
import Link from "next/link";
import { requireSession } from "@/core/auth";
import { listCases } from "@/modules/rca/queries";
import { Workspace } from "@/modules/rca/components/Workspace";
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
          Root cause analysis. Give the agent a phone number, a Robylon chat link or a Slack thread link: it reads
          the sources, finds where the case broke, and drafts the record for you to correct and confirm.
        </p>
      </header>

      <Workspace />

      {cases.length > 0 && (
        <section className="mt-8">
          <h2 className="pb-3 text-sm font-semibold">Saved records</h2>
          <ul className="divide-y divide-line rounded-[18px] border border-line bg-surface">
            {cases.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-5 py-3">
                <Link href={`/rca/${c.id}`} className="min-w-0 flex-1 truncate text-sm underline-offset-2 hover:underline">
                  {c.problem || c.caseKey || "Untitled case"}
                </Link>
                <span className="hidden shrink-0 text-xs text-ink-3 sm:block">{c.journey?.replace(/_/g, " ")}</span>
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
