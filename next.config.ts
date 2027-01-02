import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // It sits on top of "Start over". Errors still show without it.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  // The lab has an address of its own, which opens it right away.
  redirects: () => [
    {
      source: "/",
      has: [{ type: "host", value: "team-principal-lab.vercel.app" }],
      destination: "/lab",
      permanent: false,
    },
  ],
};

export default nextConfig;
