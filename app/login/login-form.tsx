"use client";

import { useEffect, useState } from "react";

import { Button, Input } from "@zmzai/theme";
import type { Locale } from "@/lib/i18n";

export function LoginForm({
  next,
  error: paramError,
  locale = "zh",
}: {
  next: string;
  error?: string;
  locale?: Locale;
}) {
  const en = locale === "en";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // OAuth 回调失败时把 ?error= 映射成对应语言提示
  useEffect(() => {
    if (!paramError) return;
    const map: Record<string, string> = en
      ? {
          github_invalid_request: "Invalid GitHub sign-in request.",
          github_invalid_state: "GitHub sign-in session expired. Please try again.",
          github_state_mismatch: "GitHub sign-in verification failed. Please try again.",
          github_exchange_failed: "GitHub authorization failed. Please try again.",
          github_no_verified_email: "Verify your primary email on GitHub, then try again.",
          github_email_unverified: "Open the verification email from ZMZAI to verify your original account, then try GitHub again.",
          github_link_conflict: "We couldn't link these accounts. Sign in with the original GitHub account or your existing ZMZAI password. To create a separate account, use a different verified primary email on GitHub.",
          github_link_expired: "This link request has expired or was already used. Start again with GitHub or sign in with your password.",
          github_linked_retry: "GitHub was linked, but sign-in failed. Please sign in again with the same GitHub account.",
          github_cancelled: "GitHub sign-in cancelled. You can sign in with your original account.",
          github_resolve_failed: "Could not resolve your GitHub account. Please try again.",
          github_rate_limited: "Too many GitHub sign-in attempts. Please try again later.",
          account_disabled: "This account has been disabled.",
        }
      : {
          github_invalid_request: "GitHub 登录请求无效",
          github_invalid_state: "GitHub 登录状态已过期，请重试",
          github_state_mismatch: "GitHub 登录状态校验失败，请重试",
          github_exchange_failed: "GitHub 授权失败，请重试",
          github_no_verified_email: "请先在 GitHub 验证主邮箱，再重试登录。",
          github_email_unverified: "请先打开 ZMZAI 注册验证邮件，完成原账号的邮箱验证，再重试 GitHub 登录。",
          github_link_conflict: "无法关联这两个账号。请切换到原来绑定的 GitHub 账号，或使用原 ZMZAI 密码登录。如需新建独立账号，请在 GitHub 换用其他已验证的主邮箱。",
          github_link_expired: "关联请求已过期或已使用。请重新选择 GitHub 登录，或使用原账号密码登录。",
          github_linked_retry: "已完成关联，但登录失败。请用刚关联的 GitHub 账号重新登录。",
          github_cancelled: "已取消 GitHub 登录。你可以用原来的账号登录。",
          github_resolve_failed: "GitHub 账号解析失败，请重试",
          github_rate_limited: "GitHub 登录尝试过多，请稍后再试",
          account_disabled: "账号已禁用",
        };
    setError(map[paramError] ?? (en ? "Sign in failed." : "登录失败"));
  }, [paramError, en]);

  const githubHref = `/api/auth/github?next=${encodeURIComponent(next)}`;
  const registerHref = `/register${next && next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, next }),
    }).catch(() => null);
    setBusy(false);
    if (!res) {
      setError(en ? "Cannot reach server. Please check your network and try again." : "暂时无法连接，请检查网络后重试。");
      return;
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(j.error ?? (en ? "Sign in failed." : "登录失败"));
      return;
    }
    // 跳回来源子域
    window.location.href = j.next ?? "/";
  }

  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-[1.75rem] font-bold leading-tight tracking-tight text-ink">
          {next.startsWith("/desktop?")
            ? en ? "Sign in to ZMZAI Code" : "登录 ZMZAI Code"
            : en ? "Sign in" : "登录账号"}
        </h1>
        <p className="subtitle">
          {next.startsWith("/desktop?")
            ? en ? "After signing in, confirm authorization for this computer." : "登录后，请确认是否授权这台电脑。"
            : en ? "Use your ZMZAI account to access your apps" : "使用 ZMZAI 账号访问你的应用"}
        </p>
      </header>

      <form onSubmit={onSubmit} className="mt-9 flex flex-col gap-5">
        <label className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-ink">{en ? "Email" : "邮箱"}</span>
          <Input
            type="email"
            size="lg"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-ink">{en ? "Password" : "密码"}</span>
          <Input
            type="password"
            size="lg"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={en ? "Enter your password" : "输入密码"}
          />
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
          {busy ? (en ? "Signing in…" : "登录中…") : en ? "Sign in" : "登录"}
        </Button>
      </form>

      <div className="my-7 flex items-center gap-4">
        <span className="h-px flex-1 bg-line" />
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-3">
          {en ? "or" : "或"}
        </span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <a
        href={githubHref}
        className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-sm border border-line text-sm font-semibold text-ink transition-colors hover:border-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
      >
        <GitHubMark />
        {en ? "Continue with GitHub" : "使用 GitHub 登录"}
      </a>

      <p className="mt-8 text-[13px] text-ink-2">
        {en ? "Don't have an account?" : "还没有账号？"}{" "}
        <a href={registerHref} className="font-medium text-ink underline underline-offset-4 transition-opacity hover:opacity-60">
          {en ? "Sign up" : "注册"}
        </a>
      </p>
    </>
  );
}

/** GitHub 官方 mark（16px 网格，与按钮文字同色）。 */
function GitHubMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A7.995 7.995 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}
