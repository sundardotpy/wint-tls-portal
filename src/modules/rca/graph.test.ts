import { describe, expect, it } from "vitest";
import { graphFromLegacyTree, normaliseGraph, validateGraph } from "./graph";

describe("normaliseGraph", () => {
  it("deduplicates nodes and rewires dangling row references to the parent node", () => {
    const g = normaliseGraph({
      nodes: [
        { id: "n1", column: 0, kind: "symptom", typeLabel: "SYMPTOM", title: "Complaint", rows: [{ id: "r1", label: "Issue", value: "Delay", tone: "neutral" }] },
        { id: "n1", column: 0, kind: "symptom", typeLabel: "SYMPTOM", title: "Dup", rows: [] },
        { id: "n2", column: 1, kind: "cause", typeLabel: "CAUSE", title: "Partner", badge: { label: "Break point", tone: "urgent" }, rows: [] },
      ],
      edges: [
        { id: "e1", fromNode: "n1", fromRow: "missing_row", toNode: "n2", tone: "break" },
        { id: "e2", fromNode: "n1", toNode: "ghost", tone: "normal" },
      ],
    });
    expect(g.nodes).toHaveLength(2);
    expect(g.edges).toHaveLength(1);
    expect(g.edges[0].fromRow).toBeUndefined();
    expect(validateGraph(g).ok).toBe(true);
  });
});

describe("graphFromLegacyTree", () => {
  it("converts a TreeNode chain plus action into a valid card graph", () => {
    const g = graphFromLegacyTree(
      {
        id: "t1",
        stage: "customer_to_bot",
        label: "Customer asked about FD.",
        state: "ok",
        children: [{ id: "t2", stage: "internal_to_issuer", label: "No trace raised.", state: "wrong", cause: "partner", owner: "Asset Ops" }],
      },
      { action: "Raise trace", actionOwner: "Asset Ops" },
    );
    expect(g.nodes).toHaveLength(3);
    expect(g.nodes[1].badge?.tone).toBe("urgent");
    expect(g.nodes[2].kind).toBe("action");
    expect(g.edges).toHaveLength(2);
    expect(validateGraph(g).ok).toBe(true);
  });
});
