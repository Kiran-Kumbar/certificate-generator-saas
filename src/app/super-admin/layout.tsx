"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { ToastProvider } from "@/components/ui/toast";
import { WorkspaceProvider, useWorkspace } from "@/components/workspace";
import { ThemeToggle } from "@/components/theme";

function TopBar() {
  const { workspace } = useWorkspace();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore: we leave either way */
    }
    window.location.assign(new URL("/login", window.location.origin).href);
  };

  const user = workspace?.user;

  return (
    <header className="glass sticky top-0 z-30 border-b border-slate-200/70">
      <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/super-admin" className="flex min-w-0 items-center gap-2.5 rounded-[10px] py-1 pr-2">
          <Image src="/onqeva-logo.png" alt="Onqeva" width={32} height={32} className="h-8 w-8 shrink-0 object-contain" priority />
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold leading-tight tracking-tight text-gradient-brand">Onqeva</span>
            <span className="block text-[11.5px] leading-tight text-slate-500">Platform console</span>
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-1 sm:gap-3">
          {user ? (
            <div className="hidden items-center gap-2.5 sm:flex">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-sky-600 to-[var(--brand-accent)] text-[12px] font-semibold text-white shadow-[0_4px_14px_-4px_var(--primary-glow)]">
                {(user.name || user.email).slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 max-w-[220px] leading-tight">
                <div className="truncate text-[13px] font-medium text-slate-900">{user.name || user.email}</div>
                <div className="truncate text-[11.5px] text-slate-500">{user.email}</div>
              </div>
            </div>
          ) : (
            <span className="hidden h-8 w-36 animate-pulse rounded-full bg-slate-100 sm:block" />
          )}
          <ThemeToggle />
          <span className="hidden h-6 w-px bg-slate-200 sm:block" />
          <button
            onClick={signOut}
            disabled={signingOut}
            className="inline-flex h-11 sm:h-9 items-center gap-2 rounded-[10px] px-3 text-[13px] font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-60"
          >
            <LogOut size={16} />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </div>
    </header>
  );
}

function Guard({ children }: { children: React.ReactNode }) {
  const { workspace, loading } = useWorkspace();
  const denied = !loading && !!workspace && !workspace.isSuperAdmin;

  useEffect(() => {
    if (denied) window.location.replace("/dashboard");
  }, [denied]);

  if (denied) return null;
  return <>{children}</>;
}

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceProvider>
      <ToastProvider>
        <div className="relative min-h-screen text-slate-900">
          <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <div className="absolute inset-0 bg-[var(--background)]" />
          <div className="absolute -top-40 left-[8%] h-[520px] w-[520px] rounded-full bg-sky-500/15 blur-[120px] animate-aurora dark:bg-sky-500/20" />
          <div className="absolute -top-24 right-[-6%] h-[460px] w-[460px] rounded-full bg-[var(--brand-accent)] opacity-[0.08] blur-[120px] animate-aurora [animation-delay:-7s] dark:opacity-[0.14]" />
          <div className="absolute inset-0 bg-grid opacity-40 mask-fade-b dark:opacity-60" />
        </div>
          <TopBar />
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10 animate-page-in origin-top">
            <Guard>{children}</Guard>
          </main>
          <footer className="mx-auto max-w-7xl px-4 pb-8 text-[11.5px] text-slate-400 sm:px-6 lg:px-8">
            Onqeva platform console · Changes here affect every institute on the platform.
          </footer>
        </div>
      </ToastProvider>
    </WorkspaceProvider>
  );
}
