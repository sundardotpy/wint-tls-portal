// Runs one action: checks everything, writes the audit row, sends the request, records how it went. The database and the network are passed
// in, so this is tested without either. Never logs or returns the auth code.
import { actionByKey, buildRequest, targetOf, validateAuth, validateFields } from "./registry";

export type Deps = {
  fetch: typeof fetch;
  /** Writes the audit row before the request. Returns its id, or null when it could not be written. */
  begin: (e: { who: string; action: string; target: string }) => Promise<number | null>;
  finish: (id: number, r: { ok: boolean; status: number; detail: string }) => Promise<void>;
  /** The shared admin API secret, for the actions that need it. */
  secret: () => Promise<string | undefined>;
  /** Actions an admin has paused. */
  paused: string[];
};
export type RunInput = { who: string; action: string; fields: Record<string, unknown>; auth: { agentId?: unknown; token?: unknown } };
export type RunResult = { error: string; status: number } | { upstream: Response };

const fail = (status: number, error: string): RunResult => ({ error, status });
const TIMEOUT_MS = 30_000;

export async function runAction(input: RunInput, d: Deps): Promise<RunResult> {
  const def = actionByKey(input.action);
  if (!def) return fail(404, "That is not an action this page runs.");
  if (d.paused.includes(def.key)) return fail(403, "An admin has paused this action. Nothing was sent.");
  const auth = validateAuth(input.auth);
  if (!auth.ok) return fail(400, auth.error);
  const v = validateFields(def, input.fields);
  if (!v.ok) return fail(400, v.error);
  let secret: string | undefined;
  if (def.secret) {
    secret = await d.secret();
    if (!secret) return fail(503, "The shared admin API secret is not set. Ask an admin to add it under Admin > Connections.");
  }

  // A changing action leaves a trace first, and does not run without one.
  const id = await d.begin({ who: input.who, action: def.key, target: targetOf(def, v.values) });
  if (id === null && def.changes) return fail(503, "The audit log could not be written, so nothing was sent. Try again.");

  const req = buildRequest(def, v.values, auth.auth, secret);
  let res: Response;
  try {
    // redirect: "manual", so the auth code is never forwarded to wherever a redirect points
    res = await d.fetch(req.url, { method: req.method, headers: req.headers, body: req.body, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    if (id !== null) await d.finish(id, { ok: false, status: 0, detail: "could not reach Wint" });
    return fail(502, "Could not reach Wint. Nothing may have been changed: check before trying again.");
  }
  const redirected = res.status >= 300 && res.status < 400;
  if (id !== null) await d.finish(id, { ok: res.ok, status: res.status, detail: redirected ? "redirected" : res.statusText || "" });
  if (redirected) return fail(502, "Wint redirected the request, which this page does not follow.");
  return { upstream: res };
}
