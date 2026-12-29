import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getServerEnv } from "@/config/env";
import { finishGithubLink, LINK_COOKIE } from "@/providers/auth/github-link";
import { safeNext } from "@/providers/auth/redirect";
import { createSession } from "@/providers/auth/session";

const requestId = z.string().regex(/^[a-f0-9]{32}$/);
const form = z.discriminatedUnion("action", [
  z.object({ requestId, action: z.literal("cancel") }).strict(),
  z
    .object({
      requestId,
      action: z.literal("confirm"),
      password: z.string().min(1).max(128),
    })
    .strict(),
]);

export async function POST(req: NextRequest) {
  const env = getServerEnv();
  if (req.headers.get("origin") !== new URL(env.APP_URL).origin) {
    return new NextResponse(null, { status: 403 });
  }
  const body = await req.formData().catch(() => null);
  const parsed = form.safeParse(body && Object.fromEntries(body));
  if (!parsed.success) return new NextResponse(null, { status: 400 });

  function redirect(path: string, error?: string, next?: string) {
    const url = new URL(path, env.APP_URL);
    if (error) url.searchParams.set("error", error);
    if (next && next !== "/") url.searchParams.set("next", safeNext(next));
    const res = NextResponse.redirect(url, 303);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  const token = req.cookies.get(LINK_COOKIE)?.value;
  if (!token) return redirect("/login", "github_link_expired");
  const data = parsed.data;
  let result;
  try {
    result = await finishGithubLink(
      token,
      data.requestId,
      data.action === "cancel" ? { type: "cancel" } : { type: "confirm", password: data.password },
    );
  } catch {
    return redirect("/login", "github_resolve_failed");
  }
  // 过期或旧标签页不清除可能属于另一笔请求的 cookie。
  if (!result) return redirect("/login", "github_link_expired");
  if (result.kind === "retry") return redirect("/link-github", "password");

  let res;
  if (result.kind === "linked") {
    try {
      await createSession(result.user);
      res = redirect(safeNext(result.next));
    } catch {
      // 绑定已经提交，登录失败时可用同一个 GitHub ID 重新登录。
      res = redirect("/login", "github_linked_retry", result.next);
    }
  } else {
    const error =
      result.kind === "limited"
        ? "github_rate_limited"
        : result.kind === "conflict"
          ? "github_link_conflict"
          : "github_cancelled";
    res = redirect("/login", error, result.next);
  }
  res.cookies.set(LINK_COOKIE, "", {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
