import { randomBytes } from "node:crypto";

import bcrypt from "bcryptjs";

import { AccountModel, generateToken, hashToken, UserModel } from "@zmzai/db";
import { requireAuthSecret } from "@/config/env";
import { connectMongo } from "@/providers/database/mongodb/connection";
import { type GithubIdentity, isDuplicateKey } from "./github";
import { safeNext } from "./redirect";

export const LINK_COOKIE =
  process.env.NODE_ENV === "production" ? "__Host-github_link" : "github_link";
export const LINK_TTL = 5 * 60;
const MAX_ATTEMPTS = 5;

interface LinkRequest {
  _id: string; // 浏览器令牌的摘要，仅服务端使用
  requestId: string;
  userId: string;
  identity: GithubIdentity;
  next: string;
  attempts: number;
  expiresAt: Date;
}

async function requests() {
  const db = await connectMongo();
  return db.connection.collection<LinkRequest>("githublinkrequests");
}

function digest(token: string) {
  return hashToken(requireAuthSecret(), `github-link:${token}`);
}

export async function startGithubLink(userId: string, identity: GithubIdentity, next: string) {
  const links = await requests();
  await links.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const token = generateToken();
  await links.insertOne({
    _id: digest(token),
    requestId: randomBytes(16).toString("hex"),
    userId,
    identity,
    next: safeNext(next),
    attempts: 0,
    expiresAt: new Date(Date.now() + LINK_TTL * 1000),
  });
  return token;
}

export async function pendingGithubLink(token: string | undefined) {
  if (!token) return null;
  const links = await requests();
  return links.findOne({
    _id: digest(token),
    expiresAt: { $gt: new Date() },
    attempts: { $lt: MAX_ATTEMPTS },
  });
}

// 页面 ID 和 HttpOnly cookie 必须同时匹配，避免旧标签页确认或取消新请求。
export async function finishGithubLink(
  token: string,
  requestId: string,
  action: { type: "cancel" } | { type: "confirm"; password: string },
) {
  const links = await requests();
  const match = {
    requestId,
    _id: digest(token),
    expiresAt: { $gt: new Date() },
  };
  if (action.type === "cancel") {
    const cancelled = await links.findOneAndDelete(match);
    return cancelled ? ({ kind: "cancelled", next: cancelled.next } as const) : null;
  }

  const pending = await links.findOneAndUpdate(
    { ...match, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { returnDocument: "after" },
  );
  if (!pending) return null;

  const { identity, userId, next } = pending;
  const owner = { _id: userId, email: identity.email, status: "active", emailVerified: true };
  const user = await UserModel.findOne(owner).select("+passwordHash");
  if (!user || user.passwordHash.startsWith("!")) {
    await links.deleteOne(match);
    return { kind: "conflict", next } as const;
  }
  if (!(await bcrypt.compare(action.password, user.passwordHash))) {
    if (pending.attempts < MAX_ATTEMPTS) return { kind: "retry" } as const;
    await links.deleteOne(match);
    return { kind: "limited", next } as const;
  }

  const db = await connectMongo();
  try {
    return await db.connection.transaction(async (session) => {
      const consumed = await links.findOneAndDelete(
        { ...match, expiresAt: { $gt: new Date() } },
        { session },
      );
      if (!consumed) return null;

      if (await AccountModel.exists({ provider: "github", userId }).session(session)) {
        return { kind: "conflict", next } as const;
      }

      // 共享 Account 只对 provider + providerAccountId 唯一。通过写同一个
      // User 串行化不同 GitHub ID 的确认，并复核密码、邮箱、状态是否已变更。
      const verified = await UserModel.findOneAndUpdate(
        { ...owner, passwordHash: user.passwordHash },
        { $currentDate: { updatedAt: true } },
        { session, timestamps: false },
      );
      if (!verified) {
        return { kind: "conflict", next } as const;
      }
      await AccountModel.create([{ userId, provider: "github", ...identity }], { session });
      return { kind: "linked", user: verified, next } as const;
    });
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    await links.deleteOne(match);
    return { kind: "conflict", next } as const;
  }
}
