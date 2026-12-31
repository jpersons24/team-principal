import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // It sits on top of "Start over". Errors still show without it.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
