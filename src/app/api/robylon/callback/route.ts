import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSession } from "@/core/auth";
import { saveConnection } from "@/modules/robylon/connection";
import { finishConnect, OAUTH_COOKIE, portalOrigin } from "@/modules/robylon/oauth";

// Robylon sends the person back here after they sign in and pick the workspace. Saves the connection under their name.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const origin = portalOrigin(req);
  const back = (q: string) => { const r = NextResponse.redirect(`${origin}/roster?robylon_${q}`); r.cookies.delete({ name: OAUTH_COOKIE, path: "/api/robylon" }); return r; };
  const session = await getSession();
  if (!session) return NextResponse.redirect(`${origin}/login`);
  const q = new URL(req.url).searchParams;
  if (q.get("error")) return back(`connect_error=${encodeURIComponent(q.get("error_description") ?? "Robylon sign-in was cancelled.")}`);
  try {
    const { clientId, tokens } = await finishConnect(session.name, (await cookies()).get(OAUTH_COOKIE)?.value, q.get("code") ?? "", q.get("state") ?? "");
    await saveConnection(session.name, clientId, tokens);
    return back("connected=1");
  } catch (e) {
    return back(`connect_error=${encodeURIComponent(e instanceof Error ? e.message : "Could not finish the Robylon sign-in.")}`);
  }
}
