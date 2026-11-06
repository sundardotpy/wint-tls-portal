import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { findContacts } from "./contacts";
import { plainText, verifySlack } from "./slack";

describe("slack", () => {
  it("verifies signatures and rejects stale or forged ones", () => {
    const body = "{}", ts = "1700000000", secret = "s3cret";
    const sig = "v0=" + createHmac("sha256", secret).update(`v0:${ts}:${body}`).digest("hex");
    expect(verifySlack(body, ts, sig, secret, 1700000100)).toBe(true);
    expect(verifySlack(body, ts, sig, "other", 1700000100)).toBe(false);
    expect(verifySlack(body, ts, sig, secret, 1700001000)).toBe(false);
  });
  it("turns pings into plain text", () => {
    expect(plainText("<@U1ABC> look <!channel> <https://a.b|link> &amp; <#C1|ops>", () => "Asha")).toBe("@Asha look  link & #ops");
  });
});

describe("findContacts", () => {
  it("finds the customer's number and email, not staff", () => {
    expect(findContacts(["cc <mailto:ops@wintwealth.com|ops@wintwealth.com>", "customer Ravi, mobile +91 98765 43210, mail Ravi.K@Gmail.com"])).toEqual({ mobile: "9876543210", email: "ravi.k@gmail.com" });
    expect(findContacts(["a/c 123456789012 and ticket 9876543210123"])).toEqual({ mobile: null, email: null });
  });
});
