import { expect, test } from "vitest";
import { todayIST } from "@/core/dates";
import { inNewYear } from "./window";

test("the greeting starts at midnight IST on 1 January 2027 and stops after the 31st", () => {
  const at = (iso: string) => inNewYear(todayIST(new Date(iso)));
  expect(at("2026-12-31T18:29:59Z")).toBe(false); // 11:59:59 pm IST
  expect(at("2026-12-31T18:30:00Z")).toBe(true); // midnight IST
  expect(at("2027-01-31T18:29:59Z")).toBe(true);
  expect(at("2027-01-31T18:30:00Z")).toBe(false);
});
