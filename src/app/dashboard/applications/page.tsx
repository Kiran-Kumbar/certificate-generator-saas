"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { invalidateCache, peekJSON } from "@/lib/client-cache";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, ClipboardList, Download, Plus, Search, SearchX, X } from "lucide-react";
import { Button, Card, ConfirmDialog, PageHeader, Segmented, Select, Spinner, formatDate } from "@/components/ui/kit";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { APPLICATION_STATUSES } from "@/lib/program-form";
import { cn } from "@/lib/utils";
import { AddStudentModal } from "@/components/applications/add-student-modal";
import { ApplicationDrawer } from "@/components/applications/application-drawer";
import { BULK_LABEL, BulkBar, BulkResultModal, type BulkAction, type BulkResult } from "@/components/applications/bulk-actions";
import { CertificateDataModal } from "@/components/applications/certificate-data-modal";
import { IssueRunModal, type IssueItem, type IssueRun } from "@/components/applications/issue-run-modal";
import {
  DocChip,
  StatusBadge,
  errorMessage,
  humanizeKey,
  requestJson,
  type ApplicationRow,
  type ProgramSummary,
} from "@/components/applications/shared";

const PAGE_SIZE = 25;
const STATUS_VALUES = new Set<string>(APPLICATION_STATUSES.map((s) => s.value));

interface ListResponse {
  total: number;
  page: number;
  limit: number;
  statusCounts: Record<string, number>;
  programs: ProgramSummary[];
  applications: ApplicationRow[];
}

export default function ApplicationsPage() {
  return (
    <Suspense fallback={<ListSkeleton withHeader />}>
      <ApplicationsView />
    </Suspense>
  );
}

