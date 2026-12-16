import { describe, expect, it } from "vitest";
import { maskEmail, maskPhone, maskText, stripNotes } from "./mask";

describe("maskText", () => {
  it("keeps the last four digits of a phone number", () => {
    expect(maskText("call me on 9845465983 today").text).toBe("call me on …5983 today");
  });
  it("keeps the last four digits of a spaced phone number", () => {
    expect(maskText("98454 65983").text).toBe("…5983");
  });
  it("keeps the first letter of an email", () => {
    expect(maskText("sunny@gmail.com").text).toBe("s…@gmail.com");
  });
  it("keeps the last four characters of a PAN", () => {
    expect(maskText("PAN ABCDE1234F").text).toBe("PAN …234F");
  });
  it("keeps the last four characters of an ISIN", () => {
    expect(maskText("INE123A00001").text).toBe("…0001");
  });
  it("keeps the last four digits of a long account number", () => {
    expect(maskText("account 123456789012").text).toBe("account …9012");
  });
  it("redacts anything shaped like a token and counts it", () => {
    const { text, tokens } = maskText("note sk-abcdefghijklmnopqrst and xoxb-1234567890-abcdef");
    expect(text).not.toContain("sk-abcdefghijklmnopqrst");
    expect(text).not.toContain("xoxb-1234567890");
    expect(tokens).toBe(2);
  });
  it("leaves an order number alone", () => {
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
