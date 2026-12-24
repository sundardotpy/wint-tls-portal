// Route /rca: paste a Slack or Robylon link, get the summary. ?session=<id> opens a saved one.
import { requireSession } from "@/core/auth";
import { when } from "@/modules/rca/dates";
import { getSessionDetail, listSessions } from "@/modules/rca/queries";
import { Rca } from "@/modules/rca/components/Rca";
import { Recent } from "@/modules/rca/components/Recent";
import { toLines } from "@/modules/rca/components/types";

export const dynamic = "force-dynamic";

export default async function RcaPage({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
  const session = await requireSession();
  const requested = Number((await searchParams).session);
  const detail = Number.isInteger(requested) ? await getSessionDetail(requested, session.name) : null;
  const recent = detail ? [] : (await listSessions(session.name, 20)).map((s) => ({ ...s, when: when(s.updatedAt) }));

  return (
    <div className="px-5 pb-10 pt-4 md:px-8 md:pt-5">
      <header className="mx-auto max-w-[820px] pb-5">
        <h1 className="display text-[48px] md:text-[44px]">RCA</h1>
        <p className="mt-1.5 text-sm text-ink-2">Paste a Slack thread or Robylon link to see what happened, what went wrong and what to do next.</p>
      </header>
      <Rca key={detail?.session.id ?? "new"} sessionId={detail?.session.id ?? null} lines={detail ? toLines(detail.messages) : []} confirmed={detail?.session.status === "confirmed"}>
        <Recent sessions={recent} />
      </Rca>
    </div>
  );
}
