import { type NextRequest, NextResponse } from "next/server";

import { getServerEnv } from "@/config/env";
import { createSession } from "@/providers/auth/session";
import { safeNext } from "@/providers/auth/redirect";
import {
  GITHUB_STATE_COOKIE,
  buildGithubConfig,
  exchangeCodeForToken,
  fetchGithubUser,
  resolveGithubLogin,
} from "@/providers/auth/github";
import { LINK_COOKIE, LINK_TTL, startGithubLink } from "@/providers/auth/github-link";

export const dynamic = "force-dynamic";

// 简单内存限流（与 /api/login 同模式，独立 key）
const attempts = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const rec = attempts.get(key);
  if (!rec || now > rec.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (rec.count >= 10) return false;
  rec.count++;
  return true;
}

function loginRedirect(error: string, next = "/") {
  const url = new URL("/login", getServerEnv().APP_URL);
  url.searchParams.set("error", error);
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export async function GET(req: NextRequest) {
  const env = getServerEnv();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!checkRateLimit(`github:${ip}`)) return loginRedirect("github_rate_limited");

  const cookie = req.cookies.get(GITHUB_STATE_COOKIE)?.value;
  const params = req.nextUrl.searchParams;
  const state = params.get("state");
  if (!cookie || !state) return loginRedirect("github_invalid_request");

  let parsed;
  try {
    parsed = JSON.parse(cookie);
  } catch {
    return loginRedirect("github_invalid_state");
  }
  if (parsed?.state !== state || typeof parsed.next !== "string") {
    return loginRedirect("github_state_mismatch");
  }
  const next = safeNext(parsed.next);
  const cookieOptions = {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
  function finish(res: NextResponse) {
    res.cookies.set(GITHUB_STATE_COOKIE, "", { ...cookieOptions, maxAge: 0 });
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
  const fail = (error: string) => finish(loginRedirect(error, next));
  if (params.get("error") === "access_denied") return fail("github_cancelled");
  const code = params.get("code");
  if (!code || params.has("error")) return fail("github_invalid_request");

  let accessToken;
  let githubUser;
  try {
    accessToken = await exchangeCodeForToken(buildGithubConfig(env), code);
    githubUser = await fetchGithubUser(accessToken);
  } catch {
    return fail("github_exchange_failed");
  }

  try {
    const result = await resolveGithubLogin(githubUser, accessToken);
    if (result.kind === "error") return fail(result.error);
    if (result.kind === "confirm") {
      const token = await startGithubLink(result.userId, result.identity, next);
      const res = NextResponse.redirect(new URL("/link-github", env.APP_URL));
      res.cookies.set(LINK_COOKIE, token, { ...cookieOptions, maxAge: LINK_TTL });
      return finish(res);
    }
    const { user } = result;
    if (user.status !== "active") return fail("account_disabled");
    if (!user.emailVerified && user.role !== "admin") return fail("github_email_unverified");
    await createSession(user);
    return finish(NextResponse.redirect(new URL(next, env.APP_URL)));
  } catch {
    return fail("github_resolve_failed");
  }
}
