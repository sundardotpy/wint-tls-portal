import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { compactConversation, compactSearchList } from "./robylon";

describe("compactConversation", () => {
  it("strips internal_notes and trims turns to essential fields", () => {
    const out = JSON.parse(
      compactConversation({
        ticket_id: "uuid-1",
        short_id: 227122,
        chat_status: "OPEN",
        turns: [
          { created_at: "2026-12-15T10:00:00Z", author_type: "USER", text: "Help", extra_ui: { big: true } },
          { internal_notes: "secret token sk-12345678901234567890" },
        ],
      }),
    );
    expect(out.ticket_id).toBe("uuid-1");
    expect(out.withheld_internal_notes).toBe(1);
    expect(out.turns[0]).toEqual({ at: "2026-12-15T10:00:00Z", by: "USER", text: "Help" });
  });
});

describe("compactSearchList", () => {
  it("keeps share URLs and core metadata for prior conversations", () => {
    const out = JSON.parse(
      compactSearchList({
        total_count: 1,
        conversations: [{ ticket_id: "u1", short_id: 227122, chat_status: "CLOSED", channel: "WHATSAPP", subject: "FD" }],
      }),
    );
    expect(out.conversations[0].share_url).toBe("https://app.robylon.ai/unified-inbox/share/227122");
  });
});
