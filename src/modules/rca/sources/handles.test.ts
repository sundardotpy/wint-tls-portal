import { expect, it } from "vitest";
import { substituteHandles } from "./handles";

it("swaps handles in braces, at any depth, and nothing else", () => {
  const values = { mobile: "9845465983" };
  expect(substituteHandles({ query: "{{mobile}}", n: 5, in: [{ q: "paid {{ mobile }}" }] }, values))
    .toEqual({ query: "9845465983", n: 5, in: [{ q: "paid 9845465983" }] });
  expect(substituteHandles({ query: "mobile number change {{pan}}" }, values)).toEqual({ query: "mobile number change {{pan}}" });
});
