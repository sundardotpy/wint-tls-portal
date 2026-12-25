import { expect, test } from "vitest";
import { closeSteps, startPhase, toTasks, type Line, type Step } from "./components/types";

const read = (id: string): Line => ({ id, role: "tool", call: { id, label: "Slack", queryPreview: "", status: "running" } });

test("reads fall under the phase they ran in, and a phase announced twice stays one task", () => {
  let l = startPhase([], "Reading", "a", 0);
  l = startPhase([...l, read("1")], "Writing", "b", 5);
  l = startPhase([...l, read("2")], "Writing", "c", 6);
  expect(toTasks(l as Step[]).map((t) => [t.phase?.title, t.phase?.status, t.steps.map((s) => s.id)]))
    .toEqual([["Reading", "complete", ["1"]], ["Writing", "active", ["2"]]]);
});

test("stopping marks what was running and leaves finished phases alone", () => {
  const l = closeSteps([...startPhase(startPhase([], "Reading", "a", 0), "Writing", "b", 5), read("1")], "stopped", 9);
  expect(l).toMatchObject([{ status: "complete", end: 5 }, { status: "stopped", end: 9 }, { call: { status: "error", error: "Stopped" } }]);
});

test("a saved chat has no phases: its reads are one untitled task", () => {
  expect(toTasks([read("1"), read("2")] as Step[])).toMatchObject([{ steps: [{ id: "1" }, { id: "2" }] }]);
});
