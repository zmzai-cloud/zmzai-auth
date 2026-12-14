import { redirect } from "next/navigation";
import { getCurrentUser } from "@/providers/auth/session";
import { AuthShell } from "../auth-shell";
import { Approve } from "./approve";

export default async function Desktop({
  searchParams,
}: {
  searchParams: Promise<{ port?: string; challenge?: string }>;
}) {
  const { port, challenge } = await searchParams;
  if (
    typeof port !== "string" ||
    typeof challenge !== "string" ||
    !port ||
    !/^\d{4,5}$/.test(port) ||
    +port < 1024 ||
    +port > 65535 ||
    !challenge ||
    !/^[\w-]{43}$/.test(challenge)
  )
    redirect("/");
  const user = await getCurrentUser();
  if (!user)
    redirect(
      "/login?next=" +
        encodeURIComponent("/desktop?port=" + port + "&challenge=" + challenge),
    );
  return (
    <AuthShell>
      <header>
        <h1>登录 ZMZAI Code</h1>
      </header>
      <p className="my-6 break-words">
        以 <strong>{user.email}</strong> 登录这台电脑上的 ZMZAI
        Code。仅在你刚刚从客户端发起登录时继续。
      </p>
      <Approve port={port} challenge={challenge} />
    </AuthShell>
  );
}
