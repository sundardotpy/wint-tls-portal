import { describe, expect, it } from "vitest";
import { portalOrigin } from "./origin";

const req = (url: string, h: Record<string, string>) => new Request(url, { headers: h });

describe("portalOrigin", () => {
  it("uses the host the browser used, https unless it is localhost", () => {
    expect(portalOrigin(req("http://0.0.0.0:3000/x", { host: "localhost:3000" }))).toBe("http://localhost:3000");
    expect(portalOrigin(req("http://x/y", { host: "internal", "x-forwarded-host": "portal.example.com", "x-forwarded-proto": "https" }))).toBe("https://portal.example.com");
    expect(portalOrigin(req("http://x/y", { "x-forwarded-host": "portal.example.com" }))).toBe("https://portal.example.com");
  });
});
