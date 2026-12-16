import { describe, expect, it } from "vitest";
import { caseKey, identifierHint, parseIdentifiers } from "./identifiers";

describe("parseIdentifiers", () => {
  it("reads a phone number and keeps only the last four", () => {
    const { ids, values } = parseIdentifiers("check 9845465983");
    expect(ids).toEqual([{ handle: "primary", kind: "phone", label: "…5983" }]);
    expect(values.primary).toBe("9845465983");
  });
  it("reads a Robylon chat link", () => {
    const { ids } = parseIdentifiers("https://app.robylon.ai/unified-inbox/share/227122");
    expect(ids[0]).toEqual({ handle: "primary", kind: "robylon_ticket", label: "#227122" });
  });
  it("reads a Slack thread link and keeps the channel and the time stamp", () => {
    const { ids, values } = parseIdentifiers("https://wint-wealth.slack.com/archives/C04GPTW0H1S/p1797415128426029");
    expect(ids[0].kind).toBe("slack_thread");
    expect(values.primary).toBe("C04GPTW0H1S/1797415128426029");
  });
  it("reads a bare Robylon ticket number", () => {
    expect(parseIdentifiers("please look at #230068").ids[0]).toEqual({ handle: "primary", kind: "robylon_ticket", label: "#230068" });
  });
  it("reads a user id", () => {
    expect(parseIdentifiers("user id 2428027").ids[0]).toEqual({ handle: "primary", kind: "user_id", label: "user 2428027" });
  });
  it("keeps a phone number and a link as two handles", () => {
    const { ids } = parseIdentifiers("9845465983 / https://wint-wealth.slack.com/archives/C04GPTW0H1S/p1797415128426029");
    expect(ids.map((i) => i.kind)).toEqual(["phone", "slack_thread"]);
    expect(ids.map((i) => i.handle)).toEqual(["primary", "secondary_1"]);
  });
  it("does not read a customer name or a plain order number as an identifier", () => {
    expect(parseIdentifiers("order 3552100 for Mr Sharma").ids).toEqual([]);
  });
  it("gives back an empty set when nothing was typed", () => {
    expect(parseIdentifiers("")).toEqual({ ids: [], values: {} });
  });
  it("carries on from the handles already in use", () => {
    const { ids } = parseIdentifiers("9845465983", 2);
    expect(ids[0].handle).toBe("secondary_2");
  });
});

describe("caseKey", () => {
  it("joins the masked handles into one line", () => {
    expect(caseKey("9845465983 and #230068")).toBe("…5983 · #230068");
  });
});

describe("identifierHint", () => {
  it("gives a ticket number the model can use", () => {
    const { ids } = parseIdentifiers("#230068");
    expect(identifierHint(ids)).toBe("primary = Robylon ticket 230068 (use this value)");
  });
  it("keeps a phone behind its handle", () => {
    const { ids } = parseIdentifiers("9845465983");
    expect(identifierHint(ids)).toBe("primary = phone (put the handle itself in the tool argument)");
  });
  it("gives the Slack channel and the whole timestamp", () => {
    const { ids } = parseIdentifiers("https://wint-wealth.slack.com/archives/C04GPTW0H1S/p1797415128426029");
    expect(identifierHint(ids)).toContain("C04GPTW0H1S 1797415128426029");
  });
  it("says none when nothing was typed", () => {
    expect(identifierHint([])).toBe("none");
  });
});
