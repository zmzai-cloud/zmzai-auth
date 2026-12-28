import type { ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import { Sky, Topbar } from "./sky";

export function AuthShell({
  children,
  locale = "zh",
}: {
  children: ReactNode;
  locale?: Locale;
}) {
  return (
    <div className="auth-screen">
      <Topbar locale={locale} />
      <main className="auth-shell">
        <Sky />
        <section className="auth-form">{children}</section>
      </main>
    </div>
  );
}
