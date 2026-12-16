import { describe, expect, it } from "vitest";
import { breakNode, flatten, normaliseTree, validateTree, type TreeNode } from "./tree";

const node = (over: Partial<TreeNode> = {}): TreeNode => ({
  id: "n1", stage: "customer_to_bot", label: "Customer asked for interest", state: "ok", ...over,
});

describe("validateTree", () => {
  it("accepts a chain with one break", () => {
    const tree = node({ children: [node({ id: "n2", stage: "bot_to_agent", state: "wrong", cause: "bot" })] });
    expect(validateTree(tree)).toEqual({ ok: true });
  });
  it("rejects a tree with no root", () => {
    expect(validateTree(null)).toEqual({ ok: false, error: "The tree has no root." });
  });
  it("rejects a stage that is not on the list", () => {
    const check = validateTree(node({ stage: "somewhere_else" as never }));
    expect(check.ok).toBe(false);
    expect(check.ok === false && check.error).toContain("not a known stage");
  });
  it("rejects a state that is not on the list", () => {
    const check = validateTree(node({ state: "moody" as never }));
    expect(check.ok).toBe(false);
    expect(check.ok === false && check.error).toContain("not a known state");
  });
  it("rejects two nodes with the same id", () => {
    const tree = node({ children: [node({ id: "n1", stage: "bot_to_agent" })] });
    const check = validateTree(tree);
    expect(check.ok === false && check.error).toContain("share the id");
  });
  it("rejects two breaks", () => {
    const tree = node({ cause: "bot", children: [node({ id: "n2", stage: "bot_to_agent", cause: "agent" })] });
    const check = validateTree(tree);
    expect(check.ok === false && check.error).toContain("only the break point");
  });
  it("rejects a cause that is not on the list", () => {
    const check = validateTree(node({ cause: "weather" as never }));
    expect(check.ok === false && check.error).toContain("not a known cause");
  });
  it("accepts 'not established' as the break", () => {
    expect(validateTree(node({ cause: "not_established" }))).toEqual({ ok: true });
  });
});

describe("normaliseTree", () => {
  it("keeps one cause and drops the others", () => {
    const tree = node({
      cause: "bot",
      children: [node({ id: "n2", stage: "bot_to_agent", cause: "agent" })],
    });
    const out = normaliseTree(tree, "bot");
    expect(validateTree(out)).toEqual({ ok: true });
    expect(breakNode(out)?.cause).toBe("bot");
  });
  it("keeps the cause the record names", () => {
    const tree = node({
      children: [
        node({ id: "n2", stage: "bot_to_agent", cause: "bot" }),
        node({ id: "n3", stage: "agent_to_internal_team", cause: "partner" }),
      ],
    });
    expect(breakNode(normaliseTree(tree, "partner"))?.cause).toBe("partner");
  });
  it("puts the record's cause on the first node that did not work", () => {
    const tree = node({ children: [node({ id: "n2", stage: "bot_to_agent", state: "wrong" })] });
    expect(breakNode(normaliseTree(tree, "bot"))?.cause).toBe("bot");
  });
  it("leaves a tree with no cause alone", () => {
    const tree = node();
    expect(normaliseTree(tree, null)).toEqual(node());
  });
});

describe("breakNode and flatten", () => {
  it("finds the break deep in the tree", () => {
    const tree = node({ children: [node({ id: "n2", stage: "bot_to_agent", children: [node({ id: "n3", stage: "agent_to_internal_team", cause: "internal_process" })] })] });
    expect(breakNode(tree)?.id).toBe("n3");
  });
  it("gives nothing when no node carries a cause", () => {
    expect(breakNode(node())).toBeNull();
  });
  it("lists every node, parents first", () => {
    const tree = node({ children: [node({ id: "n2", stage: "bot_to_agent", children: [node({ id: "n3", stage: "back_to_customer" })] })] });
    expect(flatten(tree).map((n) => n.id)).toEqual(["n1", "n2", "n3"]);
  });
});
