"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { playGenie } from "@/lib/genie";
import { WindowPointer } from "@/components/window-pointer";
import {
  Award,
  ClipboardList,
  ExternalLink,
  FileText,
  FolderKanban,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  UploadCloud,
  Users,
  X,
  ArrowLeftRight,
} from "lucide-react";
import { ToastProvider } from "@/components/ui/toast";
import { WorkspaceProvider, brandStyle, useWorkspace } from "@/components/workspace";
import { warmPage } from "@/lib/client-cache";
import { TenantLogo } from "@/components/ui/kit";
import { ThemeToggle } from "@/components/theme";
import { cn } from "@/lib/utils";

type NavItem = { name: string; href: string; icon: typeof Award; manageOnly?: boolean };

const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "",
    items: [{ name: "Overview", href: "/dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Students",
    items: [
      { name: "Applications", href: "/dashboard/applications", icon: ClipboardList },
      { name: "Programs & Forms", href: "/dashboard/programs", icon: GraduationCap },
    ],
  },
  {
    label: "Documents",
    items: [
      { name: "Issued Documents", href: "/dashboard/certificates", icon: Award },
      { name: "Setups & Bulk Issue", href: "/dashboard/setups", icon: FileText },
      { name: "Template Editor", href: "/dashboard/templates", icon: FolderKanban },
      { name: "Saved Designs", href: "/dashboard/designs", icon: Layers },
      { name: "Asset Library", href: "/dashboard/assets", icon: UploadCloud },
    ],
  },
  {
    label: "Workspace",
    items: [
      { name: "Settings", href: "/dashboard/settings", icon: Settings },
      { name: "Team", href: "/dashboard/team", icon: Users, manageOnly: true },
    ],
  },
];

const SIDEBAR_KEY = "onq.sidebar.collapsed";

const allItems = navGroups.flatMap((g) => g.items);

/**
 * macOS-style launch (Genie): the page pours out of the sidebar item that was clicked,
 * like an app window growing out of its Dock icon. The click point is kept here
 * (outside React) and consumed by the next <main> that mounts.
 */
let launchOrigin: { x: number; y: number; t: number } | null = null;
function markLaunch(e: React.MouseEvent<HTMLElement>) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  const r = e.currentTarget.getBoundingClientRect();
  launchOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2, t: performance.now() };
}

