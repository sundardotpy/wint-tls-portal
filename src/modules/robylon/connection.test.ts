// Checks the shared Robylon sign-in: a live token is reused, an expiring one is refreshed once and saved, a refused one asks to reconnect.
import { afterEach, describe, expect, it, vi } from "vitest";

let row: Record<string, unknown> | null = null;
const sql: string[] = [];
const query = vi.fn(async (q: string) => { sql.push(q); return { rowCount: row ? 1 : 0, rows: row ? [row] : [] }; });
vi.mock("server-only", () => ({}));
vi.mock("@/core/db", () => ({ pool: { query, connect: async () => ({ query, release: () => {} }) } }));
vi.mock("@/core/ai-keys", () => ({ encryptKey: (s: string) => s, decryptKey: (s: string) => s }));

const { accessToken } = await import("./connection");
const signIn = (msLeft: number) => ({ client_id: "c", access_enc: "old", refresh_enc: "r1", expires_at: new Date(Date.now() + msLeft) });
const reply = (body: object, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("accessToken", () => {
  afterEach(() => { sql.length = 0; vi.unstubAllGlobals(); });

  it("reuses a token that is still good", async () => {
    row = signIn(600_000);
    const fetchFn = reply({});
    vi.stubGlobal("fetch", fetchFn);
    expect(await accessToken()).toBe("old");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("locks the row, refreshes an expiring token and saves it before committing", async () => {
    row = signIn(5_000);
    vi.stubGlobal("fetch", reply({ access_token: "new", refresh_token: "r2" }));
    expect(await accessToken()).toBe("new");
    expect(sql.map((q) => q.trim().split(/\s+/)[0])).toEqual(["begin", "select", "insert", "commit"]);
    expect(sql[1]).toContain("for update");
  });

  it("asks to reconnect when Robylon refuses the refresh, and when there is no sign-in", async () => {
    row = signIn(0);
    vi.stubGlobal("fetch", reply({ error: "invalid_grant" }, 400));
    await expect(accessToken()).rejects.toThrow("expired");
    expect(sql.at(-1)).toBe("rollback");
    row = null;
    await expect(accessToken()).rejects.toThrow("not connected");
  });
});
