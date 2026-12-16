import { describe, expect, it } from "vitest";
import { caseKey, identifierHint, mergeIdentifiers, parseIdentifiers } from "./identifiers";

describe("parseIdentifiers", () => {
  it("reads a phone number and keeps only the last four", () => {
    const { ids, values } = parseIdentifiers("check 9845465983");
    expect(ids).toEqual([{ handle: "primary", kind: "phone", label: "…5983" }]);
    expect(values.primary).toBe("9845465983");
  });
  it("reads spaced +91 phone numbers and lowercase PANs", () => {
    const { ids, values } = parseIdentifiers("phone +91 98454 65983 and pan abcde1234f");
    expect(ids.map((i) => i.kind)).toEqual(["phone", "pan"]);
    expect(values.primary).toBe("9845465983");
    expect(values.secondary_1).toBe("ABCDE1234F");
  });
  it("reads multiple phones in the same text", () => {
    const { ids } = parseIdentifiers("first 9845465983 second 9876543210");
    expect(ids).toHaveLength(2);
    expect(ids.map((i) => i.label)).toEqual(["…5983", "…3210"]);
  });
  it("reads a Robylon chat link (numeric and UUID)", () => {
    expect(parseIdentifiers("https://app.robylon.ai/unified-inbox/share/227122").ids[0])
      .toEqual({ handle: "primary", kind: "robylon_ticket", label: "#227122" });
    expect(parseIdentifiers("https://app.robylon.ai/conversations/9a1b2c3d-1234-5678-9abc-def012345678").ids[0].kind)
      .toBe("robylon_ticket");
  });
  it("reads a Slack thread link and normalises ts with a dot", () => {
    const { ids, values } = parseIdentifiers("https://wint-wealth.slack.com/archives/C04GPTW0H1S/p1797415128426029");
    expect(ids[0].kind).toBe("slack_thread");
    expect(values.primary).toBe("C04GPTW0H1S/1797415128.426029");
  });
  it("reads a bare Robylon ticket number and user id", () => {
    expect(parseIdentifiers("please look at #230068").ids[0]).toEqual({ handle: "primary", kind: "robylon_ticket", label: "#230068" });
    expect(parseIdentifiers("user id 2428027").ids[0]).toEqual({ handle: "primary", kind: "user_id", label: "user 2428027" });
  });
  it("carries on from the handles already in use", () => {
    const { ids } = parseIdentifiers("9845465983", 2);
    expect(ids[0].handle).toBe("secondary_2");
  });
});

describe("mergeIdentifiers", () => {
  it("preserves primary and appends only genuinely new identifiers", () => {
    const first = parseIdentifiers("9845465983");
    const merged = mergeIdentifiers(first.values, "9845465983 and ramesh@example.com");
    expect(merged.values).toEqual({ primary: "9845465983", secondary_1: "ramesh@example.com" });
    expect(merged.added).toHaveLength(1);
    expect(merged.added[0].handle).toBe("secondary_1");
  });
});

describe("caseKey", () => {
  it("joins the masked handles into one line", () => {
    expect(caseKey("9845465983 and #230068")).toBe("…5983 · #230068");
  });
  it("falls back to a trimmed issue summary when no identifier was typed", () => {
    expect(caseKey("FD maturity not credited for user")).toBe("FD maturity not credited for user");
  });
});

describe("identifierHint", () => {
  it("gives a ticket number the model can use", () => {
    const { ids } = parseIdentifiers("#230068");
    expect(identifierHint(ids)).toBe("primary = Robylon ticket 230068 (use this value)");
  });
  it("keeps a phone behind its handle", () => {
    const { ids } = parseIdentifiers("9845465983");
    expect(identifierHint(ids)).toBe("primary = phone (put {{primary}} or primary in the tool argument)");
  });
  it("says none when nothing was typed", () => {
    expect(identifierHint([])).toBe("none");
  });
});
