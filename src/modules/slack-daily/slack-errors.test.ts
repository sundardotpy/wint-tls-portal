// Checks the plain-words help for Slack error codes.
import { describe, expect, it } from "vitest";
import { slackHint } from "./slack-errors";

describe("slackHint", () => {
  it("keeps the code and says to invite the bot for channel_not_found", () => {
    expect(slackHint("channel_not_found")).toMatch(/^channel_not_found: .*\/invite @botname/);
  });
  it("names the scope for missing_scope and passes unknown codes through", () => {
    expect(slackHint("missing_scope")).toContain("chat:write");
    expect(slackHint("something_new")).toBe("something_new");
  });
});
