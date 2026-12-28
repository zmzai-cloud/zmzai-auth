import type { Metadata, Viewport } from "next";
import { getLocale } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ZMZAI · Account / 账号中心",
    template: "ZMZAI · %s",
  },
  description: "Single sign-on for zmzai.cloud — one account across all ZMZAI apps. / zmzai.cloud 单点登录认证中心。",
};

export const viewport: Viewport = { themeColor: "#FFFFFF" };

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  return (
    <html lang={locale === "en" ? "en" : "zh-CN"}>
      <body>{children}</body>
    </html>
  );
}
