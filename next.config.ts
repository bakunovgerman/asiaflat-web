import os from "node:os";
import type { NextConfig } from "next";

// Dev-сервер блокирует cross-origin запросы к /_next/* (HMR, чанки) с 403,
// поэтому для проверки с телефона в той же Wi-Fi сети разрешаем LAN IPv4-адреса
// машины и mDNS-имена *.local. В production/build список не зависит от сети.
function getLanDevOrigins(): string[] {
  if (process.env.NODE_ENV !== "development") {
    return [];
  }
  const origins = new Set<string>(["*.local"]);
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) {
        origins.add(address.address);
      }
    }
  }
  return [...origins];
}

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ["127.0.0.1", "localhost", ...getLanDevOrigins()],
  async redirects() {
    return [{ source: "/", destination: "/catalog", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
