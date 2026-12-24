import { describe, expect, it } from "vitest";
import { caseKey, hintFromValues, kindOf, mergeIdentifiers, parseIdentifiers } from "./identifiers";

describe("parseIdentifiers", () => {
  it("reads a phone number and keeps only the last four", () => {
    const { ids, values } = parseIdentifiers("check 9845465983");
    expect(ids).toEqual([{ handle: "mobile", kind: "phone", label: "…5983" }]);
    expect(values.mobile).toBe("9845465983");
  });
  it("reads spaced +91 phone numbers and lowercase PANs", () => {
    const { ids, values } = parseIdentifiers("phone +91 98454 65983 and pan abcde1234f");
    expect(ids.map((i) => i.kind)).toEqual(["phone", "pan"]);
    expect(values.mobile).toBe("9845465983");
    expect(values.pan).toBe("ABCDE1234F");
  });
  it("reads multiple phones in the same text", () => {
    const { ids } = parseIdentifiers("first 9845465983 second 9876543210");
    expect(ids).toHaveLength(2);
    expect(ids.map((i) => i.label)).toEqual(["…5983", "…3210"]);
  });
  it("reads a Robylon chat link (numeric and UUID)", () => {
    expect(parseIdentifiers("https://app.robylon.ai/unified-inbox/share/227122").ids[0])
      .toEqual({ handle: "ticket", kind: "robylon_ticket", label: "#227122" });
    expect(parseIdentifiers("https://app.robylon.ai/conversations/9a1b2c3d-1234-5678-9abc-def012345678").ids[0].kind)
      .toBe("robylon_ticket");
  });
  it("reads a Slack thread link and normalises ts with a dot", () => {
    const { ids, values } = parseIdentifiers("https://wint-wealth.slack.com/archives/C04GPTW0H1S/p1797415128426029");
    expect(ids[0].kind).toBe("slack_thread");
    expect(values.thread).toBe("C04GPTW0H1S/1797415128.426029");
  });
  it("reads a bare Robylon ticket number and user id", () => {
    expect(parseIdentifiers("please look at #230068").ids[0]).toEqual({ handle: "ticket", kind: "robylon_ticket", label: "#230068" });
    expect(parseIdentifiers("user id 2428027").ids[0]).toEqual({ handle: "userid", kind: "user_id", label: "user 2428027" });
  });
  it("reads the thread, not the one reply, from a reply's link", () => {
    expect(parseIdentifiers("https://wint-wealth.slack.com/archives/G04GPTW0H1S/p1797415999000100?thread_ts=1797415128.426029&cid=G04GPTW0H1S").values)
      .toEqual({ thread: "G04GPTW0H1S/1797415128.426029" });
  });
  it("reads an inbox link", () => {
    expect(parseIdentifiers("https://app.robylon.ai/inbox/all/9a1b2c3d-1234-5678-9abc-def012345678").values)
      .toEqual({ ticket: "9a1b2c3d-1234-5678-9abc-def012345678" });
  });
});

describe("mergeIdentifiers", () => {
  it("keeps the known ones and appends only genuinely new identifiers", () => {
    const first = parseIdentifiers("9845465983");
    const merged = mergeIdentifiers(first.values, "9845465983, 9876543210 and ramesh@example.com");
    expect(merged.values).toEqual({ mobile: "9845465983", mobile_2: "9876543210", email: "ramesh@example.com" });
    expect(merged.added).toHaveLength(2);
  });
});

describe("caseKey", () => {
  it("joins the masked handles into one line", () => {
    expect(caseKey("9845465983 and #230068")).toBe("…5983 · Chat #230068");
  });
  it("falls back to a trimmed issue summary when no identifier was typed", () => {
    expect(caseKey("FD maturity not credited for user")).toBe("FD maturity not credited for user");
  });
});

describe("hintFromValues", () => {
  it("gives a ticket number as it is and a phone only by its handle", () => {
    expect(hintFromValues({ ticket: "230068", mobile: "9845465983" }))
      .toBe("{{ticket}} = robylon ticket 230068, {{mobile}} = customer or staff phone …5983");
    expect(hintFromValues({})).toBe("none");
  });
  it("still reads chats saved with the old handle names", () => {
    expect(kindOf("primary", "9845465983")).toBe("phone");
    expect(kindOf("secondary_1", "C04GPTW0H1S/1797415128.426029")).toBe("slack_thread");
  });
});
