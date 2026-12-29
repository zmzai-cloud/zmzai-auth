import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/link-github",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          // 同源表单 POST 需要 Origin，跨站跳转不发送来源。
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/desktop",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        source: "/liveshare",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
  reactStrictMode: true,
  // 私有 TS 包，需显式转译
  transpilePackages: ["@zmzai/db", "@zmzai/theme"],
  webpack: (config) => {
    // theme 源码直发（NodeNext .js 后缀 import），映射回 .ts 让 webpack 解析
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      ".js": [".ts", ".tsx", ".js"],
      ".mjs": [".mts", ".mjs"],
    };
    return config;
  },
};
export default nextConfig;