function ApplicationsView() {
  const router = useRouter();
  const toast = useToast();
  const searchParams = useSearchParams();

  const [programId, setProgramId] = useState(() => searchParams.get("program") || "");
  const [status, setStatus] = useState(() => {
    const s = searchParams.get("status") || "";
    return STATUS_VALUES.has(s) ? s : "all";
  });
  const [search, setSearch] = useState(() => searchParams.get("q") || "");
  const [q, setQ] = useState(() => (searchParams.get("q") || "").trim());
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: ListResponse; error?: string } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  // ?id=<applicationId> opens that application's drawer straight away (Overview / Programs link here)
  const [openId, setOpenId] = useState<string | null>(() => {
    const id = searchParams.get("id") || "";
    return /^[a-f0-9]{24}$/i.test(id) ? id : null;
  });
  const [addOpen, setAddOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState<BulkAction | null>(null);
  const [bulkCertOpen, setBulkCertOpen] = useState(false);
  const [bulkRejectOpen, setBulkRejectOpen] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkResult | null>(null);
  const [issueRun, setIssueRun] = useState<IssueRun | null>(null);
  const stopIssue = useRef(false);

  const queryKey = JSON.stringify([programId, status, q, page, reloadKey]);
  const listUrl = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (programId) params.set("programId", programId);
    if (status !== "all") params.set("status", status);
    if (q) params.set("q", q);
    return `/api/applications?${params}`;
  }, [programId, status, q, page]);
  // Last response for this exact view (from an earlier visit): show it while refreshing.
  const cached = peekJSON<ListResponse>(listUrl);
  const data = result?.key === queryKey ? result.data : (cached ?? result?.data);
  const loading = result?.key !== queryKey && !cached;
  const rows = useMemo(() => data?.applications ?? [], [data]);
  const programs = useMemo(() => data?.programs ?? [], [data]);
  const programById = useMemo(() => new Map(programs.map((p) => [String(p._id), p])), [programs]);

  /* --------------------------- Data loading --------------------------- */
  useEffect(() => {
    let cancelled = false;
    requestJson<ListResponse>(listUrl)
      .then((d) => {
        if (!cancelled) setResult({ key: queryKey, data: d });
      })
      .catch((e) => {
        if (!cancelled) setResult((prev) => ({ key: queryKey, data: prev?.data, error: errorMessage(e, "Could not load applications") }));
      });
    return () => {
      cancelled = true;
    };
  }, [queryKey, listUrl]);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => {
      const v = search.trim();
      if (v === q) return;
      setQ(v);
      setPage(1);
      setSelected(new Set());
    }, 300);
    return () => clearTimeout(t);
  }, [search, q]);

  // Keep filters in the URL so the view can be shared or reloaded
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (programId) params.set("program", programId);
    else params.delete("program");
    if (status !== "all") params.set("status", status);
    else params.delete("status");
    if (q) params.set("q", q);
    else params.delete("q");
    // The open drawer is part of the URL too, so a reload or shared link reopens it
    if (openId) params.set("id", openId);
    else params.delete("id");
    const s = params.toString();
    const next = s ? `${window.location.pathname}?${s}` : window.location.pathname;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", next);
  }, [programId, status, q, openId]);

  const reload = () => setReloadKey((k) => k + 1);

  const changeProgram = (v: string) => {
    setProgramId(v);
    setPage(1);
    setSelected(new Set());
  };
  const changeStatus = (v: string) => {
    setStatus(v);
    setPage(1);
    setSelected(new Set());
  };
  const changePage = (p: number) => {
    setPage(p);
    setSelected(new Set());
  };
  const clearFilters = () => {
    setProgramId("");
    setStatus("all");
    setSearch("");
    setQ("");
    setPage(1);
    setSelected(new Set());
  };

  /* ----------------------------- Selection ---------------------------- */
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r._id));
  const someSelected = rows.some((r) => selected.has(r._id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r._id)));
  const toggleOne = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  /* ------------------------------- Bulk ------------------------------- */
  /** Issue documents one student at a time, showing each one in the panel as soon as it's ready. */
  const runIssue = async (action: "issue_offer" | "issue_certificate", certificateData?: Record<string, string>) => {
    const byId = new Map(rows.map((r) => [r._id, r]));
    const ids = [...selected].filter((id) => byId.has(id));
    if (!ids.length) return;
    const patch = (id: string, change: Partial<IssueItem>) =>
      setIssueRun((run) => run && { ...run, items: run.items.map((i) => (i.id === id ? { ...i, ...change } : i)) });

    stopIssue.current = false;
    setBulkCertOpen(false);
    setSelected(new Set());
    setBulkBusy(action);
    setIssueRun({
      action,
      running: true,
      items: ids.map((id) => ({ id, name: byId.get(id)?.studentName || "Student", email: byId.get(id)?.email, state: "queued" })),
    });

    for (const id of ids) {
      if (stopIssue.current) break;
      patch(id, { state: "working" });
      try {
        const res = await requestJson<{ results: BulkResult["results"] }>("/api/applications/bulk", {
          method: "POST",
          body: { ids: [id], action, ...(certificateData ? { certificateData } : {}) },
        });
        const r = res.results[0];
        if (r?.ok && r.document) patch(id, { state: "done", document: r.document, reused: r.reused });
        else patch(id, { state: "failed", error: r?.error || "Not found" });
      } catch (e) {
        patch(id, { state: "failed", error: errorMessage(e, "Failed") });
      }
    }

    setIssueRun((run) => run && { ...run, running: false, stopped: stopIssue.current });
    setBulkBusy(null);
    invalidateCache("/api/certificates");
    reload();
  };

  const runBulk = async (action: BulkAction, certificateData?: Record<string, string>) => {
    if (action === "issue_offer" || action === "issue_certificate") return runIssue(action, certificateData);
    const ids = [...selected];
    if (!ids.length) return;
    const names = Object.fromEntries(rows.map((r) => [r._id, r.studentName]));
    setBulkBusy(action);
    try {
      const res = await requestJson<{ succeeded: number; failed: number; results: BulkResult["results"] }>(
        "/api/applications/bulk",
        { method: "POST", body: { ids, action, ...(certificateData ? { certificateData } : {}) } }
      );
      setBulkCertOpen(false);
      setBulkRejectOpen(false);
      setSelected(new Set());
      if (res.failed > 0) {
        setBulkResult({ action, succeeded: res.succeeded, failed: res.failed, results: res.results, names });
      } else {
        toast.success(`${BULK_LABEL[action]}: ${res.succeeded} done`);
      }
      reload();
    } catch (e) {
      toast.error(errorMessage(e, "Bulk action failed"));
    } finally {
      setBulkBusy(null);
    }
  };

  const onBulkAction = (a: BulkAction) => {
    if (a === "issue_certificate") setBulkCertOpen(true);
    else if (a === "reject") setBulkRejectOpen(true);
    else void runBulk(a);
  };

  /* -------------------------------- CSV ------------------------------- */
  const exportCsv = () => {
    if (!rows.length) return;
    const labels = new Map<string, string>();
    for (const p of programs) for (const f of p.formFields || []) if (!labels.has(f.key)) labels.set(f.key, f.label);
    const skip = new Set(["student_name", "email", "phone"]);
    const extraKeys: string[] = [];
    for (const r of rows) for (const k of Object.keys(r.data || {})) if (!skip.has(k) && !extraKeys.includes(k)) extraKeys.push(k);

    const header = [
      "Reference no",
      "Student name",
      "Email",
      "Phone",
      "Program",
      "Status",
      "Submitted",
      "Offer letter no",
      "Offer letter status",
      "Certificate no",
      "Certificate status",
      ...extraKeys.map((k) => labels.get(k) || humanizeKey(k)),
    ];
    const lines = rows.map((r) => [
      r.referenceNo,
      r.studentName,
      r.email || "",
      r.phone || "",
      programById.get(String(r.programId))?.name || "",
      APPLICATION_STATUSES.find((s) => s.value === r.status)?.label || r.status,
      r.submittedAt || r.createdAt ? new Date(r.submittedAt || r.createdAt).toISOString().slice(0, 10) : "",
      r.offerLetter?.certificateNumber || "",
      r.offerLetter?.status || "",
      r.certificate?.certificateNumber || "",
      r.certificate?.status || "",
      ...extraKeys.map((k) => {
        const v = r.data?.[k];
        return typeof v === "string" || typeof v === "number" ? String(v) : "";
      }),
    ]);
    const cell = (v: string) => {
      // Neutralise spreadsheet formulas, then quote when needed
      const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
      return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const csv = [header, ...lines].map((l) => l.map(cell).join(",")).join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `applications-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  /* ------------------------------- Render ------------------------------ */
  const counts = data?.statusCounts || {};
  const total = data?.total ?? 0;
  const filtered = Boolean(programId || status !== "all" || q);
  const firstLoad = !data && !result?.error;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(total, page * PAGE_SIZE);

  const statusOptions = [
    { value: "all", label: "All", count: counts.all ?? 0 },
    ...APPLICATION_STATUSES.map((s) => ({ value: s.value as string, label: s.label, count: counts[s.value] ?? 0 })),
  ];

  return (
    <div className={cn("mx-auto max-w-7xl", selected.size > 0 && "pb-24")}>
      <PageHeader
        eyebrow="Students"
        title="Applications"
        description="Every student who applied, from offer letter to certificate."
        actions={
          <>
            <Button variant="secondary" className="h-11 sm:h-10" icon={<Download size={16} />} onClick={exportCsv} disabled={!rows.length}>
              Export CSV
            </Button>
            <Button className="h-11 sm:h-10" icon={<Plus size={16} />} onClick={() => setAddOpen(true)} disabled={firstLoad}>
              Add student
            </Button>
          </>
        }
      />

      {/* Filters */}
      <div className="mb-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone, reference or college"
              aria-label="Search applications"
              className="h-11 sm:h-10 w-full rounded-[10px] border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 shadow-xs focus:border-sky-500 focus:outline-none focus:ring-4 focus:ring-sky-500/12 [&::-webkit-search-cancel-button]:hidden"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={15} />
              </button>
            )}
          </div>
          <Select
            aria-label="Filter by program"
            value={programId}
            onChange={(e) => changeProgram(e.target.value)}
            className="h-11 sm:h-10 sm:w-64"
          >
            <option value="">All programs</option>
            {programs.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>
        <Segmented value={status} onChange={changeStatus} options={statusOptions} />
      </div>

      {/* Content */}
      {firstLoad ? (
        <ListSkeleton />
      ) : !data ? (
        <Card className="p-6 text-center">
          <p className="text-sm text-rose-700">{result?.error}</p>
          <Button variant="secondary" className="mt-4 h-11 sm:h-10" onClick={reload}>
            Try again
          </Button>
        </Card>
      ) : rows.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={SearchX}
            title="No matching applications"
            description="Try a different search, status or program."
            action={{ label: "Clear filters", onClick: clearFilters }}
          />
        ) : (
          <EmptyState
            icon={ClipboardList}
            title="No applications yet"
            description="Share your program's public application link from Programs & Forms. Every submission shows up here, ready for an offer letter. You can also add a student yourself."
            action={{ label: "Open Programs & Forms", onClick: () => router.push("/dashboard/programs") }}
          />
        )
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden md:block overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60 text-[12px] font-medium text-slate-500">
                <tr>
                  <th className="w-12 py-3 pl-5 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Select all on this page"
                      checked={allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = someSelected && !allSelected;
                      }}
                      onChange={toggleAll}
                      className="h-4 w-4 cursor-pointer rounded accent-sky-600"
                    />
                  </th>
                  <th className="py-3 pr-4 font-medium">Student</th>
                  <th className="py-3 pr-4 font-medium">Program</th>
                  <th className="hidden lg:table-cell py-3 pr-4 font-medium">Reference</th>
                  <th className="py-3 pr-4 font-medium">Submitted</th>
                  <th className="py-3 pr-4 font-medium">Status</th>
                  <th className="py-3 pr-5 font-medium">Documents</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const isSelected = selected.has(r._id);
                  return (
                    <tr
                      key={r._id}
                      tabIndex={0}
                      onClick={() => setOpenId(r._id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setOpenId(r._id);
                        }
                      }}
                      className={cn(
                        "cursor-pointer transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-sky-50/60",
                        isSelected && "bg-sky-50/50 hover:bg-sky-50"
                      )}
                    >
                      <td className="py-3 pl-5 pr-2" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${r.studentName}`}
                          checked={isSelected}
                          onChange={() => toggleOne(r._id)}
                          className="h-4 w-4 cursor-pointer rounded accent-sky-600"
                        />
                      </td>
                      <td className="py-3 pr-4">
                        <div className="max-w-[240px]">
                          <div className="truncate font-medium text-slate-900">{r.studentName}</div>
                          <div className="truncate text-[12px] text-slate-500">{r.email || r.phone || "—"}</div>
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="max-w-[200px] truncate text-slate-700">{programById.get(String(r.programId))?.name || "—"}</div>
                      </td>
                      <td className="hidden lg:table-cell py-3 pr-4 font-mono text-[12px] text-slate-500 whitespace-nowrap">{r.referenceNo}</td>
                      <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">{formatDate(r.submittedAt || r.createdAt)}</td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="py-3 pr-5">
                        <div className="flex flex-wrap gap-1">
                          <DocChip kind="offer" doc={r.offerLetter} />
                          <DocChip kind="certificate" doc={r.certificate} />
                          {!r.offerLetter && !r.certificate && <span className="text-slate-300">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          {/* Mobile cards */}
          <div className="md:hidden space-y-2">
            <label className="flex h-11 items-center gap-3 px-1 text-[13px] text-slate-600">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="h-5 w-5 rounded accent-sky-600"
              />
              Select all on this page
            </label>
            {rows.map((r) => {
              const isSelected = selected.has(r._id);
              return (
                <Card key={r._id} className={cn("flex items-stretch overflow-hidden", isSelected && "ring-2 ring-sky-500/40")}>
                  <label className="flex w-12 shrink-0 cursor-pointer items-start justify-center pt-4">
                    <input
                      type="checkbox"
                      aria-label={`Select ${r.studentName}`}
                      checked={isSelected}
                      onChange={() => toggleOne(r._id)}
                      className="h-5 w-5 rounded accent-sky-600"
                    />
                  </label>
                  <button onClick={() => setOpenId(r._id)} className="min-w-0 flex-1 py-3.5 pr-4 text-left active:bg-slate-50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-[15px] font-medium text-slate-900">{r.studentName}</div>
                        <div className="truncate text-[13px] text-slate-500">{r.email || r.phone || "—"}</div>
                      </div>
                      <StatusBadge status={r.status} className="shrink-0" />
                    </div>
                    <div className="mt-2 truncate text-[13px] text-slate-600">
                      {programById.get(String(r.programId))?.name || "—"}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-slate-400">
                      <span className="font-mono">{r.referenceNo}</span>
                      <span>·</span>
                      <span>{formatDate(r.submittedAt || r.createdAt)}</span>
                      <DocChip kind="offer" doc={r.offerLetter} />
                      <DocChip kind="certificate" doc={r.certificate} />
                    </div>
                  </button>
                </Card>
              );
            })}
          </div>

          {/* Footer / pagination */}
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[13px] text-slate-500 tabular-nums">
              {from}–{to} of {total}
              {loading && <Spinner size={14} />}
              {result?.error && <span className="text-rose-600">· {result.error}</span>}
            </div>
            {pageCount > 1 && (
              <div className="flex items-center gap-1">
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-11 w-11 sm:h-9 sm:w-9 px-0"
                  aria-label="Previous page"
                  disabled={page <= 1}
                  onClick={() => changePage(page - 1)}
                >
                  <ChevronLeft size={16} />
                </Button>
                <span className="px-2 text-[13px] text-slate-600 tabular-nums">
                  {page} / {pageCount}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-11 w-11 sm:h-9 sm:w-9 px-0"
                  aria-label="Next page"
                  disabled={page >= pageCount}
                  onClick={() => changePage(page + 1)}
                >
                  <ChevronRight size={16} />
                </Button>
              </div>
            )}
          </div>
        </>
      )}

      <BulkBar count={selected.size} busy={bulkBusy} onAction={onBulkAction} onClear={() => setSelected(new Set())} />

      <CertificateDataModal
        open={bulkCertOpen}
        count={selected.size}
        busy={bulkBusy === "issue_certificate"}
        onClose={() => setBulkCertOpen(false)}
        onSubmit={(certificateData) => runBulk("issue_certificate", certificateData)}
      />
      <ConfirmDialog
        open={bulkRejectOpen}
        title={`Reject ${selected.size} application${selected.size === 1 ? "" : "s"}?`}
        message="They'll be marked as rejected. Documents already issued stay valid. You can re-open each one later."
        confirmLabel="Reject"
        tone="danger"
        loading={bulkBusy === "reject"}
        onConfirm={() => runBulk("reject")}
        onClose={() => setBulkRejectOpen(false)}
      />
      <BulkResultModal result={bulkResult} onClose={() => setBulkResult(null)} />
      <IssueRunModal
        run={issueRun}
        onStop={() => {
          stopIssue.current = true;
          setIssueRun((run) => run && { ...run, stopped: true });
        }}
        onClose={() => setIssueRun(null)}
        onEmailed={(id) => {
          setIssueRun((run) => run && { ...run, items: run.items.map((i) => (i.id === id ? { ...i, emailed: true } : i)) });
          reload();
        }}
      />

      <AddStudentModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        programs={programs}
        defaultProgramId={programId}
        onAdded={(id) => {
          setAddOpen(false);
          reload();
          setOpenId(id);
        }}
      />

      <ApplicationDrawer
        applicationId={openId}
        onClose={() => setOpenId(null)}
        onChanged={reload}
        onDeleted={() => {
          setOpenId(null);
          setSelected((s) => {
            const n = new Set(s);
            if (openId) n.delete(openId);
            return n;
          });
          reload();
        }}
      />
    </div>
  );
}

function ListSkeleton({ withHeader }: { withHeader?: boolean }) {
  return (
    <div className={cn(withHeader && "mx-auto max-w-7xl")} aria-busy="true" aria-label="Loading applications">
      {withHeader && (
        <div className="mb-6 space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
      )}
      <Card className="divide-y divide-slate-100 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-5 py-4">
            <Skeleton className="h-4 w-4 rounded" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-56 max-w-full" />
            </div>
            <Skeleton className="hidden sm:block h-4 w-28" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        ))}
      </Card>
    </div>
  );
}
