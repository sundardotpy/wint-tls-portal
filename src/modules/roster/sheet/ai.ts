// Asks OpenCode Go what each kind of roster cell means. Only the tags, the cell colour and the person's team are sent,
// never a name. Cells that look the same are asked once.
import { CellReading, FORMAT_PROMPT } from "./format";
import type { ParsedCell } from "./parse";

export const DEFAULT_MODEL = "hy4-flash";
const URL = "https://opencode.ai/inference/go/openai/v1/chat/completions";

export type Combo = { team: string; tags: string; colour: string };

const OFF = ["leave", "sabbatical", "maternity", "week_off"];

export async function interpretCells(combos: Combo[], { key, model }: { key: string; model: string }, fetchFn: typeof fetch = fetch): Promise<(Omit<ParsedCell, "note"> | undefined)[]> {
  const res = await fetchFn(URL, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(60_000),
    headers: {
      "content-type": "application/json", authorization: `Bearer ${key}`,
      // OpenCode asks other clients to name themselves and send a session id.
      "user-agent": "wint-tls-portal/0.1", "x-opencode-session": crypto.randomUUID(),
    },
    body: JSON.stringify({ model, temperature: 0,
      // Hy4 Flash reasons for minutes unless told not to. Other models do not all accept "none".
      ...(model === DEFAULT_MODEL ? { reasoning_effort: "none" } : {}), messages: [{ role: "system", content: FORMAT_PROMPT }, { role: "user", content: JSON.stringify(combos.map((c, i) => ({ i, ...c }))) }] }),
  });
  if (res.status === 401 || res.status === 403) throw new Error("OpenCode Go did not accept the key.");
  if (!res.ok) throw new Error(`OpenCode Go answered HTTP ${res.status}.`);
  const text: string = (await res.json())?.choices?.[0]?.message?.content ?? "";
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  let cells: unknown;
  try { cells = JSON.parse(json).cells; } catch { throw new Error("OpenCode Go did not reply with JSON."); }
  if (!Array.isArray(cells)) throw new Error("OpenCode Go replied without a list of cells.");

  const out: (Omit<ParsedCell, "note"> | undefined)[] = combos.map(() => undefined);
  for (const raw of cells) {
    const a = CellReading.safeParse(raw); // a bad entry is left to the written rules
    if (!a.success || !combos[a.data.i]) continue;
    if (a.data.isLate && !/\bE?L\b/.test(combos[a.data.i].tags)) continue; // it has marked people late with no L on the cell
    const { i, ...v } = a.data;
    out[i] = {
      ...v,
      availability: v.status === "half_day" || v.status === "extra_day" ? v.availability : "full", // the database only allows a half on these
      channels: OFF.includes(v.status) ? [] : [...new Set(v.channels)].sort(),
    };
  }
  return out;
}
