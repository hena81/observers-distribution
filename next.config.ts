import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep built-in node:sqlite external if referenced directly
  serverExternalPackages: ["node:sqlite"],
};

export default nextConfig;
