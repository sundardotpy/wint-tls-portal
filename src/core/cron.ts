// The check every scheduled address makes first: "Authorization: Bearer <CRON_SECRET>". Null means let it through.
import "server-only";
import { NextResponse } from "next/server";
import { passwordMatches } from "./admin-pw";
import { getSetting } from "./config";

export async function cronRefusal(req: Request) {
  const secret = await getSetting("CRON_SECRET");
  if (!secret || secret.length < 16) return NextResponse.json({ ok: false, error: "CRON_SECRET is not set." }, { status: 503 });
  if (!passwordMatches(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return NextResponse.json({ ok: false, error: "Unauthorised." }, { status: 401 });
  return null;
}
