import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // The CV PDF export reads its fonts from disk (src/lib/resume/pdf.tsx)
  outputFileTracingIncludes: {
    "/[locale]/cv/[id]/export": ["./src/assets/fonts/**/*"],
  },
  partialPrefetching: true,
  turbopack: {
    // The app and its node_modules live here, not at the repository root
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
