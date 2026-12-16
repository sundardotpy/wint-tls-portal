import { describe, expect, it } from "vitest";
import { substituteHandles } from "./handles";

const values = { primary: "9845465983", secondary_1: "C04GPTW0H1S" };

describe("substituteHandles", () => {
  it("swaps a handle for the real value", () => {
    expect(substituteHandles({ phone: "primary" }, values)).toEqual({ phone: "9845465983" });
  });
  it("swaps a handle inside a longer string", () => {
    expect(substituteHandles({ query: "repayment for primary" }, values)).toEqual({ query: "repayment for 9845465983" });
  });
  it("swaps a handle in a list", () => {
    expect(substituteHandles({ ids: ["primary", "secondary_1"] }, values)).toEqual({ ids: ["9845465983", "C04GPTW0H1S"] });
  });
  it("swaps a handle in a nested object", () => {
    expect(substituteHandles({ filter: { mobile: "primary" } }, values)).toEqual({ filter: { mobile: "9845465983" } });
  });
  it("leaves anything that is not a handle alone", () => {
    expect(substituteHandles({ query: "interest not received", limit: 50 }, values)).toEqual({ query: "interest not received", limit: 50 });
  });
  it("leaves a handle it does not know alone", () => {
    expect(substituteHandles({ query: "tertiary" }, values)).toEqual({ query: "tertiary" });
  });
});
