// Route /actions: the usual Wint admin API actions (reports, KYC docs and resets, SIP changes, OTP and reactivation), run with the TL's own agent ID
// and auth code, which stay in their browser. Every change is logged (Admin > Activity).
import { requireSession } from "@/core/auth";
import { getControls } from "@/core/config";
import { ActionsApp } from "@/modules/wint-actions/components/ActionsApp";
import { parseGroup } from "@/modules/wint-actions/registry";

export const dynamic = "force-dynamic";

export default async function ActionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireSession();
  const { PAUSED_ACTIONS } = await getControls();
  return <ActionsApp paused={PAUSED_ACTIONS} user={session.name} group={parseGroup((await searchParams).group)} />;
}
