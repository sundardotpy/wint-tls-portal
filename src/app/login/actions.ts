"use server";
// Server actions for sign in and sign out. Checks the shared ACCESS_KEY (rate limited per client), starts the session
// cookie, and on sign out clears the session and the hidden-tabs cookie.

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { HIDDEN_TABS_COOKIE } from "@/modules/registry";
import { createSession, destroySession, recordFailure, tooManyAttempts } from "@/core/auth";

export type LoginState = { error?: string; name?: string };

function sameKey(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const expected = process.env.ACCESS_KEY;
  if (!expected) return { error: "ACCESS_KEY is not set on the server." };
  const h = await headers();
  const client = h.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (tooManyAttempts(client)) return { error: "Too many wrong attempts. Try again in 10 minutes.", name: String(form.get("name") ?? "") };

  const key = String(form.get("key") ?? "").trim();
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "Pick your name." };
  if (!sameKey(key, expected)) {
    recordFailure(client);
    return { error: "That key is not right.", name };
  }
  await createSession(name);
  redirect("/roster");
}

export async function logout() {
  await destroySession();
  (await cookies()).delete(HIDDEN_TABS_COOKIE); // every tab comes back after signing out
  redirect("/login");
}
