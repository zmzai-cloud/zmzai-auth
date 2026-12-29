import { randomBytes } from "node:crypto";

import { z } from "zod";

import { getServerEnv } from "@/config/env";
import { connectMongo } from "@/providers/database/mongodb/connection";
import { AccountModel, UserModel, type UserDocument } from "@zmzai/db";

/** GitHub authorize 入口（web flow）。 */
const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const GITHUB_API_USER = "https://api.github.com/user";
const GITHUB_API_EMAILS = "https://api.github.com/user/emails";

/** 只申请最小权限：读 profile + 读邮箱（含 verified 状态）。 */
const GITHUB_SCOPE = "read:user user:email";

/** /api/auth/github 与 callback 之间用的 state cookie 名。 */
export const GITHUB_STATE_COOKIE =
  process.env.NODE_ENV === "production" ? "__Host-github_oauth_state" : "github_oauth_state";
const GITHUB_STATE_TTL_SECONDS = 5 * 60;

/** GitHub /user 返回的关键字段。 */
export interface GithubUser {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
}

export interface GithubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
}

export interface GithubProviderConfig {
  clientId: string;
  clientSecret: string;
  /** 形如 `${APP_URL}/api/auth/callback/github` */
  redirectUri: string;
}

/** 从 server env 组装 GitHub OAuth 凭据与回调地址。 */
export function buildGithubConfig(
  env: ReturnType<typeof getServerEnv>,
): GithubProviderConfig {
  return {
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    redirectUri: `${env.APP_URL.replace(/\/$/, "")}/api/auth/callback/github`,
  };
}

/** 生成 CSRF state 并告知调用方它应作为 cookie 存活多久。 */
export function newState(): { state: string; maxAge: number } {
  return {
    state: randomBytes(16).toString("base64url"),
    maxAge: GITHUB_STATE_TTL_SECONDS,
  };
}

/** 拼 GitHub authorize URL。 */
export function getAuthorizeUrl(
  cfg: GithubProviderConfig,
  state: string,
): string {
  const url = new URL(GITHUB_AUTHORIZE_URL);
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("redirect_uri", cfg.redirectUri);
  url.searchParams.set("scope", GITHUB_SCOPE);
  url.searchParams.set("state", state);
  // 允许用户在 GitHub 上选换账号（而非静默沿用已登录的 GitHub 账号）
  url.searchParams.set("allow_signup", "true");
  return url.toString();
}

/** code → access_token。 */
export async function exchangeCodeForToken(
  cfg: GithubProviderConfig,
  code: string,
): Promise<string> {
  const res = await fetch(GITHUB_TOKEN_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code,
      redirect_uri: cfg.redirectUri,
    }),
  });
  if (!res.ok) {
    throw new Error(`github token exchange failed: ${res.status}`);
  }
  const data = (await res.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!data.access_token) {
    throw new Error(
      `github token exchange error: ${data.error ?? "no access_token"}`,
    );
  }
  return data.access_token;
}

/** 拉 GitHub 用户 profile。 */
export async function fetchGithubUser(accessToken: string): Promise<GithubUser> {
  const res = await fetch(GITHUB_API_USER, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "zmzai-auth",
    },
  });
  if (!res.ok) {
    throw new Error(`github /user failed: ${res.status}`);
  }
  return z.object({
    id: z.number().int().positive().safe(),
    login: z.string().trim().min(1),
    name: z.string().nullable(),
    avatar_url: z.string().nullable(),
  }).parse(await res.json());
}

/** 拉用户邮箱列表，取 primary && verified 的那个。 */
export async function fetchPrimaryVerifiedEmail(
  accessToken: string,
): Promise<string | null> {
  const res = await fetch(GITHUB_API_EMAILS, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "zmzai-auth",
    },
  });
  if (!res.ok) {
    throw new Error(`github /user/emails failed: ${res.status}`);
  }
  const emails = (await res.json()) as GithubEmail[];
  const primary = emails.find((e) => e.primary === true && e.verified === true);
  const parsed = z.string().trim().email().max(254).safeParse(primary?.email);
  return parsed.success ? parsed.data.toLowerCase() : null;
}

export interface GithubIdentity {
  providerAccountId: string;
  username: string;
  email: string;
  avatarUrl: string | null;
}

type GithubResolution =
  | { kind: "login"; user: UserDocument }
  | { kind: "confirm"; userId: string; identity: GithubIdentity }
  | {
      kind: "error";
      error:
        | "github_no_verified_email"
        | "github_link_conflict"
        | "github_email_unverified"
        | "account_disabled"
        | "github_exchange_failed";
    };

export function isDuplicateKey(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

/** 只有稳定的 GitHub ID 能直接识别已有账号。邮箱相同只允许发起确认。 */
export async function resolveGithubLogin(
  githubUser: GithubUser,
  accessToken: string,
): Promise<GithubResolution> {
  const db = await connectMongo();
  const providerAccountId = String(githubUser.id);
  const existing = await AccountModel.findOne({ provider: "github", providerAccountId });
  if (existing) {
    const user = await UserModel.findById(existing.userId);
    if (!user) return { kind: "error", error: "github_link_conflict" };
    return { kind: "login", user };
  }

  let email;
  try {
    email = await fetchPrimaryVerifiedEmail(accessToken);
  } catch {
    return { kind: "error", error: "github_exchange_failed" };
  }
  if (!email) return { kind: "error", error: "github_no_verified_email" };

  const identity = {
    providerAccountId,
    username: githubUser.login,
    email,
    avatarUrl: githubUser.avatar_url,
  };
  const matched = await UserModel.findOne({ email }).select("+passwordHash");
  if (matched) {
    if (matched.status !== "active") return { kind: "error", error: "account_disabled" };
    if (!matched.emailVerified) return { kind: "error", error: "github_email_unverified" };
    if (
      matched.passwordHash.startsWith("!") ||
      (await AccountModel.exists({ provider: "github", userId: matched._id }))
    ) {
      return { kind: "error", error: "github_link_conflict" };
    }
    return { kind: "confirm", userId: String(matched._id), identity };
  }

  // 首次注册的两条记录同时提交。唯一键竞争失败时绝不按邮箱认领赢家。
  try {
    const user = await db.connection.transaction(async (session) => {
      const [created] = await UserModel.create(
        [{
          name: (githubUser.name?.trim() || githubUser.login).slice(0, 80),
          email,
          passwordHash: `!oauth:${randomBytes(32).toString("hex")}`,
          role: "user",
          status: "active",
          emailVerified: true,
        }],
        { session },
      );
      await AccountModel.create(
        [{ userId: created._id, provider: "github", ...identity }],
        { session },
      );
      return created;
    });
    return { kind: "login", user };
  } catch (error) {
    if (isDuplicateKey(error)) return { kind: "error", error: "github_link_conflict" };
    throw error;
  }
}
