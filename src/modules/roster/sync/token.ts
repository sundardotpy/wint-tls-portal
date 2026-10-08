// Bearer token check shared by the roster sync endpoints.
import { timingSafeEqual } from "node:crypto";

/** "Authorization: Bearer <token>" matches the expected token, compared in constant time. */
export function authorised(req: Request, token: string) {
  const got = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}
