import { describe, expect, it } from "vitest";
import { maskEmail, maskPhone, maskText, stripNotes } from "./mask";

describe("maskText", () => {
  it("keeps the last four digits of a phone number", () => {
    expect(maskText("call me on 9845465983 today").text).toBe("call me on …5983 today");
    expect(maskText("+91 98454 65983").text).toBe("…5983");
  });
  it("keeps the first letter of an email", () => {
    expect(maskText("sunny@gmail.com").text).toBe("s…@gmail.com");
  });
  it("keeps the last four characters of a PAN regardless of case", () => {
    expect(maskText("PAN ABCDE1234F").text).toBe("PAN …234F");
    expect(maskText("pan abcde1234f").text).toBe("pan …234F");
  });
  it("preserves public bond ISINs and Slack timestamps/links", () => {
    expect(maskText("INE123A00001").text).toBe("INE123A00001");
    expect(maskText("ts 1797415128.426029").text).toBe("ts 1797415128.426029");
    expect(maskText("https://wint-wealth.slack.com/archives/C04GPTW0H1S/p1797415128426029").text)
      .toBe("https://wint-wealth.slack.com/archives/C04GPTW0H1S/p1797415128426029");
  });
  it("preserves labeled order/UTR references while masking raw bank accounts", () => {
    expect(maskText("UTR 123456789012 and account 987654321012").text).toBe("UTR 123456789012 and account …1012");
  });
  it("redacts anything shaped like a token and counts it", () => {
    const { text, tokens } = maskText("note sk-abcdefghijklmnopqrst and xoxb-1234567890-abcdef");
    expect(text).not.toContain("sk-abcdefghijklmnopqrst");
    expect(text).not.toContain("xoxb-1234567890");
    expect(tokens).toBe(2);
  });
  it("leaves a short order number alone", () => {
    expect(maskText("order 3552100").text).toBe("order 3552100");
  });
});

describe("mask helpers", () => {
  it("masks a phone and an email", () => {
    expect(maskPhone("+91 98454 65983")).toBe("…5983");
    expect(maskEmail("sunny@gmail.com")).toBe("s…@gmail.com");
  });
  it("never returns a full email", () => expect(maskEmail("a@b.com")).not.toContain("a@b.com"));
});

describe("stripNotes", () => {
  it("drops internal notes and says how many it dropped", () => {
    const { turns, withheld } = stripNotes([
      { text: "customer asked about interest", author: "bot" },
      { internal_notes: "token sk-abcdefghijklmnopqrst" },
    ]);
    expect(withheld).toBe(1);
    expect(turns[1]).toEqual({});
    expect(turns[0].text).toBe("customer asked about interest");
  });
  it("keeps everything when there are no notes", () => {
    const { turns, withheld } = stripNotes([{ text: "hello" }]);
    expect(withheld).toBe(0);
    expect(turns).toEqual([{ text: "hello" }]);
  });
});
