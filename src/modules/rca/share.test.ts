import { describe, expect, it } from "vitest";
import type { RcaMessage } from "./queries";
import { buildSnapshot } from "./share";

const msg = (role: string, body: string, metadata: Record<string, unknown> = {}): RcaMessage =>
  ({ id: 1, role, body, metadata, toolName: null, toolStatus: null, sourceRef: null, createdAt: "" });

describe("buildSnapshot", () => {
  it("keeps the analysis and leaves customer details behind", () => {
    const snap = buildSnapshot(
      [
        msg("tl", "Check https://app.robylon.ai/unified-inbox/share/12345 for Asha Verma"),
        msg("tool", "raw source", { customer: "Asha Verma", result: "secret transcript" }),
        msg("tl", "name,mobile\nAsha,9876543210", { kind: "sql_result" }),
        msg("agent", "x", {
          summary: {
            verdict: "Asha's payout failed [KB1]",
            confidence: "high",
            whatHappened: [{ at: "1 Dec", what: "Asha Verma wrote from 9876543210, id 55501, PAN ABCDE1234F", ref: "https://x.slack.com/archives/C1/p1" }],
            whatWentWrong: ["See [the thread](https://x.slack.com/archives/C1/p1) about {{mobile}}"],
            nextSteps: [{ owner: "Ops", step: "Retry for a@b.com" }],
            stillUnclear: "",
            dataCheck: { sql: "select * from users" },
            citations: [{ title: "Internal policy", text: "passage" }],
          },
          found: { name: "Asha Verma" },
        }),
      ],
      { user_id_1: "55501" },
    );
    const text = JSON.stringify(snap);
    expect(text).not.toMatch(/Asha|Verma|9876543210|55501|ABCDE1234F|a@b\.com|https?:|select \*|passage|secret|KB1|\{\{/);
    expect(snap.blocks.map((b) => b.role)).toEqual(["tl", "summary"]);
    expect(snap.title).toBe("the customer's payout failed");
  });
});
