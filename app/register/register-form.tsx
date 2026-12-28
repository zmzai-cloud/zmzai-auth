"use client";

import { useState } from "react";

import { Button, Input } from "@zmzai/theme";
import type { Locale } from "@/lib/i18n";

export function RegisterForm({ next, locale = "zh" }: { next: string; locale?: Locale }) {
  const en = locale === "en";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    }).catch(() => null);
    setBusy(false);
    if (!res) {
      setError(en ? "Cannot reach server. Please check your network and try again." : "暂时无法连接，请检查网络后重试。");
      return;
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(j.error ?? (en ? "Registration failed." : "注册失败"));
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <>
        <header className="flex flex-col gap-2">
          <h1 className="font-serif text-[1.75rem] font-bold leading-tight tracking-tight text-ink">
            {en ? "Verification email sent" : "验证邮件已发送"}
          </h1>
        </header>

        <p className="mt-5 text-sm leading-7 text-ink-2">
          {en ? (
            <>
              We sent a verification link to{" "}
              <strong className="font-semibold text-ink">{email}</strong>. Open the email to verify your address before signing in.
            </>
          ) : (
            <>
              我们已向 <strong className="font-semibold text-ink">{email}</strong>{" "}
              发送了验证链接，请打开邮件完成验证后再登录。
            </>
          )}
        </p>

        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="mt-8 w-full"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          onClick={() => {
            window.location.href = `/login${next && next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`;
          }}
        >
          {en ? "Back to sign in" : "返回登录"}
        </Button>
      </>
    );
  }

  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-[1.75rem] font-bold leading-tight tracking-tight text-ink">
          {en ? "Create account" : "创建账号"}
        </h1>
        <p className="text-sm leading-6 text-ink-2">
          {en ? "One account for all ZMZAI products." : "创建可用于全部 ZMZAI 产品的账号。"}
        </p>
      </header>

      <form onSubmit={onSubmit} className="mt-9 flex flex-col gap-5">
        <label className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-ink">{en ? "Name" : "昵称"}</span>
          <Input
            size="lg"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
            placeholder={en ? "How should we address you?" : "怎么称呼你"}
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-ink">{en ? "Email" : "邮箱"}</span>
          <Input
            type="email"
            size="lg"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            placeholder="you@example.com"
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-ink">{en ? "Password" : "密码"}</span>
          <Input
            type="password"
            size="lg"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="new-password"
            placeholder="••••••••••••"
          />
          <span className="text-xs text-ink-3">
            {en ? "At least 8 characters with letters and numbers" : "至少 8 位，含字母和数字"}
          </span>
        </label>

        {error ? (
          <p role="alert" className="border-l-2 border-danger pl-3 text-[13px] leading-6 text-danger">
            {error}
          </p>
        ) : null}

        <Button
          type="submit"
          size="lg"
          disabled={busy}
          className="mt-1 w-full"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
        >
          {busy ? (en ? "Creating account…" : "注册中…") : en ? "Create account" : "注册"}
        </Button>
      </form>

      <p className="mt-8 text-[13px] text-ink-2">
        {en ? "Already have an account?" : "已有账号？"}{" "}
        <a
          href={`/login${next && next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`}
          className="font-medium text-ink underline underline-offset-4 transition-opacity hover:opacity-60"
        >
          {en ? "Sign in" : "登录"}
        </a>
      </p>
    </>
  );
}
