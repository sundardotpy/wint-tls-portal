import { describe, expect, it } from "vitest";
import { publicCollections } from "./public";
import type { ToolCollection } from "./types";

const t = (id: number, name: string, icon: string | null = null) => ({ id, name, url: "https://x.test", kind: "website" as const, icon });
const all: ToolCollection[] = [
  { id: 1, name: "CX", tools: [t(1, "Roaster"), t(2, "Meta base", "metabase"), t(3, "SQL Queries"), t(4, "User Credentials"), t(5, "Finder")] },
  { id: 2, name: "Payments", tools: [t(6, "Razorpay"), t(7, "Metabase dashboard", "metabase")] },
];

describe("publicCollections", () => {
  const out = publicCollections(all);
  it("drops Metabase, SQL queries and user credentials", () => {
    const names = out.flatMap((c) => c.tools.map((x) => x.name));
    expect(names).toEqual(["CX Wiki", "Roaster", "Finder", "Razorpay"]);
  });
  it("hides links a TL added from the Tools page", () => {
    const added = publicCollections([{ id: 1, name: "Payments", tools: [{ ...t(9, "Team tracker"), addedBy: "Neha" }, t(6, "Razorpay")] }]);
    expect(added[0].tools.map((x) => x.name)).toEqual(["Razorpay"]);
  });
  it("lists CX Wiki first in CX as coming soon, with no link", () => {
    expect(out[0].tools[0]).toMatchObject({ name: "CX Wiki", url: null, soon: true });
  });
  it("does not change the portal's own list", () => {
    expect(all[0].tools).toHaveLength(5);
  });
});
