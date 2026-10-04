import { describe, expect, it } from "vitest";
import { editDistance, matchesQuery } from "./search";

const doc = "Fix user name to match the Esign. The name saved for the user does not match the name Esign returned after they e-signed. KYC";

describe("matchesQuery", () => {
  it("matches plain words and prefixes", () => {
    expect(matchesQuery("esign", doc)).toBe(true);
    expect(matchesQuery("matc", doc)).toBe(true);
  });
  it("forgives missing letters, swaps and typos", () => {
    expect(matchesQuery("esgn", doc)).toBe(true);
    expect(matchesQuery("esing", doc)).toBe(true);
    expect(matchesQuery("e-sign", doc)).toBe(true);
    expect(matchesQuery("retured", doc)).toBe(true);
  });
  it("needs every word to match", () => {
    expect(matchesQuery("esgn name", doc)).toBe(true);
    expect(matchesQuery("esgn pancard", doc)).toBe(false);
  });
  it("does not match unrelated words", () => {
    expect(matchesQuery("bank", doc)).toBe(false);
    expect(matchesQuery("xyz", doc)).toBe(false);
  });
  it("searches the SQL body by plain substring only", () => {
    expect(matchesQuery("adress", doc, "update master_address_details set address_proof_name")).toBe(false); // a typo is not forgiven inside SQL
    expect(matchesQuery("master_address_details", doc, "update master_address_details")).toBe(true);
  });
  it("shows everything for an empty query", () => expect(matchesQuery("  ", doc)).toBe(true));
});

describe("editDistance", () => {
  it("counts a swap as one edit", () => expect(editDistance("esing", "esign", 2)).toBe(1));
});
