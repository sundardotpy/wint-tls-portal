// Route /rca: paste a Slack or Robylon link, get the summary. ?session=<id> opens a saved one.
import { requireSession } from "@/core/auth";
import { getControls } from "@/core/config";
import { getSessionDetail, listChats } from "@/modules/rca/queries";
import { Rca } from "@/modules/rca/components/Rca";
import { Recent } from "@/modules/rca/components/Recent";
import { toLines } from "@/modules/rca/components/types";

export const dynamic = "force-dynamic";

export default async function RcaPage({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
  const session = await requireSession();
  const requested = Number((await searchParams).session);
  const detail = Number.isInteger(requested) ? await getSessionDetail(requested, session.name) : null;
  const recent = detail ? [] : await listChats(session.name, (await getControls()).RCA_RECENT_CHATS);

  return (
    <Rca key={detail?.session.id ?? "new"} sessionId={detail?.session.id ?? null} lines={detail ? toLines(detail.messages) : []} confirmed={detail?.session.status === "confirmed"}>
      <Recent chats={recent} />
    </Rca>
  );
}
