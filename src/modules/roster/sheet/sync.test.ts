// Checks who may be added from the sheet: only names a TL saw in the week preview, and never from a sheet that matches too few people.
import { beforeEach, expect, it, vi } from "vitest";
import { addDays, mondayOf, todayIST } from "@/core/dates";

type Person = { id: number; name: string; team: string; aliases: string[]; tlId: number | null; is_active: boolean };
const h = vi.hoisted(() => ({ cells: [] as unknown[], people: [] as Person[], added: [] as string[], rows: 0 }));

vi.mock("server-only", () => ({}));
vi.mock("@/core/config", () => ({ getControls: async () => ({ ROSTER_MIN_PEOPLE: 3 }), getSetting: async () => null }));
vi.mock("@/modules/composio/live", () => ({ openComposioLive: async () => ({}) }));
vi.mock("@/modules/composio/read", () => ({ readTool: async () => h.cells }));
vi.mock("@/core/db", () => {
  const query = async (sql: string, a: unknown[] = []) => {
    if (/is_active from people$/.test(sql)) return { rows: h.people, rowCount: h.people.length };
    if (/^select 1 from people/.test(sql)) return { rows: [], rowCount: h.people.filter((p) => p.id === a[0] && p.team === "tl").length };
    if (/^insert into people \(/.test(sql)) {
      const id = 100 + h.people.length;
      h.people.push({ id, name: a[0] as string, team: a[1] as string, tlId: a[2] as number | null, aliases: a[4] as string[], is_active: true });
      h.added.push(a[0] as string);
      return { rows: [{ id }], rowCount: 1 };
    }
    if (/^insert into roster_entries/.test(sql)) {
      const ids = a[1] as number[];
      h.rows += ids.length;
      return { rows: ids.map((person_id, i) => ({ id: String(i), person_id })), rowCount: ids.length };
    }
    return { rows: [], rowCount: 0 };
  };
  return { pool: { query, connect: async () => ({ query, release() {} }) } };
});

import { applyDay, applyRest, applyWeek, previewWeek } from "./sync";

const today = todayIST();
/** This week with the same names every day, and a New Team table under it. */
function sheet(names: string[], team: string[] = []) {
  const week = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(today), i).split("-").reverse().join("-"));
  const column = (c: number) => [week[c], "Day", ...names].map((v, r) => [r, c, v, [255, 255, 255]]);
  const table = team.length ? ["New Team", ...team].map((v, r) => [r + names.length + 4, 0, v, [255, 255, 255]]) : [];
  h.cells = [...week.flatMap((_, c) => column(c)), ...table];
}

beforeEach(() => {
  const person = (id: number, name: string, team: string, tlId: number | null) => ({ id, name, team, aliases: [], tlId, is_active: true });
  h.people = [person(1, "Harsh", "tl", null), person(2, "Nirmiti", "ir", 1), person(3, "Aksa", "ir", 1)];
  h.added = [];
  h.rows = 0;
});

it("adds a new name under their TL once the previewed week is written", async () => {
  sheet(["Harsh", "Nirmiti", "Aksa", "Riya C"], ["Harsh", "Nirmiti", "Aksa", "Riya"]);
  const preview = await previewWeek(today);
  expect(preview.newPeople).toEqual(["Riya (Associate, Harsh)"]);
  expect(h.added).toEqual([]);
  expect((await applyWeek(today, "stale")).ok).toBe(false);
  expect(h.added).toEqual([]);
  expect((await applyWeek(today, preview.hash)).ok).toBe(true);
  expect(h.people.at(-1)).toMatchObject({ name: "Riya", team: "ir", tlId: 1 });
  expect(h.rows).toBe(4 * 7);
});

it("Sync today and the scheduled sync add nobody, and the scheduler is sent no names", async () => {
  sheet(["Harsh", "Nirmiti", "Aksa", "Nirmitii"], ["Harsh", "Riya"]);
  expect((await applyDay(today)).message).toContain("Not matched to anyone: Nirmitii. Preview the week to add new people.");
  const reply = JSON.stringify(await applyRest(today));
  expect(reply).not.toMatch(/Nirmitii|Riya/);
  expect(h.added).toEqual([]);
});

it("does not count new names towards the fewest people a day needs", async () => {
  sheet(["Harsh", "Nirmiti", "Stranger", "Another", "Someone", "Nobody"]);
  const preview = await previewWeek(today);
  expect(preview.days.every((d) => d.skipped && d.people === 2)).toBe(true);
  expect(preview.newPeople).toEqual([]);
  await applyWeek(today, preview.hash);
  await expect(applyRest(today)).rejects.toThrow("nothing was written");
  expect((await applyDay(today)).ok).toBe(false);
  expect([h.added, h.rows]).toEqual([[], 0]);
});
