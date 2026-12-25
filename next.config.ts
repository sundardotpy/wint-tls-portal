import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone", // small Docker image; Vercel ignores this
  allowedDevOrigins: ["127.0.0.1"], // next dev only: without it a page opened there never becomes interactive
  serverExternalPackages: ["pg"],
  outputFileTracingIncludes: {
    "/api/rca/chat": ["./src/modules/rca/skills/*.md"],
  },
  // Leave analytics was removed; old /leave-analytics links land on Work distribution, which used to live under it.
  redirects: async () => [{ source: "/leave-analytics/:path*", destination: "/work-distribution", permanent: true }],
};

export default config;
