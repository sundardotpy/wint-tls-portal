import { describe, expect, it } from "vitest";
import { navModules, parseHidden } from "./registry";

describe("hidden tabs", () => {
  it("never hides roster or slots, and ignores unknown or disabled keys", () => {
    expect(parseHidden("roster,slots,cases,nope,api-repo,issues")).toEqual(["issues"]);
    expect(parseHidden(undefined)).toEqual([]);
  });
  it("drops hidden modules from the nav but keeps the pinned ones", () => {
    const keys = navModules(["cases", "issues"]).map((m) => m.key);
    expect(keys).toEqual(expect.arrayContaining(["roster", "slots"]));
    expect(keys).not.toContain("cases");
    expect(keys).not.toContain("issues");
  });
});
