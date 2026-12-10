"use client";

import { AlertCircle, Award, CheckCircle2, FileText, PlayCircle, X, XCircle } from "lucide-react";
import { Button, Modal } from "@/components/ui/kit";
import type { DocSummary } from "./shared";

export type BulkAction = "issue_offer" | "start" | "complete" | "issue_certificate" | "reject";

export const BULK_LABEL: Record<BulkAction, string> = {
  issue_offer: "Issue offer letters",
  start: "Mark in progress",
  complete: "Mark completed",
  issue_certificate: "Issue certificates",
  reject: "Reject",
};

export interface BulkResult {
  action: BulkAction;
  succeeded: number;
  failed: number;
  results: { id: string; ok: boolean; error?: string; status?: string; reused?: boolean; document?: DocSummary }[];
  names: Record<string, string>;
}

/** Floating action bar shown while rows are selected. */
export function BulkBar({
  count,
  busy,
  onAction,
  onClear,
}: {
  count: number;
  busy: BulkAction | null;
  onAction: (a: BulkAction) => void;
  onClear: () => void;
}) {
  if (!count) return null;
  const btn = "h-11 sm:h-9 shrink-0";
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-6 sm:px-6 pointer-events-none">
      <div
        role="toolbar"
        aria-label="Bulk actions"
        className="pointer-events-auto mx-auto flex max-w-4xl items-center gap-2 rounded-[16px] bg-white/95 p-2 shadow-2xl shadow-slate-900/15 ring-1 ring-slate-200 backdrop-blur-xl animate-fade-up"
      >
        <div className="flex shrink-0 items-center gap-1 pl-1">
          <button
            onClick={onClear}
            aria-label="Clear selection"
            className="h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={16} />
          </button>
          <span className="text-[13px] font-semibold text-slate-900 tabular-nums whitespace-nowrap pr-1">{count} selected</span>
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar sm:justify-end">
          <Button
            variant="ghost"
            size="sm"
            className={`${btn} text-rose-600 hover:bg-rose-50 hover:text-rose-700`}
            icon={<XCircle size={15} />}
            loading={busy === "reject"}
            disabled={Boolean(busy)}
            onClick={() => onAction("reject")}
          >
            Reject
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={btn}
            icon={<FileText size={15} />}
            loading={busy === "issue_offer"}
            disabled={Boolean(busy)}
            onClick={() => onAction("issue_offer")}
          >
            {BULK_LABEL.issue_offer}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={btn}
            icon={<PlayCircle size={15} />}
            loading={busy === "start"}
            disabled={Boolean(busy)}
            onClick={() => onAction("start")}
          >
            {BULK_LABEL.start}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={btn}
            icon={<CheckCircle2 size={15} />}
            loading={busy === "complete"}
            disabled={Boolean(busy)}
            onClick={() => onAction("complete")}
          >
            {BULK_LABEL.complete}
          </Button>
          <Button
            size="sm"
            className={btn}
            icon={<Award size={15} />}
            loading={busy === "issue_certificate"}
            disabled={Boolean(busy)}
            onClick={() => onAction("issue_certificate")}
          >
            {BULK_LABEL.issue_certificate}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function BulkResultModal({ result, onClose }: { result: BulkResult | null; onClose: () => void }) {
  const failures = result?.results.filter((r) => !r.ok) || [];
  return (
    <Modal
      open={Boolean(result)}
      onClose={onClose}
      title={result ? BULK_LABEL[result.action] : ""}
      description={
        result ? `${result.succeeded} succeeded${result.failed ? `, ${result.failed} need attention` : ""}.` : undefined
      }
      footer={
        <Button onClick={onClose} className="h-11 sm:h-10">
          Done
        </Button>
      }
    >
      {result && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[12px] bg-emerald-50 p-3">
              <div className="text-[12px] font-medium text-emerald-700">Succeeded</div>
              <div className="mt-0.5 text-2xl font-semibold tabular-nums text-emerald-800">{result.succeeded}</div>
            </div>
            <div className={result.failed ? "rounded-[12px] bg-rose-50 p-3" : "rounded-[12px] bg-slate-50 p-3"}>
              <div className={result.failed ? "text-[12px] font-medium text-rose-700" : "text-[12px] font-medium text-slate-500"}>Failed</div>
              <div className={result.failed ? "mt-0.5 text-2xl font-semibold tabular-nums text-rose-800" : "mt-0.5 text-2xl font-semibold tabular-nums text-slate-700"}>
                {result.failed}
              </div>
            </div>
          </div>
          {failures.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-[12px] border border-slate-200/80">
              {failures.map((f) => (
                <li key={f.id} className="flex items-start gap-3 p-3">
                  <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-500" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900">{result.names[f.id] || "Application"}</div>
                    <div className="text-[13px] text-slate-600 leading-relaxed">{f.error || "Failed"}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
