import { expect, test } from "vitest";
import { citedIn, plainCited, splitCited, tagPassages, type Citation } from "./citations";

const RAW = "--- SIP\nT+1 day.\nSee Orders.\n\n--- Repayment › FAQ\nRaise it the same day.\n";

test("tags each passage, and gives one found by two searches the same tag", () => {
  const seen: Citation[] = [];
  expect(tagPassages(RAW, seen)).toBe("--- [KB1] SIP\nT+1 day.\nSee Orders.\n\n--- [KB2] Repayment › FAQ\nRaise it the same day.\n");
  expect(tagPassages("--- Repayment › FAQ\nRaise it the same day.", seen)).toContain("[KB2]");
  expect(seen).toHaveLength(2);
  expect(tagPassages("Nothing found.", seen)).toBe("Nothing found.");
});

test("shows only passages that were read, however the tag is written", () => {
  const seen: Citation[] = [];
  tagPassages(RAW, seen);
  expect(citedIn(["Late [KB2].", "Made up [KB9]"], seen).map((c) => c.id)).toEqual(["KB2"]);
  expect(splitCited("Late [kb 2, KB1]. Made up [KB9].", seen)).toEqual(["Late", seen[1], seen[0], ". Made up", "."]);
  expect(plainCited("Late [KB2].", seen)).toBe("Late (KB: Repayment › FAQ).");
  expect(plainCited("Late [KB2].")).toBe("Late.");
});
