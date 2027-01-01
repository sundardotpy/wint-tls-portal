// Checks saving a control against an in-memory admin_settings: it is refused without the admin unlock, checked, read back by getControls, and reset.
import { beforeEach, describe, expect, it, vi } from "vitest";

const rows = new Map<string, { value_enc: string; updated_by: string }>();
let admin: string | null = "Asha";
vi.stubEnv("SESSION_SECRET", "test-only-secret-0123456789");
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/core/admin", () => ({ requireAdmin: async () => { if (!admin) throw new Error("Admin password required."); return admin; }, unlockAdmin: vi.fn(), lockAdmin: vi.fn() }));
vi.mock("@/core/db", () => ({ pool: { query: async (sql: string, p: string[] = []) => {
  if (sql.includes("insert into admin_settings")) rows.set(p[0], { value_enc: p[1], updated_by: p[2] });
  else if (sql.startsWith("delete from admin_settings")) rows.delete(p[0]);
  else return { rows: [...rows].map(([key, r]) => ({ key, ...r, updated_at: "2026-12-26T04:11:00Z" })) };
  return { rows: [] };
} } }));

const { saveControl, runPeopleCheck, runRosterSync } = await import("./actions");
const { getControls, settingStatuses } = await import("@/core/config");

describe("saveControl", () => {
  beforeEach(() => { rows.clear(); admin = "Asha"; });

  it("writes nothing without the admin unlock", async () => {
    admin = null;
    await expect(saveControl("CHAT_CAP", "9")).rejects.toThrow("Admin password");
    await expect(runRosterSync()).rejects.toThrow("Admin password");
    await expect(runPeopleCheck()).rejects.toThrow("Admin password");
    expect(rows.size).toBe(0);
  });
  it("saves a checked value the pages then read, with who saved it, and resets to the default", async () => {
    expect(await saveControl("CHAT_CAP", "9")).toMatchObject({ ok: true });
    expect((await getControls()).CHAT_CAP).toBe(9);
    expect((await settingStatuses()).CHAT_CAP).toMatchObject({ source: "admin", value: "9", by: "Asha" });
    expect(await saveControl("CHAT_CAP", null)).toMatchObject({ ok: true });
    expect((await getControls()).CHAT_CAP).toBe(7);
  });
  it("refuses a bad value, an unknown control and a key that is not a control", async () => {
    for (const [k, v] of [["CHAT_CAP", "900"], ["NOPE", "1"], ["OPENCODE_API_KEY", "sk-1234567890"]]) expect((await saveControl(k, v)).ok).toBe(false);
    expect(rows.size).toBe(0);
  });
  it("refuses slot hours that clash with the saved ones, on a reset too", async () => {
    expect((await saveControl("SLOT_EVENING_END", "18:00")).ok).toBe(false);
    await saveControl("SLOT_END", "14:00");
    await saveControl("SLOT_EVENING_END", "15:00");
    expect((await saveControl("SLOT_END", null)).ok).toBe(false);
    expect((await getControls()).SLOT_END).toBe("14:00");
  });
  it("never returns a secret", async () => {
    vi.stubEnv("OPENCODE_API_KEY", "sk-very-secret-value");
    expect(JSON.stringify(await settingStatuses())).not.toContain("very-secret");
  });
});
