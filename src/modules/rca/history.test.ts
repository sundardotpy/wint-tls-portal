import { expect, test } from "vitest";
import { groupChats } from "./history";
import type { Chat } from "./queries";

const chat = (id: number, day: string, title: string, caseKey: string | null = null): Chat => ({ id, day, title, caseKey, status: "draft", when: "" });
const chats = [chat(1, "2026-12-25", "Payment not matched", "Robylon 231380"), chat(2, "2026-12-21", "KYC stuck"), chat(3, "2026-12-20", "Late payment")];
const ids = (q: string, today = "2026-12-25") => groupChats(chats, q, today).map((g) => [g.title, g.chats.map((c) => c.id)]);

test("groups by today, the week from Monday, and older", () => {
  expect(ids("")).toEqual([["Today", [1]], ["This week", [2]], ["Older", [3]]]);
  expect(ids("", "2026-12-28")).toEqual([["Older", [1, 2, 3]]]); // a Monday: nothing else is this week
});

test("searches the title and the case it was opened with, in any order", () => {
  expect(ids("PAYMENT")).toEqual([["Today", [1]], ["Older", [3]]]);
  expect(ids("231380 matched")).toEqual([["Today", [1]]]);
  expect(ids("refund")).toEqual([]);
});
