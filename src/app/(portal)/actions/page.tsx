// Route /actions: the usual Wint admin API actions (reports, KYC docs and resets, SIP changes, OTP and reactivation), run with the TL's own agent ID
// and auth code, which stay in their browser. Every change is logged (Admin > Wint APIs).
import { requireSession } from "@/core/auth";
import { ActionsApp } from "@/modules/wint-actions/components/ActionsApp";
import { parseGroup } from "@/modules/wint-actions/registry";

export const dynamic = "force-dynamic";

export default async function ActionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireSession();
  return <ActionsApp user={session.name} group={parseGroup((await searchParams).group)} />;
}
