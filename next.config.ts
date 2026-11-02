import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        // the 3D room's models: cache for a day, then serve the cached copy while checking for a newer one,
        // so repeat visits skip the ~3.5 MB download (rename a model if it ever changes)
        source: "/models/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        // icons and illustrations: same rule. Without it Vercel says max-age=0, so every page visit re-checks
        // each image with the server and the Pip page's mascot, glow and composer icons pop in late
        source: "/:dir(pip|dashboard|onboarding|dropdown)/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
