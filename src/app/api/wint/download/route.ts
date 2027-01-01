// GET /api/wint/download?url=...: fetches a signed S3 document for the signed-in TL and sends it as an attachment,
// so clicking the link saves the file instead of opening it in a tab.
import { NextResponse } from "next/server";
import { getSession } from "@/core/auth";
import { allowedDownloadUrl, fileNameFromUrl } from "@/modules/wint-actions/download";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });
  const url = allowedDownloadUrl(new URL(req.url).searchParams.get("url"));
  if (!url) return NextResponse.json({ error: "That is not a document link this page can download." }, { status: 400 });

  let res: Response;
  try {
    res = await fetch(url, { method: "GET", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(30_000) });
  } catch {
    return NextResponse.json({ error: "Could not reach the document. The link may have expired." }, { status: 502 });
  }
  if (!res.ok) return NextResponse.json({ error: `The document link said ${res.status}. It may have expired.` }, { status: res.status === 404 ? 404 : 502 });

  const name = fileNameFromUrl(url).replace(/[^\x20-\x7e]|["\\\r\n]/g, "_");
  const headers = new Headers({ "cache-control": "no-store", "content-disposition": `attachment; filename="${name}"` });
  const type = res.headers.get("content-type");
  const length = res.headers.get("content-length");
  if (type) headers.set("content-type", type);
  if (length) headers.set("content-length", length);
  return new Response(res.body, { status: 200, headers });
}
