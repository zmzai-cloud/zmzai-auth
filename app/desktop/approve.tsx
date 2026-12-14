"use client";
import { useState } from "react";
export function Approve({
  port,
  challenge,
}: {
  port: string;
  challenge: string;
}) {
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
        {busy ? "正在返回工作台…" : "确认登录 ZMZAI Code"}
      </button>
      {error && (
        <p className="text-danger" role="alert">
          授权未完成，请刷新重试。
        </p>
      )}
      <a className="mt-5 text-center" href="/">
        取消
      </a>
    </>
  );
}
