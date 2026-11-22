"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Award, Building2, ClipboardList, FileSignature, Pause, Play, Plus, RefreshCw, Search, Settings2, Users, X } from "lucide-react";
import { Badge, Button, Card, ConfirmDialog, Input, PageHeader, Segmented, StatCard, TenantLogo, formatDate } from "@/components/ui/kit";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { NewTenantModal, TenantCreatedModal, type CreatedTenant } from "@/components/super-admin/new-tenant-modal";
import { TenantDrawer } from "@/components/super-admin/tenant-drawer";
import { api, plural, type PlatformStats, type TenantRow } from "@/components/super-admin/shared";

type StatusFilter = "all" | "active" | "suspended";

interface OverviewResponse {
  stats: PlatformStats;
  tenants: TenantRow[];
}

const n = (v: number) => v.toLocaleString("en-IN");

export default function SuperAdminPage() {
  const toast = useToast();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedTenant | null>(null);
  const [manageId, setManageId] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<TenantRow | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api<OverviewResponse>("/api/super-admin");
      setData({ stats: res.stats, tenants: res.tenants || [] });
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load institutes");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const tenants = useMemo(() => data?.tenants ?? [], [data]);
  const counts = useMemo(
    () => ({
      all: tenants.length,
      active: tenants.filter((t) => t.status === "active").length,
      suspended: tenants.filter((t) => t.status !== "active").length,
    }),
    [tenants]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tenants.filter((t) => {
      if (filter === "active" && t.status !== "active") return false;
      if (filter === "suspended" && t.status === "active") return false;
      if (!q) return true;
      return [t.name, t.code, t.slug, t.email, t.phone, t.website].some((v) => v?.toLowerCase().includes(q));
    });
  }, [tenants, query, filter]);

  const managed = tenants.find((t) => t._id === manageId) || null;

  const openWorkspace = async (t: TenantRow) => {
    setOpeningId(t._id);
    try {
      const res = await api<{ redirectTo?: string }>("/api/super-admin/act-as", { method: "POST", body: { institutionId: t._id } });
      // full reload so the workspace shell picks up the act-as cookie
      window.location.assign(new URL(res.redirectTo || "/dashboard", window.location.origin).href);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't open that workspace");
      setOpeningId(null);
    }
  };

  const toggleStatus = async () => {
    if (!statusTarget) return;
    const next = statusTarget.status === "active" ? "suspended" : "active";
    setStatusBusy(true);
    try {
      await api(`/api/super-admin/tenants/${statusTarget._id}`, { method: "PATCH", body: { status: next } });
      toast.success(next === "active" ? `${statusTarget.name} is active again` : `${statusTarget.name} is suspended`);
      setStatusTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't change the status");
    } finally {
      setStatusBusy(false);
    }
  };

  const stats = data?.stats;

  return (
    <>
      <PageHeader
        eyebrow="Platform"
        title="Institutes"
        description="Onboard institutes, manage their branding and people, and step into any workspace to help."
        actions={
          <>
            <Button
              variant="secondary"
              className="max-sm:h-11"
              icon={<RefreshCw size={15} className={cn(refreshing && "animate-spin")} />}
              onClick={() => void load()}
              disabled={refreshing}
              aria-label="Refresh"
            >
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button className="max-sm:h-11 max-sm:flex-1" icon={<Plus size={16} />} onClick={() => setCreating(true)}>
              New institute
            </Button>
          </>
        }
      />

      {/* Stats */}
      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {stats ? (
          <>
            <StatCard
              label="Institutes"
              value={
                <span>
                  {n(stats.activeInstitutions)}
                  <span className="text-base font-medium text-slate-400"> / {n(stats.totalInstitutions)}</span>
                </span>
              }
              hint="Active / total"
              icon={<Building2 size={17} />}
              tone="sky"
            />
            <StatCard label="Certificates" value={n(stats.totalCertificates)} icon={<Award size={17} />} tone="indigo" />
            <StatCard label="Offer letters" value={n(stats.totalOfferLetters)} icon={<FileSignature size={17} />} tone="teal" />
            <StatCard label="Applications" value={n(stats.totalApplications)} icon={<ClipboardList size={17} />} tone="amber" />
            <StatCard label="Users" value={n(stats.totalUsers)} icon={<Users size={17} />} tone="violet" />
          </>
        ) : (
          Array.from({ length: 5 }, (_, i) => <Card key={i} className="h-[104px] animate-pulse bg-slate-50" />)
        )}
      </div>

      {/* Tenants */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="relative w-full sm:max-w-xs">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              value={query}
              placeholder="Search name, code, email…"
              aria-label="Search institutes"
              className="pl-9 pr-9 max-sm:h-11"
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <Segmented<StatusFilter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All", count: counts.all },
              { value: "active", label: "Active", count: counts.active },
              { value: "suspended", label: "Suspended", count: counts.suspended },
            ]}
          />
        </div>

        {!data ? (
          error ? (
            <EmptyState
              title="Couldn't load institutes"
              body={error}
              action={
                <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={() => void load()}>
                  Try again
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {Array.from({ length: 4 }, (_, i) => (
                <li key={i} className="flex items-center gap-4 px-5 py-5">
                  <span className="h-11 w-11 animate-pulse rounded-[10px] bg-slate-100" />
                  <span className="flex-1 space-y-2">
                    <span className="block h-3.5 w-48 animate-pulse rounded bg-slate-100" />
                    <span className="block h-3 w-72 max-w-full animate-pulse rounded bg-slate-100" />
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : tenants.length === 0 ? (
          <EmptyState
            title="No institutes yet"
            body="Create the first institute to give them a branded workspace and a public apply page."
            action={
              <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>
                New institute
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title="No matches"
            body="Try a different search or status."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((t) => (
              <TenantItem
                key={t._id}
                tenant={t}
                opening={openingId === t._id}
                onOpen={() => void openWorkspace(t)}
                onManage={() => setManageId(t._id)}
                onToggle={() => setStatusTarget(t)}
              />
            ))}
          </ul>
        )}
      </Card>

      <NewTenantModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(result) => {
          setCreating(false);
          setCreated(result);
          void load();
        }}
      />
      <TenantCreatedModal result={created} onClose={() => setCreated(null)} />

      <TenantDrawer
        tenant={managed}
        onClose={() => setManageId(null)}
        onChanged={() => void load()}
        onOpenWorkspace={(t) => void openWorkspace(t)}
        openingWorkspace={!!managed && openingId === managed._id}
        onToggleStatus={(t) => setStatusTarget(t)}
      />

      <ConfirmDialog
        open={!!statusTarget}
        title={statusTarget?.status === "active" ? `Suspend ${statusTarget?.name}?` : `Activate ${statusTarget?.name}?`}
        message={
          statusTarget?.status === "active" ? (
            <>
              Their team won&apos;t be able to sign in and the public apply page will stop accepting applications. Issued documents
              stay verifiable, and you can activate the institute again at any time.
            </>
          ) : (
            <>Their team can sign in again and the public apply page will reopen.</>
          )
        }
        confirmLabel={statusTarget?.status === "active" ? "Suspend institute" : "Activate institute"}
        tone={statusTarget?.status === "active" ? "danger" : "primary"}
        loading={statusBusy}
        onConfirm={() => void toggleStatus()}
        onClose={() => !statusBusy && setStatusTarget(null)}
      />
    </>
  );
}

function TenantItem({
  tenant: t,
  opening,
  onOpen,
  onManage,
  onToggle,
}: {
  tenant: TenantRow;
  opening: boolean;
  onOpen: () => void;
  onManage: () => void;
  onToggle: () => void;
}) {
  const active = t.status === "active";
  const counts = [
    plural(t.counts.certificates, "certificate"),
    plural(t.counts.offerLetters, "offer letter"),
    plural(t.counts.applications, "application"),
    plural(t.counts.users, "user"),
  ];
  return (
    <li className="flex flex-col gap-4 px-4 py-4 transition-colors hover:bg-slate-50/60 sm:px-5 lg:flex-row lg:items-center">
      <button type="button" onClick={onManage} className="flex min-w-0 flex-1 items-start gap-3.5 text-left">
        <TenantLogo
          name={t.name}
          logoUrl={t.branding?.logoUrl}
          color={t.branding?.primaryColor}
          size={44}
          className={cn(!active && "opacity-60 grayscale")}
        />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("truncate text-[15px] font-semibold tracking-tight", active ? "text-slate-900" : "text-slate-500")}>{t.name}</span>
            <Badge tone={active ? "emerald" : "rose"} dot>
              {active ? "Active" : "Suspended"}
            </Badge>
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-slate-500">
            <span className="font-mono text-slate-600">{t.code}</span>
            {t.slug && (
              <>
                <span className="text-slate-300">·</span>
                <span>/apply/{t.slug}</span>
              </>
            )}
            <span className="text-slate-300">·</span>
            <span className="truncate">{t.email}</span>
          </span>
          <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-slate-400">
            {counts.map((c) => (
              <span key={c} className="tabular-nums">
                {c}
              </span>
            ))}
            <span>Created {formatDate(t.createdAt)}</span>
          </span>
        </span>
      </button>

      <div className="flex shrink-0 flex-wrap items-center gap-2 pl-[58px] lg:pl-0">
        <Button size="sm" className="max-sm:h-11 max-sm:flex-1" icon={<ArrowUpRight size={14} />} loading={opening} onClick={onOpen}>
          Open workspace
        </Button>
        <Button size="sm" variant="secondary" className="max-sm:h-11 max-sm:flex-1" icon={<Settings2 size={14} />} onClick={onManage}>
          Manage
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className={cn("max-sm:h-11", active && "text-slate-500 hover:bg-rose-50 hover:text-rose-600")}
          icon={active ? <Pause size={14} /> : <Play size={14} />}
          onClick={onToggle}
        >
          {active ? "Suspend" : "Activate"}
        </Button>
      </div>
    </li>
  );
}

function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-[14px] bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-200/70">
        <Building2 size={22} />
      </span>
      <h3 className="text-[15px] font-semibold tracking-tight text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
