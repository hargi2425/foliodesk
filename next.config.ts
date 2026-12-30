import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // FolioDesk is entirely per-user and per-request: every page depends on the
  // active demo identity and on live document rows. Next 16's Cache Components
  // prerendering has nothing it can usefully cache here and blocks these
  // routes instead, so we opt out rather than scatter Suspense boundaries we
  // do not need.
  cacheComponents: false,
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
