import type { ReactNode } from "react";
import { Sky, Topbar } from "./sky";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-screen">
      <Topbar />
      <main className="auth-shell">
        <Sky />
        <section className="auth-form">{children}</section>
      </main>
    </div>
  );
}
