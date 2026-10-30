// The admin password gate. It sits on top of the normal team login: the page and every admin server action check it.
// ADMIN_PASSWORD comes from the environment only (never the database, never the source); with none set the admin area is off.
// Unlocking sets a signed 8-hour cookie tied to the signed-in name, and wrong tries are limited like the team login.
import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getSession, recordFailure, tooManyAttempts } from "./auth";
import { passwordMatches } from "./admin-pw";

export const ADMIN_COOKIE = "wtl_admin";
const MAX_AGE = 60 * 60 * 8;
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set (16+ characters)");
  return new TextEncoder().encode("admin:" + s);
};

export const adminEnabled = () => Boolean(process.env.ADMIN_PASSWORD);

/** The signed-in name when the admin area is unlocked for them, else null. */
export async function adminUser(): Promise<string | null> {
  const session = await getSession();
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!session || !token || !adminEnabled()) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.adm === session.name ? session.name : null;
  } catch {
    return null;
  }
}

/** For every admin server action: refuses unless the area is unlocked. A page check alone is not enough, actions can be called directly. */
export async function requireAdmin(): Promise<string> {
  const name = await adminUser();
  if (!name) throw new Error("Admin password required.");
  return name;
}

export async function unlockAdmin(password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Sign in to the portal first." };
  if (!adminEnabled()) return { ok: false, error: "The admin area is switched off. Set ADMIN_PASSWORD on the server." };
  const client = `admin:${session.name}`;
  if (tooManyAttempts(client)) return { ok: false, error: "Too many wrong tries. Wait 10 minutes." };
  if (!passwordMatches(password, process.env.ADMIN_PASSWORD)) { recordFailure(client); return { ok: false, error: "Wrong password." }; }
  const token = await new SignJWT({ adm: session.name }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(secret());
  (await cookies()).set(ADMIN_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIE !== "1", path: "/", maxAge: MAX_AGE });
  return { ok: true };
}

export async function lockAdmin() {
  (await cookies()).delete(ADMIN_COOKIE);
}
