"use client";

import { useCallback, useEffect, useState } from "react";
import { invalidateCache } from "@/lib/client-cache";
import {
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Mail,
  Pencil,
  Phone,
  PlayCircle,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  UserX,
  XCircle,
} from "lucide-react";
import { Badge, Button, ConfirmDialog, Drawer, Spinner, Textarea, buttonClass, formatDate } from "@/components/ui/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useWorkspace } from "@/components/workspace";
import { cn } from "@/lib/utils";
import { CertificateDataModal } from "./certificate-data-modal";
import {
  FormFieldInput,
  RequestError,
  StatusBadge,
  displayValue,
  docStatusLabel,
  docStatusTone,
  errorMessage,
  humanizeKey,
  requestJson,
  stringValues,
  type ApplicationAction,
  type ApplicationDetail,
  type DocSummary,
} from "./shared";

const noop = () => undefined;

const ACTION_DONE: Record<ApplicationAction, string> = {
  issue_offer: "Offer letter issued",
  issue_certificate: "Certificate issued",
  start: "Marked as in progress",
  complete: "Marked as completed",
  reject: "Application rejected",
  withdraw: "Marked as withdrawn",
  reopen: "Application re-opened",
};

const ACTIVE = new Set(["submitted", "offer_issued", "in_progress", "completed"]);

function nextStep(status: string): { action: ApplicationAction; label: string; icon: React.ReactNode } | null {
  switch (status) {
    case "submitted":
      return { action: "issue_offer", label: "Issue offer letter", icon: <FileText size={16} /> };
    case "offer_issued":
      return { action: "start", label: "Mark in progress", icon: <PlayCircle size={16} /> };
    case "in_progress":
      return { action: "complete", label: "Mark completed", icon: <CheckCircle2 size={16} /> };
    case "completed":
      return { action: "issue_certificate", label: "Issue certificate", icon: <Award size={16} /> };
    case "rejected":
    case "withdrawn":
      return { action: "reopen", label: "Re-open application", icon: <RotateCcw size={16} /> };
    default:
      return null;
  }
}

export function ApplicationDrawer({
  applicationId,
  onClose,
  onChanged,
  onDeleted,
}: {
  applicationId: string | null;
  onClose: () => void;
  /** called after anything that changes the application, so the list can refresh */
  onChanged: () => void;
  onDeleted: () => void;
}) {
  if (!applicationId) return null;
  return <DrawerBody key={applicationId} id={applicationId} onClose={onClose} onChanged={onChanged} onDeleted={onDeleted} />;
}

type Confirm = "reject" | "withdraw" | "delete" | null;

