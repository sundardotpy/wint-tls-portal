// Route /rca/[id]: links to the old record page open the chat the record belongs to.
import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/core/auth";
import { getCaseSession } from "@/modules/rca/queries";

export default async function RcaRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const caseId = Number((await params).id);
  const sessionId = Number.isInteger(caseId) ? await getCaseSession(caseId, session.name) : null;
  if (!sessionId) notFound();
  redirect(`/rca?session=${sessionId}`);
}
