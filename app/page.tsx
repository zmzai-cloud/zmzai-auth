import Link from "next/link";
import { redirect } from "next/navigation";

import { Arrow, Sky, Topbar } from "./sky";
import { getLocale } from "@/lib/i18n";
import { allProducts } from "@/lib/products";
import { getCurrentUser } from "@/providers/auth/session";
import { safeNext } from "@/providers/auth/redirect";

import { LogoutButton } from "./logout-button";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getCurrentUser();
  const { next } = await searchParams;

  if (!user) {
    // 未登录 → 登录页；带上 next 让登录后能跳回来源子站
    const target = safeNext(next);
    redirect(
      target === "/" ? "/login" : `/login?next=${encodeURIComponent(target)}`,
    );
  }

  // 已登录 + 从子站带 next 过来 → 直达来源站，不停在通用落地页
  if (next) {
    redirect(safeNext(next));
  }

  const locale = await getLocale();
  const en = locale === "en";

  return (
    <div className="account-home">
      <Topbar locale={locale}>
        <LogoutButton locale={locale} />
      </Topbar>
      <main>
        <section className="profile">
          <Sky />
          <span className="avatar" aria-hidden="true">
            {Array.from(user.name || user.email)[0]?.toUpperCase()}
          </span>
          <div className="details">
            <h1>{en ? `Hello, ${user.name || user.email}` : `你好，${user.name || user.email}`}</h1>
            <div className="address">
              <span>{user.email}</span>
              {user.emailVerified && (
                <span className="verified">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                  >
                    <circle cx="10" cy="10" r="9" fill="currentColor" />
                    <path
                      d="m6 10 3 3 5-6"
                      fill="none"
                      stroke="white"
                      strokeWidth="2"
                    />
                  </svg>
                  {en ? "Email verified" : "邮箱已验证"}
                </span>
              )}
            </div>
          </div>
        </section>
        <section className="apps">
          <h2>{en ? "My Apps" : "我的应用"}</h2>
          <ul>
            {allProducts.map((p) => (
              <li key={p.id}>
                <Link href={p.href} className="product">
                  <span className={"symbol " + p.id}>
                    <svg
                      viewBox="0 0 24 24"
                      width="25"
                      height="25"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d={icons[p.id]} />
                    </svg>
                  </span>
                  <strong>{p.name}</strong>
                  <Arrow />
                  <p>{en ? p.taglineEn : p.tagline}</p>
                  {p.status !== "live" && (
                    <small>
                      {p.status === "building"
                        ? en ? "Building" : "建设中"
                        : en ? "Planned" : "规划中"}
                    </small>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

const icons: Record<string, string> = {
  hub: "M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z",
  workos: "m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5",
  code: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  relay: "M2 8h16l-4-4m8 12H6l4 4",
  sandbox: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5",
  memory:
    "M5 5h14a2 2 0 0 1 2 2v13H6a3 3 0 0 1-3-3V7a2 2 0 0 1 2-2ZM3 17a3 3 0 0 1 3-3h15M8 5v9m4-5h5",
};
