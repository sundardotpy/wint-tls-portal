import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { beginConnect, OAUTH_COOKIE, portalOrigin } from "@/modules/robylon/oauth";

// Settings > Robylon > Connect lands here: sends the signed-in person to Robylon's sign-in page.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const origin = portalOrigin(req);
  const session = await getSession();
  if (!session) return NextResponse.redirect(`${origin}/login`);
  if (/^https?:\/\/localhost[:/]/.test(origin)) { // Robylon refuses "localhost" as a callback address but takes 127.0.0.1
    const loop = origin.replace("//localhost", "//127.0.0.1");
    return NextResponse.redirect(`${origin}/roster?robylon_connect_error=${encodeURIComponent(`Robylon does not accept localhost for the sign-in return. Open the portal at ${loop} and connect from there.`)}`);
  }
  try {
    const { url, cookie } = await beginConnect(session.name, origin);
    const res = NextResponse.redirect(url);
    res.cookies.set(OAUTH_COOKIE, cookie, { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https"), path: "/api/robylon", maxAge: 600 });
    return res;
  } catch (e) {
    return NextResponse.redirect(`${origin}/roster?robylon_connect_error=${encodeURIComponent(e instanceof Error ? e.message : "Could not start the Robylon sign-in.")}`);
  }
}
