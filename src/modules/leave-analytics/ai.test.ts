import { afterEach, describe, expect, it, vi } from "vitest";
import { askOllama } from "./ai";

const reply = (content: string, status = 200) => vi.fn(async () => new Response(JSON.stringify({ message: { content } }), { status }));

describe("askOllama", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("needs a key", async () => {
    expect(await askOllama({} as never, undefined)).toMatchObject({ ok: false });
  });

  it("parses a fenced JSON answer and fills defaults", async () => {
    const f = reply('```json\n{"headline":"Busy Monday","forecast":[{"date":"2026-10-05","level":"huge","expected":"4","note":"x"}],"patterns":[{"title":"t","detail":"d"}]}\n```');
    vi.stubGlobal("fetch", f);
    const r = await askOllama({} as never, "k");
    expect(r).toMatchObject({ ok: true, result: { headline: "Busy Monday", forecast: [{ level: "normal", expected: 4 }], patterns: [{ people: [] }], actions: [] } });
    const call = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe("https://ollama.com/api/chat");
    expect((call[1].headers as Record<string, string>).Authorization).toBe("Bearer k");
  });

  it("reports a rejected key and unreadable output", async () => {
    vi.stubGlobal("fetch", reply("", 401));
    expect(await askOllama({} as never, "k")).toMatchObject({ ok: false, error: expect.stringContaining("rejected") });
    vi.stubGlobal("fetch", reply("not json"));
    expect(await askOllama({} as never, "k")).toMatchObject({ ok: false, error: expect.stringContaining("shape") });
  });
});
