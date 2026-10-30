// The portal address as the browser sees it (no server-only imports, so it can be unit tested).
/** The address the browser used to reach the portal: the callback must come back to the same host (the cookie is per host). */
export function portalOrigin(req: Request): string {
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return (process.env.PORTAL_BASE_URL ?? new URL(req.url).origin).replace(/\/$/, "");
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  return `${h.get("x-forwarded-proto") ?? (local ? "http" : "https")}://${host}`;
}
