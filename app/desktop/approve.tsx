"use client";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";

export function Approve({
  port,
  challenge,
  locale = "zh",
}: {
  port: string;
  challenge: string;
  locale?: Locale;
}) {
  const en = locale === "en";
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  return (
    <>
      <button
        className="auth-action"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(false);
          try {
            const res = await fetch("/api/desktop", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ action: "approve", challenge }),
            });
            const { code } = await res.json();
            if (!res.ok || !code) throw Error();
            location.replace(
              "http://127.0.0.1:" +
                port +
                "/desktop/callback?code=" +
                encodeURIComponent(code),
            );
          } catch {
            setError(true);
            setBusy(false);
          }
        }}
      >
        {busy
          ? en ? "Returning to app…" : "正在返回工作台…"
          : en ? "Confirm sign-in to ZMZAI Code" : "确认登录 ZMZAI Code"}
      </button>
      {error && (
        <p className="text-danger" role="alert">
          {en ? "Authorization failed. Please refresh and try again." : "授权未完成，请刷新重试。"}
        </p>
      )}
      <a className="mt-5 text-center" href="/">
        {en ? "Cancel" : "取消"}
      </a>
    </>
  );
}
