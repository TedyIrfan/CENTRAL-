import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pakai standalone untuk build Docker lokal; di Vercel gunakan output bawaan Vercel.
  ...(process.env.VERCEL ? {} : { output: "standalone" }),
  // Izinkan HMR saat dev diakses lewat 127.0.0.1 (dipakai untuk screenshot headless).
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  async redirects() {
    return [{ source: "/struktur", destination: "/", permanent: false }];
  },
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
