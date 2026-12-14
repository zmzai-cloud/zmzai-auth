import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ZMZAI · 账号中心",
    template: "ZMZAI · %s",
  },
  description: "zmzai.cloud 单点登录认证中心——一次登录，全站通用。",
};

export const viewport: Viewport = { themeColor: "#FFFFFF" };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
