import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep libSQL native client external for server routes
  serverExternalPackages: ["@libsql/client"],
};

export default nextConfig;
