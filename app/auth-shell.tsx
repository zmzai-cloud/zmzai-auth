import type { ReactNode } from "react";
import { BrandLockup } from "@zmzai/theme";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="auth-shell">
      <section className="auth-form">
        <BrandLockup className="self-center mb-7" logoSize={32} markSize={22} />
        {children}
      </section>
    </main>
  );
}
