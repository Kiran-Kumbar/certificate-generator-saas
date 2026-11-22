"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type Role = "super_admin" | "admin" | "staff";

export interface WorkspaceInstitution {
  _id: string;
  name: string;
  code: string;
  slug: string;
  status: string;
  certificatePrefix: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  tagline: string;
  website: string;
  email: string;
  phone: string;
  address: string;
}

export interface Workspace {
  user: { id: string; name: string; email: string; role: Role };
  isSuperAdmin: boolean;
  actingAs: boolean;
  institution: WorkspaceInstitution | null;
}

interface WorkspaceContextValue {
  workspace: Workspace | null;
  loading: boolean;
  refresh: () => Promise<void>;
  /** admin or super admin: can change settings, programs, team */
  canManage: boolean;
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
  workspace: null,
  loading: true,
  refresh: async () => undefined,
  canManage: false,
});

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.status === 401) {
        // Cookie still looks valid to the proxy (signed JWT) but the session is dead
        // (user removed/deactivated). Clear it first, or /login bounces straight back
        // here and the page reloads forever.
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
        window.location.href = `/login?from=${encodeURIComponent(window.location.pathname)}`;
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setWorkspace({
          user: data.user,
          isSuperAdmin: Boolean(data.isSuperAdmin),
          actingAs: Boolean(data.actingAs),
          institution: data.institution,
        });
      }
    } catch {
      /* offline: keep last known workspace */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      workspace,
      loading,
      refresh,
      canManage: workspace?.user.role === "admin" || workspace?.user.role === "super_admin",
    }),
    [workspace, loading, refresh]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}

export { brandStyle, initialsOf } from "@/lib/brand";
