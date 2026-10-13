// Pure maths for the tickets dashboard: slim ticket rows in, counts by status, owner and channel out. No I/O.
export type Channel = "chat" | "email";
export type Ticket = { id: string; channel: Channel; status: string; owner: string; createdAt: string; updatedAt: string; subject: string };

export const AI_OWNER = "Robylon AI";
export const UNASSIGNED = "Unassigned";

export type Counts = { total: number; chat: number; email: number };
export type OwnerRow = Counts & { owner: string; byStatus: Record<string, number> };
export type Summary = {
  total: Counts; byStatus: (Counts & { status: string })[]; byOwner: OwnerRow[]; unassigned: Counts;
};

const blank = (): Counts => ({ total: 0, chat: 0, email: 0 });
const bump = (c: Counts, ch: Channel) => { c.total++; c[ch]++; };

export function summarize(tickets: Ticket[]): Summary {
  const total = blank(), unassigned = blank();
  const status = new Map<string, Counts>(), owner = new Map<string, OwnerRow>();
  for (const t of tickets) {
    bump(total, t.channel);
    bump(status.get(t.status) ?? status.set(t.status, blank()).get(t.status)!, t.channel);
    const o = owner.get(t.owner) ?? owner.set(t.owner, { ...blank(), owner: t.owner, byStatus: {} }).get(t.owner)!;
    bump(o, t.channel);
    o.byStatus[t.status] = (o.byStatus[t.status] ?? 0) + 1;
    if (t.owner === UNASSIGNED) bump(unassigned, t.channel);
  }
  return {
    total, unassigned,
    byStatus: [...status].map(([s, c]) => ({ status: s, ...c })).sort((a, b) => b.total - a.total),
    byOwner: [...owner.values()].sort((a, b) => b.total - a.total),
  };
}
