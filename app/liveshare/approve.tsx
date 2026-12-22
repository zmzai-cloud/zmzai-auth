"use client";
import { useState } from "react";

export function Approve({ challenge, state }: { challenge: string; state: string }) {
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
    }}>{busy ? "正在返回会话分享…" : "确认登录"}</button>
    {error && <p className="text-danger" role="alert">授权未完成，请刷新重试。</p>}
  </>;
}
