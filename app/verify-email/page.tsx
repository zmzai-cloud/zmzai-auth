"use client";

import { useEffect, useState } from "react";

import { Button } from "@zmzai/theme";
import type { Locale } from "@/lib/i18n";

import { AuthShell } from "../auth-shell";

/** 在客户端读取跨子域 zmzai_lang Cookie 或浏览器首选语言。 */
function detectClientLocale(): Locale {
  if (typeof document !== "undefined") {
    const match = document.cookie.match(/(?:^|;\s*)zmzai_lang=(en|zh)(?:;|$)/);
    if (match?.[1] === "en" || match?.[1] === "zh") return match[1];
  }
  if (typeof navigator !== "undefined" && navigator.language) {
    return navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
  }
  return "zh";
}

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const [locale, setLocale] = useState<Locale>("zh");
  const [state, setState] = useState<"verifying" | "verified" | "error">("verifying");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const detected = detectClientLocale();
    setLocale(detected);
    const en = detected === "en";
    void (async () => {
      const params = await searchParams;
      if (!params.token) {
        setState("error");
        setError(en ? "Missing verification token." : "缺少验证令牌");
        return;
      }
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: params.token }),
      });
      if (res.ok) {
        setState("verified");
      } else {
        const j = await res.json().catch(() => ({}));
        setState("error");
        setError(j.error ?? (en ? "Verification failed." : "验证失败"));
      }
    })();
  }, [searchParams]);

  const en = locale === "en";
  const copy = en
    ? {
        verifying: { title: "Verifying…", desc: "Checking your email verification link." },
        verified: { title: "Email verified", desc: "Your email address is verified. You can sign in now." },
        error: { title: "Verification failed", desc: error ?? "Please request a new verification link and try again." },
      }[state]
    : {
        verifying: { title: "正在验证…", desc: "正在核对你的邮箱验证链接。" },
        verified: { title: "验证成功", desc: "你的邮箱已通过验证，可以登录了。" },
        error: { title: "验证失败", desc: error ?? "请重新获取验证链接后再试。" },
      }[state];

  return (
    <AuthShell locale={locale}>
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-[1.75rem] font-bold leading-tight tracking-tight text-ink">
          {copy.title}
        </h1>
      </header>

      <p
        className={`mt-5 text-sm leading-7 ${
          state === "error" ? "text-danger" : "text-ink-2"
        }`}
      >
        {copy.desc}
      </p>

      {state !== "verifying" ? (
        <Button
          size="lg"
          variant={state === "verified" ? "primary" : "secondary"}
          className="mt-8 w-full"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          onClick={() => {
            window.location.href = "/login";
          }}
        >
          {state === "verified"
            ? en ? "Sign in" : "去登录"
            : en ? "Back to sign in" : "返回登录"}
        </Button>
      ) : null}
    </AuthShell>
  );
}
