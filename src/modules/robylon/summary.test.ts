import { describe, expect, it } from "vitest";
import { summarize, type Ticket } from "./summary";

const t = (o: Partial<Ticket>): Ticket => ({ id: "x", channel: "chat", status: "OPEN", owner: "Asha", createdAt: "2026-10-13T11:00:00Z", updatedAt: "2026-10-13T11:00:00Z", subject: "s", ...o });

describe("summarize", () => {
  const s = summarize([
    t({ id: "1" }), t({ id: "2", channel: "email", status: "Answered" }),
    t({ id: "3", owner: "Unassigned", createdAt: "2026-10-01T00:00:00Z" }), t({ id: "4", owner: "Robylon AI", createdAt: "2026-10-12T00:00:00Z" }),
  ]);
  it("splits chat and email", () => expect(s.total).toEqual({ total: 4, chat: 3, email: 1 }));
  it("counts per status and owner", () => {
    expect(s.byStatus.find((x) => x.status === "Answered")?.email).toBe(1);
    expect(s.byOwner.find((x) => x.owner === "Asha")).toMatchObject({ total: 2, chat: 1, email: 1, byStatus: { OPEN: 1, Answered: 1 } });
  });
  it("counts unassigned", () => expect(s.unassigned.total).toBe(1));
});
