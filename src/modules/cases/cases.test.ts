import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mask, unmask } from "./mask";
import { findContacts } from "./contacts";
import { makeMatcher } from "./search";
import { parseThreadLink, plainText, verifySlack } from "./slack";

describe("mask", () => {
  const raw = "PAN ABCDE1234F, call 9876543210 or +91 9123456789, a/c 123456789012, mail a.b@x.com, KYC on 2026-10-08, ABCDE1234F again";
  it("hides sensitive values, keeps dates, and puts them back", () => {
    const { text, map } = mask(raw);
    for (const secret of ["ABCDE1234F", "9876543210", "9123456789", "123456789012", "a.b@x.com"]) expect(text).not.toContain(secret);
    expect(text).toContain("2026-10-08");
    expect(text.match(/\[PAN_1\]/g)).toHaveLength(2); // same value, same token
    expect(unmask(text, map)).toBe(raw);
  });
});

describe("slack", () => {
  it("parses links to the first message and to a reply", () => {
    expect(parseThreadLink("https://wint.slack.com/archives/C0123ABCD/p1712345678901234")).toEqual({ channel: "C0123ABCD", threadTs: "1712345678.901234" });
    expect(parseThreadLink("https://wint.slack.com/archives/C0123ABCD/p1712345999000100?thread_ts=1712345678.901234&cid=C0123ABCD")).toEqual({ channel: "C0123ABCD", threadTs: "1712345678.901234" });
    expect(parseThreadLink("https://evil.com/archives/C0123ABCD/p1712345678901234")).toBeNull();
    expect(parseThreadLink("nope")).toBeNull();
  });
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

describe("makeMatcher", () => {
  const hay = "KYC rejected for Ravi 9876543210 ravi.k@gmail.com #escalations";
  it("matches partial words, regex, and survives bad regex", () => {
    expect(makeMatcher("kyc ravi")(hay)).toBe(true);
    expect(makeMatcher("98765")(hay)).toBe(true);
    expect(makeMatcher("esign|kyc")(hay)).toBe(true);
    expect(makeMatcher("kyc nothere")(hay)).toBe(false);
    expect(makeMatcher("(unclosed")("a (unclosed b")).toBe(true);
    expect(makeMatcher("")(hay)).toBe(true);
  });
});

describe("toCsv", () => {
  it("quotes commas, quotes and newlines", async () => {
    const { toCsv } = await import("./export");
    expect(toCsv([["a,b", 'say "hi"', "x\ny", 3]])).toBe('﻿"a,b","say ""hi""","x\ny","3"');
  });
});

describe("cleanTitle", () => {
  it("takes the tagged title, the last one when thinking mentions the tag", async () => {
    const { cleanTitle } = await import("./title");
    expect(cleanTitle("<title>KYC rejected after PAN name mismatch</title>")).toBe("KYC rejected after PAN name mismatch");
    expect(cleanTitle("I should wrap it in <title> tags.\n<title>Bond sale blocked on app</title>")).toBe("Bond sale blocked on app");
    expect(cleanTitle("\n\nTDS mismatch in Form 26AS")).toBe("TDS mismatch in Form 26AS");
  });
  it("rejects thinking and sentences", async () => {
    const { cleanTitle } = await import("./title");
    expect(cleanTitle("The user wants a short title for this case.\nLet me read the messages first.")).toBeNull();
    expect(cleanTitle("Okay, so the customer cannot sell bonds. I need to write a title.")).toBeNull();
    expect(cleanTitle("<title>Let me think about the title</title>")).toBeNull();
    expect(cleanTitle("x".repeat(90))).toBeNull();
    expect(cleanTitle("")).toBeNull();
  });
  it("rejects a title that has nothing to do with the case", async () => {
    const { cleanTitle } = await import("./title");
    const src = "Customer cannot sell bonds bought on an external platform";
    expect(cleanTitle("User Safety: safe", src)).toBeNull();
    expect(cleanTitle("<title>External bonds not sellable on app</title>", src)).toBe("External bonds not sellable on app");
    expect(cleanTitle("Weather report for Mumbai", src)).toBeNull();
  });
  it("falls back to the first line of the first message", async () => {
    const { fallbackTitle } = await import("./title");
    expect(fallbackTitle("\n*Raised by:* Asha\nCustomer stuck")).toBe("Raised by: Asha");
    expect(fallbackTitle("")).toBe("Untitled case");
  });
});
