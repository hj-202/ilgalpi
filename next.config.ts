import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Preview 배포 판별용(lib/env.ts). Vercel이 빌드 시 제공하는 값을 그대로 넘기며 로컬에서는 빈 문자열이다
  env: { NEXT_PUBLIC_DEPLOY_ENV: process.env.VERCEL_ENV ?? "" },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    // Service Worker 파일은 항상 최신본을 받아 업데이트가 막히지 않게 한다
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }] }];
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
