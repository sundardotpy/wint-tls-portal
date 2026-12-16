// The agent loop: the model plans tool calls, the portal runs the read-only ones, the model writes the record.

import { parseDraft, type Draft } from "./draft";
import { parsePlan, runPlan, type ToolCall, type ToolResult } from "./sources";

export type ModelMessage = { role: "system" | "user" | "assistant"; content: string };
export type Completer = (messages: ModelMessage[]) => Promise<string>;

export type AgentRun = {
  calls: ToolResult[];
  draft: Draft | null;
  answer: string;
  rounds: number;
  error?: string;
};

/**
 * Runs one analysis. The model is asked for tool calls until it has what it needs, then for the record.
 * The clients are passed in, so this can be run without a network.
 */
export async function runAgent(
  input: string,
  system: string,
  complete: Completer,
  runTool: (call: ToolCall) => Promise<ToolResult>,
  maxRounds = 6,
  onCall?: (result: ToolResult) => void,
): Promise<AgentRun> {
  const messages: ModelMessage[] = [{ role: "system", content: system }, { role: "user", content: input }];
  const calls: ToolResult[] = [];
  let answer = "";

  for (let round = 1; round <= maxRounds; round++) {
    let raw = "";
    try {
      raw = await complete(messages);
    } catch (e) {
      return { calls, draft: null, answer: "", rounds: round - 1, error: e instanceof Error ? e.message : String(e) };
    }
    answer = raw;

    const plan = parsePlan(raw);
    if (plan.calls.length) {
      messages.push({ role: "assistant", content: raw });
      const results = await runPlan(plan.calls, runTool);
      for (const result of results) {
        calls.push(result);
        onCall?.(result);
      }
      messages.push({ role: "user", content: `Tool results:\n${JSON.stringify(results)}` });
      continue;
    }

    const draft = parseDraft(raw);
    return { calls, draft: draft.ok ? draft.draft : null, answer: raw, rounds: round, error: draft.ok ? undefined : draft.error };
  }

  return { calls, draft: null, answer, rounds: maxRounds, error: "The agent ran out of rounds before it wrote the record." };
}
