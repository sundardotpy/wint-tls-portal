import { describe, expect, it } from "vitest";
import { maskText } from "./mask";
import { isWriteTool, runPlan, sanitizeArgs } from "./sources";

/** A transcript in the shape a Robylon turn comes back in: customer data, a note field, a token. */
const transcript = [
  "Customer: my interest of 245.96 has not come, my mobile is 9845465983, mail me on ramesh.k@example.com",
  "Agent: your PAN ABCDE1234F and demat 123456789012 are on file, bond INE123A00001",
  "Internal note: connector key sk-abcdefghijklmnopqrstuvwx kept here for the sync",
  "Order 3552100 settled on 14 Dec, bank account 987654321012",
].join("\n");

describe("masking at both edges", () => {
  const masked = maskText(transcript);

  it("keeps no full phone number", () => {
    expect(masked.text).not.toContain("9845465983");
    expect(masked.text).toContain("…5983");
  });
  it("keeps no full email", () => {
    expect(masked.text).not.toContain("ramesh.k@example.com");
    expect(masked.text).toContain("r…@example.com");
  });
  it("keeps no full PAN or demat while keeping public bond ISINs", () => {
    expect(masked.text).not.toContain("ABCDE1234F");
    expect(masked.text).not.toContain("123456789012");
    expect(masked.text).toContain("INE123A00001");
  });
  it("keeps no bank account in the clear", () => {
    expect(masked.text).not.toContain("987654321012");
  });
  it("redacts the token and counts it", () => {
    expect(masked.text).not.toContain("sk-abcdefghijklmnopqrstuvwx");
    expect(masked.tokens).toBe(1);
  });
  it("leaves the case facts the analysis needs", () => {
    expect(masked.text).toContain("245.96");
    expect(masked.text).toContain("3552100");
  });
});

describe("the write denylist", () => {
  const writes = [
    "SLACK_SEND_MESSAGE", "SLACK_ADD_REACTION", "GMAIL_CREATE_DRAFT", "GMAIL_SEND_EMAIL",
    "CUSTOM_CX_QA_OPS_POST_KB_REVIEW", "CUSTOM_CX_QA_OPS_POST_TASK_VERDICT", "CUSTOM_CX_QA_OPS_POST_PROMPT_SUGGESTION",
    "CUSTOM_CX_QA_OPS_POST_GAP_CLASSIFICATIONS", "COMPOSIO_MULTI_EXECUTE_TOOL", "DRIVE_UPLOAD_FILE",
    "NOTION_CREATE_PAGE", "GITHUB_CREATE_AN_ISSUE", "SHEETS_UPDATE_SPREADSHEET", "SLACK_FOLLOW_THREAD",
    "COMPOSIO_MANAGE_CONNECTIONS", "COMPOSIO_SUBMIT_FEEDBACK", "NOTION_UPDATE_PAGE",
  ];
  const reads = [
    "SLACK_SEARCH_MESSAGES", "SLACK_FETCH_CONVERSATION_HISTORY", "SLACK_FETCH_MESSAGE_THREAD_FROM_A_CONVERSATION",
    "CUSTOM_ROBYLON_SEARCH_CONVERSATIONS", "CUSTOM_ROBYLON_GET_CONVERSATION", "CUSTOM_CX_QA_OPS_SEARCH_KB",
    "CUSTOM_CX_QA_OPS_GET_GAP_TOPIC", "COMPOSIO_SEARCH_TOOLS", "GITHUB_LIST_REPOS", "LIST_CLOSED_TICKETS",
  ];

  it("refuses every write slug", () => {
    for (const slug of writes) expect(isWriteTool(slug)).toBe(true);
  });
  it("allows every read slug", () => {
    for (const slug of reads) expect(isWriteTool(slug)).toBe(false);
  });
});

describe("internal notes", () => {
  it("never lets a call ask for them", () => {
    expect(sanitizeArgs({ include: ["transcript", "internal_notes"] })).toEqual({ include: ["transcript"] });
    expect(sanitizeArgs({ include: ["internal_notes"] })).toEqual({});
    expect(sanitizeArgs({ include: "internal_notes" })).toEqual({});
  });
  it("leaves the rest of the arguments alone", () => {
    expect(sanitizeArgs({ ticket_id: "230068", include: ["transcript"] })).toEqual({ ticket_id: "230068", include: ["transcript"] });
    expect(sanitizeArgs({ query: "interest" })).toEqual({ query: "interest" });
  });
});

describe("a tool that fails once", () => {
  it("is tried again and the second answer is kept", async () => {
    let calls = 0;
    const results = await runPlan([{ tool: "SEARCH_KB", args: {} }], async () => {
      calls++;
      if (calls === 1) throw new Error("the source timed out");
      return { tool: "SEARCH_KB", status: "ok", text: "found" };
    });
    expect(calls).toBe(2);
    expect(results[0].status).toBe("ok");
    expect(results[0].text).toBe("found");
  });
  it("gives up after the second try", async () => {
    let calls = 0;
    const results = await runPlan([{ tool: "SEARCH_KB", args: {} }], async () => {
      calls++;
      throw new Error("the source is down");
    });
    expect(calls).toBe(2);
    expect(results[0].status).toBe("error");
    expect(results[0].error).toBe("the source is down");
  });
});