function DrawerBody({
  id,
  onClose,
  onChanged,
  onDeleted,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const toast = useToast();
  const { canManage } = useWorkspace();
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [certOpen, setCertOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [emailing, setEmailing] = useState<string | null>(null);
  // The document that was just issued here, so it can be shown front and centre.
  const [fresh, setFresh] = useState<string | null>(null);

  const load = useCallback(
    () =>
      requestJson<ApplicationDetail>(`/api/applications/${id}`).then((d) => {
        setDetail(d);
        return d;
      }),
    [id]
  );

  useEffect(() => {
    let cancelled = false;
    load()
      .then((d) => {
        if (!cancelled) setNotes(d.application.notes || "");
      })
      .catch((e) => {
        if (!cancelled) setLoadError(errorMessage(e, "Could not load this application"));
      });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const app = detail?.application;
  const program = detail?.program;
  const overlayOpen = Boolean(confirm) || certOpen;

  const runAction = async (action: ApplicationAction, certificateData?: Record<string, string>) => {
    setBusy(action);
    try {
      const d = await requestJson<ApplicationDetail>(`/api/applications/${id}`, {
        method: "PATCH",
        body: { action, ...(certificateData ? { certificateData } : {}) },
      });
      setDetail(d);
      toast.success(ACTION_DONE[action]);
      const issued = action === "issue_offer" ? d.offerLetter : action === "issue_certificate" ? d.certificate : null;
      if (issued) {
        setFresh(issued._id);
        invalidateCache("/api/certificates");
      }
      setConfirm(null);
      setCertOpen(false);
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e, "That didn't work"));
    } finally {
      setBusy(null);
    }
  };

  const startEdit = () => {
    if (!app) return;
    setEditValues(stringValues(app.data));
    setEditErrors({});
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!program) return;
    setBusy("update");
    setEditErrors({});
    try {
      const data: Record<string, string> = {};
      for (const f of program.formFields) data[f.key] = (editValues[f.key] || "").trim();
      const d = await requestJson<ApplicationDetail>(`/api/applications/${id}`, {
        method: "PATCH",
        body: { action: "update", data, notes },
      });
      setDetail(d);
      setNotes(d.application.notes || "");
      setEditing(false);
      toast.success("Details saved");
      onChanged();
    } catch (e) {
      if (e instanceof RequestError && e.fieldErrors) setEditErrors(e.fieldErrors);
      toast.error(errorMessage(e, "Could not save"));
    } finally {
      setBusy(null);
    }
  };

  const saveNotes = async () => {
    setBusy("notes");
    try {
      const d = await requestJson<ApplicationDetail>(`/api/applications/${id}`, {
        method: "PATCH",
        body: { action: "update", notes },
      });
      setDetail(d);
      setNotes(d.application.notes || "");
      toast.success("Note saved");
    } catch (e) {
      toast.error(errorMessage(e, "Could not save the note"));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("delete");
    try {
      await requestJson(`/api/applications/${id}`, { method: "DELETE" });
      toast.success("Application deleted");
      setConfirm(null);
      onDeleted();
    } catch (e) {
      toast.error(errorMessage(e, "Could not delete"));
      setBusy(null);
    }
  };

  const emailDoc = async (doc: DocSummary) => {
    setEmailing(doc._id);
    try {
      const res = await requestJson<{ sent: boolean; mailto?: string; message?: string }>(
        `/api/certificates/${doc._id}/email`,
        { method: "POST", body: app?.email ? { to: app.email } : {} }
      );
      if (res.sent === false && res.mailto) {
        toast.info(res.message || "Opening your mail app with the message ready to send.");
        window.location.href = res.mailto;
      } else {
        toast.success(res.message || "Email sent");
      }
      load().catch(noop);
    } catch (e) {
      toast.error(errorMessage(e, "Could not send the email"));
    } finally {
      setEmailing(null);
    }
  };

  const step = app ? nextStep(app.status) : null;
  const notesDirty = Boolean(app) && notes !== (app?.notes || "");

  /* ------------------------------ Footer ------------------------------ */
  let footer: React.ReactNode = null;
  if (app && editing) {
    footer = (
      <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" className="h-11 sm:h-10" onClick={() => setEditing(false)} disabled={busy === "update"}>
          Cancel
        </Button>
        <Button className="h-11 sm:h-10" onClick={saveEdit} loading={busy === "update"}>
          Save changes
        </Button>
      </div>
    );
  } else if (app) {
    footer = (
      <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex flex-wrap items-center gap-1 sm:mr-auto">
          {ACTIVE.has(app.status) && (
            <>
              <Button
                variant="ghost"
                className="h-11 sm:h-9 text-slate-600"
                icon={<XCircle size={16} />}
                onClick={() => setConfirm("reject")}
                disabled={Boolean(busy)}
              >
                Reject
              </Button>
              <Button
                variant="ghost"
                className="h-11 sm:h-9 text-slate-600"
                icon={<UserX size={16} />}
                onClick={() => setConfirm("withdraw")}
                disabled={Boolean(busy)}
              >
                Withdraw
              </Button>
            </>
          )}
          {canManage && (
            <Button
              variant="ghost"
              className="h-11 sm:h-9 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              icon={<Trash2 size={16} />}
              onClick={() => setConfirm("delete")}
              disabled={Boolean(busy)}
            >
              Delete
            </Button>
          )}
        </div>
        {step && (
          <Button
            className="h-11 w-full sm:h-10 sm:w-auto"
            icon={step.icon}
            loading={busy === step.action}
            disabled={Boolean(busy) && busy !== step.action}
            onClick={() => (step.action === "issue_certificate" ? setCertOpen(true) : runAction(step.action))}
          >
            {step.label}
          </Button>
        )}
      </div>
    );
  }

  return (
    <>
      <Drawer
        open
        onClose={overlayOpen ? noop : onClose}
        width="max-w-2xl"
        title={app?.studentName || (loadError ? "Application" : "Loading…")}
        subtitle={
          app ? (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <StatusBadge status={app.status} />
              <span className="font-mono text-[12px] text-slate-500">{app.referenceNo}</span>
              {program && <span className="text-slate-400">·</span>}
              {program && <span className="truncate">{program.name}</span>}
            </span>
          ) : undefined
        }
        footer={footer}
      >
        {loadError ? (
          <div className="rounded-[12px] bg-rose-50 p-4 text-sm text-rose-700">{loadError}</div>
        ) : !app || !program || !detail ? (
          <DrawerSkeleton />
        ) : (
          <div className="space-y-8">
            {/* Contact */}
            {(app.email || app.phone) && (
              <div className="flex flex-wrap gap-2">
                {app.email && (
                  <a href={`mailto:${app.email}`} className={buttonClass("secondary", "sm", "h-10 sm:h-8 max-w-full")}>
                    <Mail size={14} className="shrink-0" />
                    <span className="truncate">{app.email}</span>
                  </a>
                )}
                {app.phone && (
                  <a href={`tel:${app.phone}`} className={buttonClass("secondary", "sm", "h-10 sm:h-8")}>
                    <Phone size={14} />
                    {app.phone}
                  </a>
                )}
              </div>
            )}

            {/* Documents */}
            <section>
              <SectionTitle>Documents</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2">
                <DocCard
                  kind="offer"
                  fresh={fresh}
                  doc={detail.offerLetter}
                  emailing={emailing}
                  onEmail={emailDoc}
                  empty={
                    !program.offerSetupId ? (
                      <>This program has no offer letter design yet. Choose one on the Programs page.</>
                    ) : app.status === "rejected" || app.status === "withdrawn" ? (
                      <>Not issued.</>
                    ) : (
                      <>
                        Not issued yet.
                        {app.status !== "submitted" && (
                          <Button
                            variant="subtle"
                            size="sm"
                            className="mt-3 h-10 sm:h-8"
                            loading={busy === "issue_offer"}
                            disabled={Boolean(busy)}
                            onClick={() => runAction("issue_offer")}
                          >
                            Issue offer letter
                          </Button>
                        )}
                      </>
                    )
                  }
                />
                <DocCard
                  kind="certificate"
                  fresh={fresh}
                  doc={detail.certificate}
                  emailing={emailing}
                  onEmail={emailDoc}
                  empty={
                    !program.certificateSetupId ? (
                      <>This program has no certificate design yet. Choose one on the Programs page.</>
                    ) : app.status === "in_progress" ? (
                      <>
                        Issued when the student completes the program.
                        <Button
                          variant="subtle"
                          size="sm"
                          className="mt-3 h-10 sm:h-8"
                          disabled={Boolean(busy)}
                          onClick={() => setCertOpen(true)}
                        >
                          Issue certificate now
                        </Button>
                      </>
                    ) : (
                      <>Issued when the student completes the program.</>
                    )
                  }
                />
              </div>
            </section>

            {/* Details */}
            <section>
              <SectionTitle
                action={
                  !editing && (
                    <Button variant="ghost" size="sm" className="h-10 sm:h-8 -mr-2" icon={<Pencil size={14} />} onClick={startEdit}>
                      Edit
                    </Button>
                  )
                }
              >
                Submitted details
              </SectionTitle>
              {editing ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {program.formFields.map((f) => (
                    <div key={f.key} className={f.type === "textarea" ? "sm:col-span-2" : undefined}>
                      <FormFieldInput
                        idPrefix="edit"
                        field={f}
                        value={editValues[f.key] || ""}
                        error={editErrors[f.key]}
                        onChange={(v) => setEditValues((s) => ({ ...s, [f.key]: v }))}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <DataList detail={detail} />
              )}
            </section>

            {/* Notes */}
            <section>
              <SectionTitle>Internal notes</SectionTitle>
              <Textarea
                aria-label="Internal notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Only your team sees this. Add context, follow-ups, interview remarks…"
                rows={3}
              />
              {notesDirty && !editing && (
                <div className="mt-2 flex justify-end gap-2">
                  <Button variant="ghost" size="sm" className="h-10 sm:h-8" onClick={() => setNotes(app.notes || "")}>
                    Discard
                  </Button>
                  <Button variant="secondary" size="sm" className="h-10 sm:h-8" loading={busy === "notes"} onClick={saveNotes}>
                    Save note
                  </Button>
                </div>
              )}
            </section>

            {/* History */}
            <section>
              <SectionTitle>Activity</SectionTitle>
              <Timeline events={app.history || []} submittedAt={app.submittedAt || app.createdAt} />
            </section>
          </div>
        )}
      </Drawer>

      {app && (
        <>
          <CertificateDataModal
            open={certOpen}
            onClose={() => setCertOpen(false)}
            busy={busy === "issue_certificate"}
            initialEndDate={typeof app.data?.end_date === "string" ? app.data.end_date : ""}
            initialGrade={typeof app.data?.grade === "string" ? app.data.grade : ""}
            onSubmit={(certificateData) => runAction("issue_certificate", certificateData)}
          />
          <ConfirmDialog
            open={confirm === "reject"}
            title="Reject this application?"
            message={`${app.studentName} will be marked as rejected. Documents already issued stay valid. You can re-open it later.`}
            confirmLabel="Reject"
            tone="danger"
            loading={busy === "reject"}
            onConfirm={() => runAction("reject")}
            onClose={() => setConfirm(null)}
          />
          <ConfirmDialog
            open={confirm === "withdraw"}
            title="Mark as withdrawn?"
            message={`Use this when ${app.studentName} has left the program. You can re-open it later.`}
            confirmLabel="Mark withdrawn"
            loading={busy === "withdraw"}
            onConfirm={() => runAction("withdraw")}
            onClose={() => setConfirm(null)}
          />
          <ConfirmDialog
            open={confirm === "delete"}
            title="Delete this application?"
            message={
              <>
                This permanently removes {app.studentName}&apos;s application and its history. Issued offer letters and
                certificates are kept and stay verifiable.
              </>
            }
            confirmLabel="Delete"
            tone="danger"
            loading={busy === "delete"}
            onConfirm={remove}
            onClose={() => setConfirm(null)}
          />
        </>
      )}
    </>
  );
}

/* ------------------------------ Pieces ------------------------------ */

function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
      <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-slate-500">{children}</h3>
      {action}
    </div>
  );
}

function DataList({ detail }: { detail: ApplicationDetail }) {
  const data = detail.application.data || {};
  const fields = detail.program.formFields || [];
  const known = new Set(fields.map((f) => f.key));
  const rows: { key: string; label: string; value: string; wide: boolean }[] = fields.map((f) => ({
    key: f.key,
    label: f.label,
    value: displayValue(f.key, data[f.key], f),
    wide: f.type === "textarea",
  }));
  for (const [k, v] of Object.entries(data)) {
    if (known.has(k) || v === "" || v === null || v === undefined) continue;
    rows.push({ key: k, label: humanizeKey(k), value: displayValue(k, v), wide: false });
  }
  if (!rows.length) return <p className="text-sm text-slate-500">No details submitted.</p>;
  return (
    <dl className="grid gap-x-6 gap-y-4 rounded-[14px] border border-slate-200/80 bg-slate-50/50 p-4 sm:grid-cols-2">
      {rows.map((r) => (
        <div key={r.key} className={cn("min-w-0", r.wide && "sm:col-span-2")}>
          <dt className="text-[12px] text-slate-500">{r.label}</dt>
          <dd className={cn("mt-0.5 text-sm text-slate-900 break-words", r.value === "—" && "text-slate-400")}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DocCard({
  kind,
  doc,
  empty,
  emailing,
  onEmail,
  fresh,
}: {
  kind: "offer" | "certificate";
  fresh?: string | null;
  doc: DocSummary | null;
  empty: React.ReactNode;
  emailing: string | null;
  onEmail: (doc: DocSummary) => void;
}) {
  const Icon = kind === "offer" ? FileText : Award;
  const title = kind === "offer" ? "Offer letter" : "Certificate";

  if (!doc) {
    return (
      <div className="rounded-[14px] border border-dashed border-slate-300 p-4">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-700">
          <Icon size={16} className="text-slate-400" />
          {title}
        </div>
        <div className="mt-1.5 flex flex-col items-start text-[13px] text-slate-500 leading-relaxed">{empty}</div>
      </div>
    );
  }

  const revoked = doc.status === "revoked";
  const isFresh = fresh === doc._id;
  return (
    <div
      ref={isFresh ? (el) => el?.scrollIntoView({ behavior: "smooth", block: "center" }) : undefined}
      className={cn(
        "rounded-[14px] border bg-white p-4 shadow-xs transition-shadow",
        isFresh ? "border-emerald-300 ring-4 ring-emerald-100 animate-pop" : "border-slate-200/80"
      )}
    >
      {isFresh && (
        <div className="-mx-4 -mt-4 mb-3 flex items-center gap-2 rounded-t-[13px] bg-emerald-50 px-4 py-2 text-[12px] font-medium text-emerald-800">
          <CheckCircle2 size={14} />
          Ready. View it, download it or email it to the student.
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] bg-sky-50 text-sky-700">
            <Icon size={16} />
          </span>
          {title}
        </div>
        <Badge tone={docStatusTone(doc)}>{docStatusLabel(doc)}</Badge>
      </div>
      <div className="mt-3 font-mono text-[13px] text-slate-800 break-all">{doc.certificateNumber}</div>
      <div className="mt-1 text-xs text-slate-500">
        {doc.issuedAt ? `Issued ${formatDate(doc.issuedAt)}` : null}
        {doc.lastEmailedAt ? `${doc.issuedAt ? " · " : ""}Emailed ${formatDate(doc.lastEmailedAt)}` : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={`/api/certificates/${doc._id}/pdf`}
          target="_blank"
          rel="noreferrer"
          className={buttonClass("secondary", "sm", "h-10 sm:h-8")}
        >
          <ExternalLink size={14} />
          View PDF
        </a>
        <a
          href={`/api/certificates/${doc._id}/pdf?download=1`}
          className={buttonClass("ghost", "sm", "h-10 sm:h-8")}
          aria-label="Download PDF"
          title="Download PDF"
        >
          <Download size={14} />
        </a>
        {doc.verificationToken && (
          <a
            href={`/verify/${encodeURIComponent(doc.verificationToken)}`}
            target="_blank"
            rel="noreferrer"
            className={buttonClass("ghost", "sm", "h-10 sm:h-8")}
          >
            <ShieldCheck size={14} />
            Verify
          </a>
        )}
        {!revoked && (
          <Button
            variant={isFresh && !doc.lastEmailedAt ? "primary" : "ghost"}
            size="sm"
            className="h-10 sm:h-8"
            icon={<Send size={14} />}
            loading={emailing === doc._id}
            disabled={Boolean(emailing)}
            onClick={() => onEmail(doc)}
          >
            Email
          </Button>
        )}
      </div>
    </div>
  );
}

function Timeline({ events, submittedAt }: { events: { at: string; type: string; message: string; by?: string }[]; submittedAt?: string }) {
  const sorted = [...events].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  if (!sorted.length) {
    return <p className="text-sm text-slate-500">Submitted {formatDate(submittedAt, true)}.</p>;
  }
  return (
    <ol className="relative space-y-4 pl-5 before:absolute before:left-[5px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-slate-200">
      {sorted.map((e, i) => (
        <li key={`${e.at}-${i}`} className="relative">
          <span
            className={cn(
              "absolute -left-5 top-1.5 h-[11px] w-[11px] rounded-full ring-[3px] ring-white",
              i === 0 ? "bg-sky-500" : "bg-slate-300"
            )}
          />
          <div className="text-sm text-slate-800">{e.message}</div>
          <div className="mt-0.5 text-xs text-slate-500">
            {formatDate(e.at, true)}
            {e.by ? ` · ${e.by}` : ""}
          </div>
        </li>
      ))}
    </ol>
  );
}

function DrawerSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading application">
      <div className="flex gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-8 w-32" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-10" />
        ))}
      </div>
      <div className="flex justify-center">
        <Spinner />
      </div>
    </div>
  );
}
