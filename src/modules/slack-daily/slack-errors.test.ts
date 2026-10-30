// Checks the plain-words help for Slack error codes.
import { describe, expect, it } from "vitest";
import { isTransient, slackHint } from "./slack-errors";

describe("slackHint", () => {
  it("keeps the code and says to invite the bot for channel_not_found", () => {
    expect(slackHint("channel_not_found")).toMatch(/^channel_not_found: .*\/invite @botname/);
  });
  it("names the scope for missing_scope and passes unknown codes through", () => {
    expect(slackHint("missing_scope")).toContain("chat:write");
    expect(slackHint("something_new")).toBe("something_new");
  });
  it("retries only errors that can pass by themselves", () => {
    for (const c of ["ratelimited", "internal_error", "service_unavailable", "could not reach Slack"]) expect(isTransient(c)).toBe(true);
    for (const c of ["channel_not_found", "invalid_auth", "not_in_channel", "is_archived"]) expect(isTransient(c)).toBe(false);
  });
});