function activeItem(pathname: string) {
  return [...allItems]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => (i.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(i.href)));
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { workspace, canManage } = useWorkspace();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  // Width animates only after the saved state is restored, so reloads don't slide.
  const [animateAside, setAnimateAside] = useState(false);

  // Restore the desktop sidebar state; Ctrl/Cmd+B toggles it like macOS apps.
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(SIDEBAR_KEY) === "1") setCollapsed(true);
    } catch {
      /* storage blocked */
    }
    const id = window.setTimeout(() => setAnimateAside(true), 150);
    return () => window.clearTimeout(id);
  }, []);
  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, c ? "0" : "1");
      } catch {
        /* storage blocked */
      }
      return !c;
    });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "b") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (window.location.pathname.startsWith("/dashboard/templates")) return; // editor uses Ctrl+B for bold
      e.preventDefault();
      toggleCollapsed();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setSidebarOpen(false), [pathname]);

  // Zoom the freshly mounted page out of the clicked sidebar item (before first paint).
  const mainRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // On desktop the page scrolls inside the window panel, so reset it per page.
    if (panelRef.current) panelRef.current.scrollTop = 0;
    const main = mainRef.current;
    const o = launchOrigin;
    launchOrigin = null;
    if (!main || !o || performance.now() - o.t > 4000) return;
    main.classList.remove("animate-page-in");
    // macOS Genie: the page pours out of the clicked item through a curved funnel.
    // On desktop the whole window (border, header, page) pours out, like a Mac window.
    const panel = panelRef.current;
    const windowed = panel && window.matchMedia("(min-width: 768px)").matches;
    if (playGenie(windowed ? panel : main, o.y)) return;
    // Fallback (no clip-path path() support): plain zoom from the item.
    const rect = main.getBoundingClientRect();
    const view = Math.min(rect.height, window.innerHeight - Math.max(rect.top, 0));
    // Clamp the vertical origin into the visible part of the page so the zoom reads on screen.
    const oy = Math.max(0, Math.min(o.y - rect.top, view));
    main.style.transformOrigin = `${o.x - rect.left}px ${oy}px`;
    main.classList.remove("animate-page-in");
    main.classList.add("animate-app-launch");
  }, [pathname]);

  const inst = workspace?.institution;
  const current = activeItem(pathname);

  const exitTenant = async () => {
    setLeaving(true);
    try {
      const res = await fetch("/api/super-admin/act-as", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ institutionId: null }),
      });
      const data = await res.json().catch(() => ({}));
      window.location.href = data.redirectTo || "/super-admin";
    } catch {
      setLeaving(false);
    }
  };

  const signOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    window.location.href = "/login";
  };

  const renderSidebar = (mini: boolean) => (
    <div className="flex h-full flex-col">
      <div className={cn("flex items-center gap-3 pb-4 mb-3 border-b border-slate-200/70", mini ? "justify-center px-0" : "px-2")}>
        {inst ? (
          <TenantLogo name={inst.name} logoUrl={inst.logoUrl} color={inst.primaryColor} size={mini ? 36 : 40} />
        ) : (
          <span className={cn("rounded-[10px] bg-slate-100 animate-pulse", mini ? "h-9 w-9" : "h-10 w-10")} />
        )}
        {!mini && (
          <div className="min-w-0 flex-1 animate-fade-in">
            <div className="text-[14px] font-semibold text-slate-900 tracking-tight truncate">
              {inst?.name || (workspace ? "Workspace" : " ")}
            </div>
            <div className="text-[11px] text-slate-500 truncate">{inst?.tagline || "Powered by Onqeva"}</div>
          </div>
        )}
      </div>

      <nav className={cn("flex-1 overflow-y-auto overflow-x-hidden -mx-1 px-1", mini ? "space-y-3" : "space-y-4")} aria-label="Main">
        {navGroups.map((group) => {
          const items = group.items.filter((i) => !i.manageOnly || canManage);
          if (!items.length) return null;
          return (
            <div key={group.label || "root"}>
              {group.label &&
                (mini ? (
                  <div aria-hidden className="mx-auto mb-2 h-px w-6 bg-slate-200" />
                ) : (
                  <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">{group.label}</div>
                ))}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = current?.href === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={markLaunch}
                      onMouseEnter={() => warmPage(item.href)}
                      onFocus={() => warmPage(item.href)}
                      title={mini ? item.name : undefined}
                      aria-label={mini ? item.name : undefined}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center rounded-[10px] h-10 md:h-9 text-[13.5px] font-medium transition-all duration-200",
                        mini ? "justify-center px-0 mx-auto w-10" : "gap-3 px-3",
                        isActive
                          ? "dock-active text-slate-900"
                          : cn("text-slate-600 hover:bg-slate-100/80 hover:text-slate-900", !mini && "hover:translate-x-0.5")
                      )}
                    >
                      {isActive && (
                        // macOS Dock "open app" dot.
                        <span aria-hidden className={cn("dock-dot absolute top-1/2 -translate-y-1/2", mini ? "-left-[7px]" : "-left-2")} />
                      )}
                      <Icon size={17} className={cn("shrink-0", isActive ? "text-sky-600" : "text-slate-400 transition-colors group-hover:text-sky-600")} />
                      {!mini && <span className="truncate">{item.name}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}

        {workspace?.isSuperAdmin && (
          <div>
            {mini ? (
              <div aria-hidden className="mx-auto mb-2 h-px w-6 bg-slate-200" />
            ) : (
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">Platform</div>
            )}
            <Link
              href="/super-admin"
              onClick={markLaunch}
              title={mini ? "Super Admin" : undefined}
              aria-label={mini ? "Super Admin" : undefined}
              className={cn(
                "flex items-center rounded-[10px] h-10 md:h-9 text-[13.5px] font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
                mini ? "justify-center mx-auto w-10" : "gap-3 px-3"
              )}
            >
              <ShieldCheck size={17} className="text-slate-400 shrink-0" />
              {!mini && "Super Admin"}
            </Link>
          </div>
        )}
      </nav>

      <div className="pt-3 mt-3 border-t border-slate-200/70 space-y-1">
        {workspace && (
          <div
            className={cn("flex items-center gap-2.5 rounded-[10px] py-2", mini ? "justify-center px-0" : "px-2")}
            title={mini ? workspace.user.name || workspace.user.email : undefined}
          >
            <span className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-sky-600 to-[var(--brand-accent)] text-white text-[12px] font-semibold inline-flex items-center justify-center shadow-[0_4px_14px_-4px_var(--primary-glow)]">
              {(workspace.user.name || workspace.user.email).slice(0, 1).toUpperCase()}
            </span>
            {!mini && (
              <>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-slate-900 truncate">{workspace.user.name || workspace.user.email}</div>
                  <div className="text-[11px] text-slate-500 truncate capitalize">{workspace.user.role.replace("_", " ")}</div>
                </div>
                <ThemeToggle className="h-8 w-8 shrink-0 md:hidden" />
              </>
            )}
          </div>
        )}
        <button
          onClick={signOut}
          title={mini ? "Sign out" : undefined}
          aria-label="Sign out"
          className={cn(
            "flex items-center rounded-[10px] h-9 text-[13px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors",
            mini ? "justify-center mx-auto w-10" : "w-full gap-2.5 px-3"
          )}
        >
          <LogOut size={16} className="shrink-0" />
          {!mini && "Sign out"}
        </button>
        {!mini && (
          <div className="px-3 pt-1 text-[10.5px] text-slate-400">
            Powered by <span className="font-semibold text-slate-500">Onqeva</span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen md:h-screen md:overflow-hidden flex flex-col text-slate-900" style={brandStyle(inst?.primaryColor, inst?.accentColor)}>
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-[var(--background)]" />
        <div className="absolute -top-40 right-[4%] h-[520px] w-[520px] rounded-full bg-sky-500/15 blur-[120px] animate-aurora dark:bg-sky-500/[0.09]" />
        <div className="absolute bottom-[-24%] left-[-6%] h-[440px] w-[560px] rounded-full bg-sky-500/10 blur-[140px] animate-aurora [animation-delay:-8s] dark:bg-sky-500/[0.05]" />
        <div className="absolute inset-0 bg-grid opacity-40 mask-fade-b dark:opacity-100" />
      </div>
      {workspace?.actingAs && inst && (
        <div className="sticky top-0 z-40 flex items-center justify-center gap-3 bg-slate-900 px-4 py-2 text-[12.5px] text-white dark:bg-[#141416] dark:border-b dark:border-[#fff]/[0.08]">
          <ShieldCheck size={14} className="text-sky-300 shrink-0" />
          <span className="truncate">
            You&apos;re viewing <strong className="font-semibold">{inst.name}</strong> as super admin. Changes apply to this institute.
          </span>
          <button
            onClick={exitTenant}
            disabled={leaving}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 font-medium hover:bg-white/20"
          >
            <ArrowLeftRight size={13} />
            {leaving ? "Leaving…" : "Back to platform"}
          </button>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        <aside
          data-desktop-nav
          className={cn(
            "hidden md:flex shrink-0 flex-col pt-4 pb-3 h-full",
            animateAside && "transition-[width,padding] duration-300 ease-[var(--ease-apple)]",
            collapsed ? "w-[72px] px-2" : "w-64 px-3"
          )}
        >
          {renderSidebar(collapsed)}
        </aside>

        {sidebarOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px] animate-fade-in" onClick={() => setSidebarOpen(false)} />
            <aside className="relative w-72 max-w-[85vw] h-full bg-white p-3 pt-4 shadow-2xl animate-[slide-in-left_0.3s_var(--ease-apple)_both]">
              {renderSidebar(false)}
              <button
                className="absolute top-3 right-3 h-9 w-9 inline-flex items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation"
              >
                <X size={18} />
              </button>
            </aside>
          </div>
        )}

        {/* Desktop: the page lives in a macOS-style window that points at the active item. */}
        <div ref={panelRef} className="mac-window flex-1 flex flex-col min-w-0 md:min-h-0 md:my-2 md:mr-2 md:ml-4 md:overflow-y-auto">
          <header className="glass sticky top-0 z-30 h-14 shrink-0 flex items-center justify-between gap-3 border-b border-slate-200/70 px-4 md:px-8">
            <div className="flex items-center gap-2 min-w-0">
              <button
                className="md:hidden -ml-1 h-10 w-10 inline-flex items-center justify-center rounded-[10px] text-slate-500 hover:bg-slate-100"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation"
              >
                <Menu size={20} />
              </button>
              <button
                className="hidden md:inline-flex -ml-2 h-8 w-8 items-center justify-center rounded-[9px] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                onClick={toggleCollapsed}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                title={`${collapsed ? "Expand" : "Collapse"} sidebar (Ctrl+B)`}
              >
                {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
              </button>
              <span className="hidden md:inline h-4 w-px bg-slate-200 mx-1" />
              <span className="hidden sm:inline text-[13px] text-slate-400 truncate">{inst?.name || "Workspace"}</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="text-[14px] font-semibold text-slate-900 truncate">{current?.name || "Workspace"}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle className="hidden md:inline-flex" />
            {inst?.slug && (
              <a
                href={`/apply/${inst.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/60 px-3 h-8 text-[12px] font-medium text-slate-600 transition-all hover:border-sky-300 hover:text-sky-700 hover:shadow-[0_0_20px_-6px_var(--primary-glow)] shrink-0"
              >
                <ExternalLink size={13} />
                <span className="hidden sm:inline">Student application page</span>
                <span className="sm:hidden">Apply page</span>
              </a>
            )}
            </div>
          </header>

          <main ref={mainRef} key={pathname} className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 animate-page-in origin-top">{children}</main>
        </div>
      </div>
      <WindowPointer panelRef={panelRef} pathname={pathname} collapsed={collapsed} />
      <div id="overlay-root" />
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceProvider>
      <ToastProvider>
        <Shell>{children}</Shell>
      </ToastProvider>
    </WorkspaceProvider>
  );
}
