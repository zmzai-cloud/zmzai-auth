"use client";

import type { Locale } from "@/lib/i18n";

/** 跨 zmzai.cloud 子域同步写入语言偏好并刷新当前页。 */
export function LangToggle({ locale }: { locale: Locale }) {
  const next: Locale = locale === "en" ? "zh" : "en";
  return (
    <button
      type="button"
      onClick={() => {
        const host = window.location.hostname;
        const domain =
          host === "zmzai.cloud" || host.endsWith(".zmzai.cloud")
            ? "; domain=.zmzai.cloud"
            : "";
        document.cookie = `zmzai_lang=${next}; path=/; max-age=31536000; samesite=lax${domain}`;
        window.location.reload();
      }}
      className="rounded-lg border border-line bg-white/90 px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-ink"
      aria-label={locale === "en" ? "切换到中文" : "Switch to English"}
    >
      {locale === "en" ? "中文" : "EN"}
    </button>
  );
}
