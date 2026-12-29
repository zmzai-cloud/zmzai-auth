import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getLocale } from "@/lib/i18n";
import { LINK_COOKIE, pendingGithubLink } from "@/providers/auth/github-link";
import { AuthShell } from "../auth-shell";

export default async function LinkGithubPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const pending = await pendingGithubLink((await cookies()).get(LINK_COOKIE)?.value);
  if (!pending) redirect("/login?error=github_link_expired");

  const locale = await getLocale();
  const en = locale === "en";
  const { email, username, providerAccountId } = pending.identity;
  const failed = (await searchParams).error === "password";
  const { requestId } = pending;
  return (
    <AuthShell locale={locale}>
      <header className="flex flex-col gap-2">
        <h1>{en ? "Link GitHub to ZMZAI?" : "确认关联 GitHub 账号"}</h1>
        <p className="subtitle">
          {en
            ? "This email already has a ZMZAI account. No accounts have been linked."
            : "此邮箱已有 ZMZAI 账号，目前尚未关联。"}
        </p>
      </header>

      <dl className="mt-6 grid gap-1 text-sm">
        <dt className="text-ink-2">{en ? "Existing ZMZAI account" : "原 ZMZAI 账号"}</dt>
        <dd className="break-all font-semibold">{email}</dd>
        <dt className="mt-2 text-ink-2">GitHub</dt>
        <dd className="break-all font-semibold">
          @{username} · ID {providerAccountId}
        </dd>
      </dl>
      <p className="mt-4 leading-6">
        {en
          ? "Once linked, this GitHub account can sign in to your ZMZAI apps. Only confirm if both accounts are yours."
          : "关联后，这个 GitHub 账号就能登录你的 ZMZAI 应用。请确认两个账号都属于你。"}
      </p>

      <form className="flex flex-col" method="post" action="/api/auth/github/link">
        <input type="hidden" name="requestId" value={requestId} />
        <label className="flex flex-col gap-2 text-sm font-medium">
          {en ? "Existing ZMZAI password" : "原 ZMZAI 账号密码"}
          <input
            name="password"
            type="password"
            required
            maxLength={128}
            autoComplete="current-password"
            aria-invalid={failed}
          />
        </label>
        {failed && (
          <p className="text-sm text-danger" role="alert">
            {en
              ? "Incorrect ZMZAI password. Try again or cancel to sign in another way."
              : "ZMZAI 密码不正确。请重试，或取消后改用原来的方式登录。"}
          </p>
        )}
        <button type="submit" name="action" value="confirm">
          {en ? "Link and sign in" : "确认关联并登录"}
        </button>
      </form>
      <form method="post" action="/api/auth/github/link" className="text-center">
        <input type="hidden" name="requestId" value={requestId} />
        <button
          className="cursor-pointer text-sm underline underline-offset-4"
          name="action"
          value="cancel"
        >
          {en ? "Cancel and return to sign-in" : "取消关联，返回登录"}
        </button>
      </form>
    </AuthShell>
  );
}
