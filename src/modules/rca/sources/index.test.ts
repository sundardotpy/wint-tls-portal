import { describe, expect, it } from "vitest";
import { checkReadOnlyGate, isWriteTool } from "./index";

describe("isWriteTool", () => {
  it("catches the write tools by their words", () => {
    expect(isWriteTool("SLACK_SEND_MESSAGE")).toBe(true);
    expect(isWriteTool("CX_QA_OPS_POST_KB_REVIEW")).toBe(true);
    expect(isWriteTool("COMPOSIO_MULTI_EXECUTE_TOOL")).toBe(true);
    expect(isWriteTool("GMAIL_CREATE_DRAFT")).toBe(true);
  });
  it("leaves the read tools alone", () => {
    expect(isWriteTool("SLACK_FETCH_CONVERSATION_HISTORY")).toBe(false);
    expect(isWriteTool("COMPOSIO_SEARCH_TOOLS")).toBe(false);
    expect(isWriteTool("GET_CONVERSATION")).toBe(false);
    expect(isWriteTool("SEARCH_KB")).toBe(false);
  });
  it("does not mistake a read tool with 'closed' in its name for a write", () => {
    expect(isWriteTool("LIST_CLOSED_TICKETS")).toBe(false);
  });
});

describe("checkReadOnlyGate", () => {
  it("permits only allowlisted CX QA Ops read slugs and blocks any write/unknown CX QA Ops slug", () => {
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_SEARCH_KB")).toBeNull();
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_GET_GAP_TOPIC")).toContain("refused");
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_LIST_OPEN_AGENT_ISSUES")).toContain("refused");
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_POST_KB_REVIEW")).toContain("refused");
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_FEEDBACK_SUBMIT")).toContain("refused");
    expect(checkReadOnlyGate("CUSTOM_CX_QA_OPS_UNKNOWN_TOOL")).toContain("refused");
    expect(checkReadOnlyGate("COMPOSIO_PROXY_EXECUTE")).toContain("refused");
  });
});
