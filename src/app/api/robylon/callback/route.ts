import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { adminUser } from "@/core/admin";
import { saveConnection } from "@/modules/robylon/connection";
import { finishConnect, OAUTH_COOKIE, portalOrigin } from "@/modules/robylon/oauth";

// Robylon sends the admin back here after they sign in and pick the workspace. Saves the sign-in for the whole team.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const origin = portalOrigin(req);
  const back = (q: string) => { const r = NextResponse.redirect(`${origin}/admin?tab=connections${q}`); r.cookies.delete({ name: OAUTH_COOKIE, path: "/api/robylon" }); return r; };
  const failed = (error: string) => back(`&robylon_error=${encodeURIComponent(error)}`);
  const admin = await adminUser();
  if (!admin) return NextResponse.redirect(`${origin}/admin`);
  const q = new URL(req.url).searchParams;
  if (q.get("error")) return failed(q.get("error_description") ?? "Robylon sign-in was cancelled.");
  try {
    const { clientId, tokens } = await finishConnect(admin, (await cookies()).get(OAUTH_COOKIE)?.value, q.get("code") ?? "", q.get("state") ?? "");
    await saveConnection(clientId, tokens);
    return back("");
  } catch (e) {
    return failed(e instanceof Error ? e.message : "Could not finish the Robylon sign-in.");
  }
}
