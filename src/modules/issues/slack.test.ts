// Checks the Slack signature, and that a thread is read as plain lines with the tagged message marked.
import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/core/config", () => ({ getSetting: async () => "x" }));
const { plain, raisesItem, signedBySlack, threadText } = await import("./slack");

const now = 1_798_000_000_000, secret = "test-secret", raw = '{"a":1}';
const headers = (ts: number | null, body = raw, key = secret) => new Headers({
  ...(ts !== null && { "x-slack-request-timestamp": String(ts) }), "x-slack-signature": `v0=${createHmac("sha256", key).update(`v0:${ts}:${body}`).digest("hex")}`,
});
const s = now / 1000;

describe("signedBySlack", () => {
  it("accepts Slack's own signature", () => expect(signedBySlack(raw, headers(s), secret, now)).toBe(true));
  it("refuses a wrong key, a changed body, an old one, a missing header and a missing secret", () => {
    expect(signedBySlack(raw, headers(s, raw, "other"), secret, now)).toBe(false);
    expect(signedBySlack(raw + " ", headers(s), secret, now)).toBe(false);
    expect(signedBySlack(raw, headers(s - 301), secret, now)).toBe(false);
    expect(signedBySlack(raw, headers(null), secret, now)).toBe(false);
    expect(signedBySlack(raw, new Headers({ "x-slack-request-timestamp": String(s) }), secret, now)).toBe(false);
    expect(signedBySlack(raw, headers(s), undefined, now)).toBe(false);
  });
});

it("reads a thread as names and plain text, and marks the tagged message", () => {
  const names = new Map([["U1", "Kriti"], ["U2", "Sundar"]]);
  expect(threadText([{ ts: "1", user: "U1", text: "chat <https://x.y/1|223032> is 0%", files: [{ name: "a.png" }] }, { ts: "2", user: "U3", text: "<@U2> pls" }, { ts: "3", bot_id: "B", text: "hi" }], names, "2"))
    .toBe("Kriti: chat https://x.y/1 is 0%\n[file attached, not readable]\n>>> Someone: @Sundar pls\nCX bot: hi");
  expect(plain("a &lt;b&gt; <!subteam^S1|@tls>", names)).toBe("a <b> @tls");
});

it("a request tags a handler or the bot, in a message, a reply or with a file, and nothing else counts", () => {
  const yes = (extra = {}) => raisesItem({ type: "message", user: "UTL", text: "hi <@USUNDAR> broken", ...extra }, ["USUNDAR", "USIVA", "UBOT", undefined, ""]);
  expect([yes(), yes({ text: "<@USIVA|Siva> look" }), yes({ text: "<@UBOT> look" }), yes({ subtype: "file_share" })]).toEqual([true, true, true, true]);
  expect([yes({ text: "hello <@UOTHER>" }), yes({ subtype: "message_changed" }), yes({ bot_id: "B1" }), yes({ type: "app_mention" })]).toEqual([false, false, false, false]);
});
