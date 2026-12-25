import { NextResponse } from "next/server";
import { adminUser } from "@/core/admin";
import { beginConnect, OAUTH_COOKIE, portalOrigin } from "@/modules/robylon/oauth";

// Admin > Connections > Connect Robylon lands here: sends the admin to Robylon's sign-in page.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const origin = portalOrigin(req);
  const back = (error: string) => NextResponse.redirect(`${origin}/admin?tab=connections&robylon_error=${encodeURIComponent(error)}`);
  const admin = await adminUser();
  if (!admin) return NextResponse.redirect(`${origin}/admin`);
  if (/^https?:\/\/localhost[:/]/.test(origin)) { // Robylon refuses "localhost" as a callback address but takes 127.0.0.1
    return back(`Robylon does not accept localhost for the sign-in return. Open the portal at ${origin.replace("//localhost", "//127.0.0.1")} and connect from there.`);
  }
  try {
    const { url, cookie } = await beginConnect(admin, origin);
    const res = NextResponse.redirect(url);
    res.cookies.set(OAUTH_COOKIE, cookie, { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https"), path: "/api/robylon", maxAge: 600 });
    return res;
  } catch (e) {
    return back(e instanceof Error ? e.message : "Could not start the Robylon sign-in.");
  }
}
