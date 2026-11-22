"use client";

import { DatePicker } from "@/components/ui/date-picker";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Field, Input, Modal } from "@/components/ui/kit";
import { fieldKeyFromLabel } from "@/lib/program-form";

type ExtraRow = { id: number; label: string; value: string };

/**
 * Collects the completion details printed on a certificate: end date, grade and any other
 * key/values. Keys become template placeholders (e.g. "Project title" → project_title).
 */
export function CertificateDataModal({
  open,
  onClose,
  onSubmit,
  busy,
  count = 1,
  initialEndDate = "",
  initialGrade = "",
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (certificateData: Record<string, string>) => void;
  busy?: boolean;
  /** number of students the certificate(s) will be issued for */
  count?: number;
  initialEndDate?: string;
  initialGrade?: string;
}) {
  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={count > 1 ? `Issue ${count} certificates` : "Issue certificate"}
      description="These details are added to the certificate and saved on the application."
    >
      {/* Remount the form on every open so it starts clean */}
      {open && (
        <CertificateDataForm
          busy={busy}
          count={count}
          onClose={onClose}
          onSubmit={onSubmit}
          initialEndDate={initialEndDate}
          initialGrade={initialGrade}
        />
      )}
    </Modal>
  );
}

function CertificateDataForm({
  busy,
  count,
  onClose,
  onSubmit,
  initialEndDate,
  initialGrade,
}: {
  busy?: boolean;
  count: number;
  onClose: () => void;
  onSubmit: (certificateData: Record<string, string>) => void;
  initialEndDate: string;
  initialGrade: string;
}) {
  const [endDate, setEndDate] = useState(initialEndDate);
  const [grade, setGrade] = useState(initialGrade);
  const [rows, setRows] = useState<ExtraRow[]>([]);
  const [nextId, setNextId] = useState(1);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Record<string, string> = {};
    if (endDate) data.end_date = endDate;
    if (grade.trim()) data.grade = grade.trim();
    for (const r of rows) {
      const key = fieldKeyFromLabel(r.label);
      if (key && r.value.trim()) data[key] = r.value.trim();
    }
    onSubmit(data);
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="End date" htmlFor="cert-end-date" hint="Leave empty to keep the date on file, or use today.">
          <DatePicker id="cert-end-date" value={endDate} onChange={setEndDate} placeholder="Use date on file" />
        </Field>
        <Field label="Grade" htmlFor="cert-grade" hint="Optional, e.g. A+ or Distinction.">
          <Input id="cert-grade" value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="Optional" />
        </Field>
      </div>

      <div>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[13px] font-medium text-slate-700">Other details</div>
            <p className="text-xs text-slate-500">Anything else your certificate design prints, like a project title.</p>
          </div>
        </div>
        {rows.length > 0 && (
          <div className="mt-3 space-y-2">
            {rows.map((r) => {
              const key = fieldKeyFromLabel(r.label);
              return (
                <div key={r.id} className="flex items-start gap-2">
                  <div className="grid flex-1 gap-2 sm:grid-cols-2">
                    <div>
                      <Input
                        aria-label="Detail name"
                        placeholder="Name, e.g. Project title"
                        value={r.label}
                        onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, label: e.target.value } : x)))}
                      />
                      {key && <div className="mt-1 font-mono text-[11px] text-slate-400">{`{${key}}`}</div>}
                    </div>
                    <Input
                      aria-label="Detail value"
                      placeholder="Value"
                      value={r.value}
                      onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, value: e.target.value } : x)))}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label="Remove detail"
                    onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
                    className="h-11 w-11 sm:h-10 sm:w-10 shrink-0 inline-flex items-center justify-center rounded-[10px] text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 -ml-2 h-10 sm:h-8"
          icon={<Plus size={14} />}
          onClick={() => {
            setRows((rs) => [...rs, { id: nextId, label: "", value: "" }]);
            setNextId((n) => n + 1);
          }}
        >
          Add detail
        </Button>
      </div>

      {count > 1 && (
        <p className="rounded-[10px] bg-slate-50 px-3 py-2.5 text-xs text-slate-600 leading-relaxed">
          The same details are used for all {count} students. Students who already have a certificate keep it.
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={busy} className="h-11 sm:h-10">
          Cancel
        </Button>
        <Button type="submit" loading={busy} className="h-11 sm:h-10">
          {count > 1 ? `Issue ${count} certificates` : "Issue certificate"}
        </Button>
      </div>
    </form>
  );
}
