import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone", // small Docker image; Vercel ignores this
  serverExternalPackages: ["pg"],
};

export default config;
