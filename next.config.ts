import type { NextConfig } from "next";

// const apiBaseUrl =
//   process.env.NODE_ENV === "production" ? "" : "http://localhost:3100";
const apiBaseUrl =
  process.env.NODE_ENV === "production" ? "" : "https://xiezuozhushou.site";

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    proxyTimeout: 600_000,
  },
  async rewrites() {
    const rewrites = [
      { source: "/workspace", destination: "/" },
      { source: "/video", destination: "/" },
      { source: "/membership", destination: "/" },
      { source: "/wechat", destination: "/" },
      { source: "/prompt", destination: "/" },
      { source: "/settings", destination: "/" },
      { source: "/model", destination: "/" },
      { source: "/placeholder", destination: "/" },
      { source: "/agent", destination: "/" },
      { source: "/image", destination: "/" },
    ];

    if (apiBaseUrl) {
      rewrites.unshift({
        source: "/api/:path*",
        destination: `${apiBaseUrl}/api/:path*`,
      });
    }

    return rewrites;
  },
};

export default nextConfig;
