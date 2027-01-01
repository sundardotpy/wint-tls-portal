// Checks the runner: nothing is sent on bad input or a missing audit row, the audit row is written first, and the token never leaks.
import { describe, expect, it, vi } from "vitest";
import { downloadDocument, runAction, type Deps, type RunInput } from "./runner";

function deps(over: Partial<Deps> = {}) {
  const calls: { begin: unknown[]; finish: unknown[]; fetch: [string, RequestInit][] } = { begin: [], finish: [], fetch: [] };
  const d: Deps = {
    fetch: vi.fn(async (url: string | URL | Request, init?: RequestInit) => { calls.fetch.push([String(url), init!]); return new Response('{"ok":true}', { status: 200, statusText: "OK", headers: { "content-type": "application/json" } }); }) as unknown as typeof fetch,
    begin: async (e) => { calls.begin.push(e); return 7; },
    finish: async (id, r) => { calls.finish.push([id, r]); },
    secret: async () => "shared-secret",
    paused: [],
    ...over,
  };
  return { d, calls };
}
const input = (o: Partial<RunInput> = {}): RunInput => ({ who: "Sundar", action: "kyc", fields: { userId: "2690082" }, auth: { agentId: "333", token: "tok-SECRET" }, ...o });

describe("runAction", () => {
  it("logs first, sends the request, then records the status, and returns the upstream answer", async () => {
    const { d, calls } = deps();
    const r = await runAction(input(), d);
    expect("upstream" in r && r.upstream.status).toBe(200);
    expect(calls.begin).toEqual([{ who: "Sundar", action: "kyc", target: "2690082" }]);
    expect(calls.fetch[0][0]).toBe("https://elb.api.wintwealth.com/admin/kyc/users/2690082/delete?agentId=333");
    expect(calls.fetch[0][1].method).toBe("DELETE");
    expect(calls.finish).toEqual([[7, { ok: true, status: 200, detail: "OK" }]]);
  });
  it("never writes the auth code into the log, and does not follow redirects", async () => {
    const { d, calls } = deps();
    await runAction(input(), d);
    expect(JSON.stringify([calls.begin, calls.finish])).not.toContain("tok-SECRET");
    expect(calls.fetch[0][1].redirect).toBe("manual");
  });
  it("sends nothing on bad input, a missing auth code, or an unknown action", async () => {
    for (const bad of [input({ fields: { userId: "1x" } }), input({ auth: { agentId: "333", token: "" } }), input({ action: "drop-table" })]) {
      const { d, calls } = deps();
      const r = await runAction(bad, d);
      expect("error" in r).toBe(true);
      expect(calls.fetch).toHaveLength(0);
      expect(calls.begin).toHaveLength(0);
    }
  });
  it("sends and logs nothing for an action paused in Admin, and still runs the others", async () => {
    const { d, calls } = deps({ paused: ["kyc"] });
    expect(await runAction(input(), d)).toMatchObject({ status: 403 });
    expect([calls.fetch, calls.begin]).toEqual([[], []]);
    expect("upstream" in await runAction(input(), deps({ paused: ["something-else"] }).d)).toBe(true);
  });
  it("refuses a changing action when the audit row cannot be written, but still lets a report run", async () => {
    const a = deps({ begin: async () => null });
    expect(await runAction(input(), a.d)).toMatchObject({ status: 503 });
    expect(a.calls.fetch).toHaveLength(0);
    const b = deps({ begin: async () => null });
    expect("upstream" in (await runAction(input({ action: "master", fields: { userId: "1" } }), b.d))).toBe(true);
  });
  it("does not look up KYC documents when the audit row cannot be written", async () => {
    const { d, calls } = deps({ begin: async () => null });
    expect(await runAction(input({ action: "kycDocs", fields: { userId: "1" } }), d)).toMatchObject({ status: 503 });
    expect(calls.fetch).toHaveLength(0);
  });
  it("needs the shared secret for reactivation and sends it", async () => {
    const reactivate = input({ action: "reactivate", fields: { userId: "1", mobileNumber: "9008226810", email: "a@b.co" } });
    const none = deps({ secret: async () => undefined });
    expect(await runAction(reactivate, none.d)).toMatchObject({ status: 503 });
    expect(none.calls.fetch).toHaveLength(0);
    const ok = deps();
    await runAction(reactivate, ok.d);
    expect((ok.calls.fetch[0][1].headers as Record<string, string>)["admin-api-secret"]).toBe("shared-secret");
  });
  it("records a network failure and a redirect as failures", async () => {
    const down = deps({ fetch: (async () => { throw new Error("boom"); }) as unknown as typeof fetch });
    expect(await runAction(input(), down.d)).toMatchObject({ status: 502 });
    expect(down.calls.finish).toEqual([[7, { ok: false, status: 0, detail: "could not reach Wint" }]]);
    const redir = deps({ fetch: (async () => new Response(null, { status: 302, headers: { location: "https://evil.example" } })) as unknown as typeof fetch });
    expect(await runAction(input(), redir.d)).toMatchObject({ status: 502 });
    expect(redir.calls.finish).toEqual([[7, { ok: false, status: 302, detail: "redirected" }]]);
  });
});

describe("downloadDocument", () => {
  const url = "https://wobp-user-kyc-documents.s3.ap-south-1.amazonaws.com/abc/aadhaar/AADHAAR.pdf?X-Amz-Signature=SIGNED";
  const ask = (o: object = {}) => ({ who: "Sundar", userId: "1249422", url, ...o });

  it("logs who downloaded which file, without the signature, and returns the file", async () => {
    const { d, calls } = deps();
    expect("upstream" in (await downloadDocument(ask(), d))).toBe(true);
    expect(calls.begin).toEqual([{ who: "Sundar", action: "kycDocsDownload", target: "1249422" }]);
    expect(calls.finish).toEqual([[7, { ok: true, status: 200, detail: "/abc/aadhaar/AADHAAR.pdf" }]]);
    expect(calls.fetch[0][1].redirect).toBe("manual");
  });
  it("fetches nothing from another host, for a bad user ID, when paused, or without an audit row", async () => {
    for (const [req, over, status] of [
      [ask({ url: "https://checkip.amazonaws.com/" }), {}, 400], [ask({ userId: "1x" }), {}, 400], [ask({ userId: undefined }), {}, 400],
      [ask(), { paused: ["kycDocs"] }, 403], [ask(), { begin: async () => null }, 503],
    ] as [ReturnType<typeof ask>, Partial<Deps>, number][]) {
      const { d, calls } = deps(over);
      expect(await downloadDocument(req, d)).toMatchObject({ status });
      expect(calls.fetch).toHaveLength(0);
    }
  });
  it("says an expired link has expired, and logs it as failed", async () => {
    const { d, calls } = deps({ fetch: (async () => new Response("<Error/>", { status: 403 })) as unknown as typeof fetch });
    expect(await downloadDocument(ask(), d)).toMatchObject({ status: 502, error: expect.stringContaining("expired") });
    expect(calls.finish).toEqual([[7, { ok: false, status: 403, detail: "/abc/aadhaar/AADHAAR.pdf" }]]);
  });
});
