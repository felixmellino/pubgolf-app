import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server build for Docker / non-Vercel hosts (ignored by Vercel).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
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
