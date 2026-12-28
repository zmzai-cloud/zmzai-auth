"use client";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";

export function Approve({
  challenge,
  state,
  locale = "zh",
}: {
  challenge: string;
  state: string;
  locale?: Locale;
}) {
  const en = locale === "en";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return <>
    <button className="auth-action" disabled={busy} onClick={async () => {
      setBusy(true);
      setError(false);
      try {
        const response = await fetch("/api/liveshare", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "approve", challenge }),
        });
        const { code } = await response.json();
        if (!response.ok || !code) throw Error();
        const callback = new URL("https://code.zmzai.cloud/liveshare/zmzai-auth/callback");
        callback.searchParams.set("code", code);
        callback.searchParams.set("state", state);
        location.replace(callback.href);
      } catch {
        setError(true);
        setBusy(false);
      }
    }}>
      {busy
        ? en ? "Returning to Live Share…" : "正在返回会话分享…"
        : en ? "Confirm sign-in" : "确认登录"}
    </button>
    {error && (
      <p className="text-danger" role="alert">
        {en ? "Authorization failed. Please refresh and try again." : "授权未完成，请刷新重试。"}
      </p>
    )}
  </>;
}
