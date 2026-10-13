// "Connect Robylon": the OAuth sign-in a person does once in Settings (authorization code with PKCE, client registered on the fly).
// /api/robylon/connect registers a client, parks the PKCE verifier in a short signed cookie and sends the person to Robylon;
// /api/robylon/callback checks the cookie, swaps the code for tokens and saves them under the signed-in name.
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { BASE, RESOURCE } from "./connection";
export { portalOrigin } from "./origin";

export const OAUTH_COOKIE = "wtl_rb_oauth";
const b64 = (b: Buffer) => b.toString("base64url");
const key = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set (16+ characters)");
  return new TextEncoder().encode(s);
};

type Pending = { v: string; s: string; c: string; r: string; u: string };

/** Registers a client and returns the Robylon sign-in URL plus the cookie value to remember the attempt. */
export async function beginConnect(user: string, origin: string): Promise<{ url: string; cookie: string }> {
  const redirect = `${origin}/api/robylon/callback`;
  const reg = await (await fetch(`${BASE}/mcp/oauth/register`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "Wint TL Portal", redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: "robylon:read" }),
  })).json().catch(() => null);
  if (!reg?.client_id) throw new Error(`Robylon would not register this portal for sign-in${reg?.error_description ? `: ${reg.error_description}` : ""}.`);
  const verifier = b64(randomBytes(32)), state = b64(randomBytes(12));
  const url = `${BASE}/mcp/oauth/authorize?` + new URLSearchParams({
    response_type: "code", client_id: reg.client_id, redirect_uri: redirect, scope: "robylon:read",
    code_challenge: b64(createHash("sha256").update(verifier).digest()), code_challenge_method: "S256", state, resource: RESOURCE,
  });
  const cookie = await new SignJWT({ v: verifier, s: state, c: reg.client_id, r: redirect, u: user } satisfies Pending)
    .setProtectedHeader({ alg: "HS256" }).setExpirationTime("10m").sign(key());
  return { url, cookie };
}

/** Checks the cookie and the state, then trades the code for tokens. Returns them with the client id to save. */
export async function finishConnect(user: string, cookie: string | undefined, code: string, state: string) {
  let p: Pending;
  try { p = (await jwtVerify(cookie ?? "", key())).payload as unknown as Pending; } catch { throw new Error("The sign-in took too long or was opened in another browser. Start again from Settings."); }
  if (p.s !== state || p.u !== user) throw new Error("This sign-in did not start from your session. Start again from Settings.");
  const res = await fetch(`${BASE}/mcp/oauth/token`, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: p.r, client_id: p.c, code_verifier: p.v, resource: RESOURCE }),
  });
  const t = await res.json().catch(() => null);
  if (!t?.access_token || !t.refresh_token) throw new Error("Robylon did not give back a sign-in. Try connecting again.");
  return { clientId: p.c, tokens: { access_token: t.access_token as string, refresh_token: t.refresh_token as string, expires_in: t.expires_in as number | undefined } };
}
