import { describe, expect, it } from "vitest";
import { kindOf } from "./kind";

describe("kindOf", () => {
  it("names Google files by type and everything else a website", () => {
    expect(kindOf(new URL("https://docs.google.com/spreadsheets/d/abc/edit"))).toBe("sheet");
    expect(kindOf(new URL("https://docs.google.com/document/d/abc/edit"))).toBe("doc");
    expect(kindOf(new URL("https://drive.google.com/drive/folders/abc"))).toBe("drive");
    expect(kindOf(new URL("https://docs.google.com/forms/d/abc"))).toBe("website");
    expect(kindOf(new URL("https://dashboard.razorpay.com/app"))).toBe("website");
  });
});
