import { redirect } from "next/navigation";
import { getCurrentUser } from "@/providers/auth/session";
import { AuthShell } from "../auth-shell";
import { Approve } from "./approve";

export default async function LiveShare({ searchParams }: {
  searchParams: Promise<{ challenge?: string; state?: string }>;
}) {
  const { challenge, state } = await searchParams;
  if (!challenge || !/^[\w-]{43}$/.test(challenge) || !state || !/^[\w-]{22,128}$/.test(state)) redirect("/");
  const query = new URLSearchParams({ challenge, state }).toString();
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=" + encodeURIComponent("/liveshare?" + query));
  return <AuthShell>
    <header><h1>登录会话分享</h1></header>
    <p className="my-6 break-words">使用 {user.email} 的 ZMZAI 账号继续。</p>
    <Approve challenge={challenge} state={state} />
  </AuthShell>;
}
