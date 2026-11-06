import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone", // small Docker image; Vercel ignores this
  serverExternalPackages: ["pg"],
  // Leave analytics was removed; old /leave-analytics links land on Work distribution, which used to live under it.
  redirects: async () => [{ source: "/leave-analytics/:path*", destination: "/work-distribution", permanent: true },
    { source: "/cases/:id", destination: "/cases", permanent: false }],
  allowedDevOrigins: ["127.0.0.1"], // dev only: Robylon refuses "localhost" as a sign-in return address, so the portal is opened at 127.0.0.1
};

export default config;
