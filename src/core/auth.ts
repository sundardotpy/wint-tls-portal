import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

// Beta access: one shared key (ACCESS_KEY), no accounts. The login also records
// which TL is using the app so overrides can say who made them.
export const SESSION_COOKIE = "wtl_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set (16+ characters)");
  return new TextEncoder().encode(s);
}

export type Session = { name: string };

export async function createSession(name: string) {
  const token = await new SignJWT({ name })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIE !== "1",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return typeof payload.name === "string" ? { name: payload.name } : null;
  } catch {
    return null;
  }
}

/** For pages and server actions: bounce to /login when there is no valid session. */
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

// Simple in-memory limiter for wrong keys: 5 tries per 10 minutes per client.
const attempts = new Map<string, { n: number; reset: number }>();
export function tooManyAttempts(client: string): boolean {
  const now = Date.now();
  const a = attempts.get(client);
  if (!a || a.reset < now) return false;
  return a.n >= 5;
}
export function recordFailure(client: string) {
  const now = Date.now();
  const a = attempts.get(client);
  if (!a || a.reset < now) attempts.set(client, { n: 1, reset: now + 10 * 60_000 });
  else a.n += 1;
}
