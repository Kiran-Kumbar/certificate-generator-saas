"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FolderOpen,
  Mail,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Button, Modal, Spinner, buttonClass } from "@/components/ui/kit";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { errorMessage, requestJson, type DocSummary } from "./shared";

export type IssueKind = "issue_offer" | "issue_certificate";

export interface IssueItem {
  id: string;
  name: string;
  email?: string;
  state: "queued" | "working" | "done" | "failed";
  error?: string;
  document?: DocSummary;
  /** The student already had this document; nothing new was generated. */
  reused?: boolean;
  emailed?: boolean;
}

export interface IssueRun {
  action: IssueKind;
  items: IssueItem[];
  running: boolean;
  stopped?: boolean;
}

const WORDS: Record<IssueKind, { one: string; many: string }> = {
  issue_offer: { one: "offer letter", many: "offer letters" },
  issue_certificate: { one: "certificate", many: "certificates" },
};

/**
 * Live panel for issuing documents: each student's document appears the moment it's ready,
 * with View, Download, Verify and Email right there, so nobody has to go looking for it.
 */
export function IssueRunModal({
  run,
  onStop,
  onClose,
  onEmailed,
}: {
  run: IssueRun | null;
  onStop: () => void;
  onClose: () => void;
  onEmailed: (id: string) => void;
}) {
  const toast = useToast();
  const [emailing, setEmailing] = useState<string | null>(null);
  const [emailingAll, setEmailingAll] = useState(false);

  if (!run) return null;
  const words = WORDS[run.action];
  const total = run.items.length;
  const done = run.items.filter((i) => i.state === "done");
  const failed = run.items.filter((i) => i.state === "failed");
  const finished = done.length + failed.length;
  const pct = total ? Math.round((finished / total) * 100) : 0;
  const unsent = done.filter((i) => i.document && i.document.status !== "revoked" && !i.emailed && i.email);

  const title = run.running
    ? `Issuing ${words.many}…`
    : done.length
      ? `${capital(done.length === 1 ? words.one : words.many)} ready`
      : `Couldn't issue ${words.many}`;
  const description = run.running
    ? `${finished} of ${total} done. Each one appears below as soon as it's ready.`
    : [
        done.length ? `${done.length} ready` : "",
        failed.length ? `${failed.length} need attention` : "",
        run.stopped ? `${total - finished} skipped` : "",
      ]
        .filter(Boolean)
        .join(" · ");

  /** Returns false when email isn't set up (a mail-app link came back instead). */
  const sendOne = async (item: IssueItem, quiet = false): Promise<boolean> => {
    if (!item.document) return true;
    setEmailing(item.id);
    try {
      const res = await requestJson<{ sent: boolean; mailto?: string; message?: string }>(
        `/api/certificates/${item.document._id}/email`,
        { method: "POST", body: item.email ? { to: item.email } : {} }
      );
      if (res.sent === false && res.mailto) {
        if (!quiet) {
          toast.info(res.message || "Opening your mail app with the message ready to send.");
          window.location.assign(res.mailto);
        }
        return false;
      }
      onEmailed(item.id);
      if (!quiet) toast.success(res.message || "Email sent");
      return true;
    } catch (e) {
      if (!quiet) toast.error(errorMessage(e, "Could not send the email"));
      return true;
    } finally {
      setEmailing(null);
    }
  };

  const sendAll = async () => {
    setEmailingAll(true);
    let sent = 0;
    try {
      for (const item of unsent) {
        const ok = await sendOne(item, true);
        if (!ok) {
          toast.info("Email delivery isn't set up yet. Use Email on each student to send from your mail app.");
          return;
        }
        sent++;
      }
      toast.success(`Emailed ${sent} student${sent === 1 ? "" : "s"}`);
    } finally {
      setEmailingAll(false);
    }
  };

  return (
    <Modal
      open
      size="lg"
      onClose={run.running ? () => undefined : onClose}
      title={title}
      description={description}
      footer={
        run.running ? (
          <Button variant="secondary" className="h-11 sm:h-10" onClick={onStop} disabled={run.stopped}>
            {run.stopped ? "Stopping…" : "Stop after this one"}
          </Button>
        ) : (
          <>
            <Link href="/dashboard/certificates" className={buttonClass("ghost", "md", "h-11 sm:h-10")}>
              <FolderOpen size={16} />
              Issued Documents
            </Link>
            {unsent.length > 1 && (
              <Button
                variant="secondary"
                className="h-11 sm:h-10"
                icon={<Mail size={16} />}
                loading={emailingAll}
                disabled={Boolean(emailing) && !emailingAll}
                onClick={sendAll}
              >
                Email all {unsent.length}
              </Button>
            )}
            <Button className="h-11 sm:h-10" onClick={onClose} disabled={emailingAll}>
              Done
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        <div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={finished}
            aria-label={`${finished} of ${total} done`}
          >
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-500 ease-out",
                failed.length && !run.running && !done.length ? "bg-rose-500" : "bg-emerald-500"
              )}
              style={{ width: `${Math.max(pct, run.running ? 4 : 0)}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[12px] text-slate-500 tabular-nums">
            <span>
              {done.length} ready{failed.length ? ` · ${failed.length} failed` : ""}
            </span>
            <span>
              {finished}/{total}
            </span>
          </div>
        </div>

        <ul className="divide-y divide-slate-100 overflow-hidden rounded-[14px] border border-slate-200/80">
          {run.items.map((item) => (
            <IssueRow
              key={item.id}
              item={item}
              running={run.running}
              emailing={emailing === item.id}
              emailDisabled={Boolean(emailing) || emailingAll}
              onEmail={() => void sendOne(item)}
            />
          ))}
        </ul>
      </div>
    </Modal>
  );
}

function IssueRow({
  item,
  running,
  emailing,
  emailDisabled,
  onEmail,
}: {
  item: IssueItem;
  running: boolean;
  emailing: boolean;
  emailDisabled: boolean;
  onEmail: () => void;
}) {
  const doc = item.document;
  return (
    <li
      className={cn(
        "flex flex-col gap-3 p-3 sm:flex-row sm:items-center",
        item.state === "working" && "bg-sky-50/60",
        item.state === "done" && "animate-fade-in"
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <StateIcon state={item.state} />
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-slate-900">{item.name}</div>
          <div className="truncate text-[12px] text-slate-500">
            {item.state === "queued" && (running ? "Waiting…" : "Skipped")}
            {item.state === "working" && "Generating document…"}
            {item.state === "failed" && <span className="text-rose-600">{item.error || "Failed"}</span>}
            {item.state === "done" && doc && (
              <>
                <span className="font-mono text-slate-700">{doc.certificateNumber}</span>
                {item.reused && <span> · already issued</span>}
                {item.emailed && <span className="text-emerald-700"> · emailed</span>}
              </>
            )}
          </div>
        </div>
      </div>
      {item.state === "done" && doc && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-9 sm:pl-0">
          <a
            href={`/api/certificates/${doc._id}/pdf`}
            target="_blank"
            rel="noreferrer"
            className={buttonClass("secondary", "sm", "h-9 sm:h-8")}
            title="Open the PDF in a new tab"
          >
            <ExternalLink size={14} />
            View
          </a>
          <a
            href={`/api/certificates/${doc._id}/pdf?download=1`}
            className={buttonClass("ghost", "sm", "h-9 sm:h-8 px-2")}
            aria-label={`Download ${doc.certificateNumber}`}
            title="Download PDF"
          >
            <Download size={14} />
          </a>
          {doc.verificationToken && (
            <a
              href={`/verify/${encodeURIComponent(doc.verificationToken)}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClass("ghost", "sm", "h-9 sm:h-8 px-2")}
              aria-label="Open verification page"
              title="Verification page"
            >
              <ShieldCheck size={14} />
            </a>
          )}
          {doc.status !== "revoked" && (
            <Button
              variant={item.emailed ? "ghost" : "subtle"}
              size="sm"
              className="h-9 sm:h-8"
              icon={item.emailed ? <Check size={14} /> : <Send size={14} />}
              loading={emailing}
              disabled={emailDisabled}
              onClick={onEmail}
              title={item.email ? `Email to ${item.email}` : "Email"}
            >
              {item.emailed ? "Sent" : "Email"}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function StateIcon({ state }: { state: IssueItem["state"] }) {
  const box = "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full";
  if (state === "working") {
    return (
      <span className={cn(box, "text-sky-600")}>
        <Spinner size={16} />
      </span>
    );
  }
  if (state === "done") {
    return (
      <span className={cn(box, "bg-emerald-50 text-emerald-600 animate-pop")}>
        <CheckCircle2 size={16} />
      </span>
    );
  }
  if (state === "failed") {
    return (
      <span className={cn(box, "bg-rose-50 text-rose-600")}>
        <AlertCircle size={16} />
      </span>
    );
  }
  return (
    <span className={cn(box, "bg-slate-100 text-slate-400")}>
      <Clock size={13} />
    </span>
  );
}

function capital(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
