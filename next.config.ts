import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this app is private and per-user, so we render on each
  // request instead of using Cache Components / partial prefetching.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  serverExternalPackages: ["mongoose", "unpdf", "mammoth", "@google/genai"],
  experimental: {
    serverActions: {
      // Knowledge documents are uploaded through a Server Action. Vercel
      // rejects request bodies above 4.5 MB, so files are capped at 4 MB.
      bodySizeLimit: "4.2mb",
    },
  },
};

export default nextConfig;
