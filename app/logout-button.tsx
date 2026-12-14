"use client";
import { useId, useRef, useState } from "react";
export function LogoutButton() {
  const heading = useId();
  const modal = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  return (
    <>
      <button
        className="rounded-lg border border-line bg-white px-4 py-2 text-sm"
        onClick={() => modal.current?.showModal()}
      >
        退出登录
      </button>
      <dialog
        ref={modal}
        className="m-auto w-[min(90vw,390px)] rounded-2xl p-7 shadow-xl backdrop:bg-black/35"
        aria-labelledby={heading}
      >
        <h2 id={heading} className="text-xl font-semibold">
          退出 ZMZAI 账号？
        </h2>
        <p className="my-4 text-sm leading-6">
          此浏览器中的 ZMZAI 产品将一起退出。已授权的桌面客户端不受影响。
        </p>
        {failed && <p role="alert">退出失败，请检查网络后重试。</p>}
        <div className="flex justify-end gap-5">
          <button
            autoFocus
            disabled={busy}
            onClick={() => modal.current?.close()}
          >
            取消
          </button>
          <button
            className="rounded-lg bg-red-700 px-4 py-2 text-white"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const res = await fetch("/api/logout", { method: "POST" }).catch(
                () => null,
              );
              if (res?.ok) location.replace("/login");
              else {
                setFailed(true);
                setBusy(false);
              }
            }}
          >
            {busy ? "退出中…" : "确认退出"}
          </button>
        </div>
      </dialog>
    </>
  );
}
