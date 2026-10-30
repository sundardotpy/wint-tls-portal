import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone", // small Docker image; Vercel ignores this
  serverExternalPackages: ["pg"],
  allowedDevOrigins: ["127.0.0.1"], // dev only: Robylon refuses "localhost" as a sign-in return address, so the portal is opened at 127.0.0.1
};

export default config;
