// Route /rca: paste a Slack or Robylon link, get the summary. ?session=<id> opens a saved one.
import { requireSession } from "@/core/auth";
import { PageHead } from "@/core/shell/PageHead";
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
    <>
      <PageHead title="RCA" />
      <div className="px-4 pb-10 pt-5 md:px-6">
        <p className="mx-auto max-w-[820px] pb-4 text-[13px] text-ink-2">Paste a Slack thread or Robylon link to see what happened, what went wrong and what to do next.</p>
        <Rca key={detail?.session.id ?? "new"} sessionId={detail?.session.id ?? null} lines={detail ? toLines(detail.messages) : []} confirmed={detail?.session.status === "confirmed"}>
          <Recent sessions={recent} />
        </Rca>
      </div>
    </>
  );
}
