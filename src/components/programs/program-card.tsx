"use client";

import Link from "next/link";
import { Archive, ArchiveRestore, Award, ExternalLink, Eye, FileSignature, Pause, Pencil, Play, Trash2 } from "lucide-react";
import { Badge, Button, Card, CopyButton, buttonClass, type Tone } from "@/components/ui/kit";
import { APPLICATION_STATUSES, PROGRAM_TYPES } from "@/lib/program-form";
import { cn } from "@/lib/utils";
import type { ProgramRow, SetupRef } from "./program-editor";

export function ProgramCard({
  program,
  setups,
  link,
  canManage,
  busy,
  onEdit,
  onToggleAccepting,
  onArchive,
  onRestore,
  onDelete,
}: {
  program: ProgramRow;
  setups: SetupRef[];
  link: string;
  canManage: boolean;
  busy?: boolean;
  onEdit: () => void;
  onToggleAccepting: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const archived = program.status === "archived";
  const accepting = !archived && program.acceptingApplications !== false;
  const typeLabel = PROGRAM_TYPES.find((t) => t.value === program.type)?.label || "Program";
  const total = program.counts?.total || 0;
  const statusCounts = APPLICATION_STATUSES.map((s) => ({ ...s, count: program.counts?.[s.value] || 0 })).filter(
    (s) => s.count > 0
  );
  const setupName = (id?: string | null) => (id ? setups.find((s) => String(s._id) === String(id))?.name || "Missing design" : null);
  const offerName = setupName(program.offerSetupId);
  const certName = setupName(program.certificateSetupId);
  const touch = "max-sm:h-11 max-sm:px-4 max-sm:text-sm";

  return (
    <Card className={cn("flex flex-col", archived && "bg-slate-50/60")}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="sky">{typeLabel}</Badge>
            {archived ? (
              <Badge tone="slate">Archived</Badge>
            ) : accepting ? (
              <Badge tone="emerald" dot>
                Accepting
              </Badge>
            ) : (
              <Badge tone="amber" dot>
                Paused
              </Badge>
            )}
          </div>
          <h3 className="mt-2.5 text-[17px] font-semibold leading-snug tracking-tight text-slate-900">{program.name}</h3>
          {(program.duration || program.description) && (
            <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-slate-500">
              {[program.duration, program.description].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
        <Link
          href={`/dashboard/applications?program=${program._id}`}
          className="-mr-1 shrink-0 rounded-[12px] px-2 py-1 text-right transition-colors hover:bg-slate-50"
          title="View applications"
        >
          <div className="text-2xl font-semibold tabular-nums tracking-tight text-slate-900">{total}</div>
          <div className="text-[11px] font-medium text-slate-500">{total === 1 ? "application" : "applications"}</div>
        </Link>
      </div>

      {statusCounts.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 px-5">
          {statusCounts.map((s) => (
            <Badge key={s.value} tone={s.tone as Tone}>
              {s.label} <span className="tabular-nums">{s.count}</span>
            </Badge>
          ))}
        </div>
      )}

      <dl className="mt-4 grid gap-2 px-5 text-[13px]">
        <div className="flex items-center gap-2 min-w-0">
          <FileSignature size={14} className="shrink-0 text-slate-400" />
          <dt className="sr-only">Offer letter</dt>
          <dd className={cn("truncate", offerName ? "text-slate-700" : "text-slate-400")}>
            {offerName ? (
              <>
                {offerName}
                {program.autoOfferLetter !== false && <span className="text-slate-400"> · sent automatically</span>}
              </>
            ) : (
              "No offer letter design"
            )}
          </dd>
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <Award size={14} className="shrink-0 text-slate-400" />
          <dt className="sr-only">Certificate</dt>
          <dd className={cn("truncate", certName ? "text-slate-700" : "text-slate-400")}>
            {certName || "No certificate design"}
          </dd>
        </div>
      </dl>

      <div className="mx-5 mb-5 mt-4 flex items-center gap-2 rounded-[10px] bg-slate-50 p-1.5 pl-3 ring-1 ring-inset ring-slate-200/70">
        <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-slate-600" title={link}>
          {link.replace(/^https?:\/\//, "")}
        </span>
        <CopyButton value={link} className={cn("shrink-0", touch)} />
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          className={buttonClass("secondary", "sm", cn("shrink-0", touch))}
          aria-label="Open application form"
        >
          <ExternalLink size={14} />
          <span className="max-sm:sr-only">Open</span>
        </a>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-3.5">
        {canManage ? (
          <>
            <Button variant="subtle" size="sm" icon={<Pencil size={14} />} onClick={onEdit} className={touch}>
              Edit
            </Button>
            {!archived && (
              <Button
                variant="ghost"
                size="sm"
                icon={accepting ? <Pause size={14} /> : <Play size={14} />}
                onClick={onToggleAccepting}
                disabled={busy}
                className={touch}
              >
                {accepting ? "Pause" : "Resume"}
              </Button>
            )}
            <div className="ml-auto flex items-center gap-1">
              {archived ? (
                <>
                  <Button variant="ghost" size="sm" icon={<ArchiveRestore size={14} />} onClick={onRestore} disabled={busy} className={touch}>
                    Restore
                  </Button>
                  {total === 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 size={14} />}
                      onClick={onDelete}
                      disabled={busy}
                      className={cn("hover:bg-rose-50 hover:text-rose-600", touch)}
                    >
                      Delete
                    </Button>
                  )}
                </>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={total > 0 ? <Archive size={14} /> : <Trash2 size={14} />}
                  onClick={total > 0 ? onArchive : onDelete}
                  disabled={busy}
                  className={cn("hover:bg-rose-50 hover:text-rose-600", touch)}
                >
                  {total > 0 ? "Archive" : "Delete"}
                </Button>
              )}
            </div>
          </>
        ) : (
          <Button variant="ghost" size="sm" icon={<Eye size={14} />} onClick={onEdit} className={touch}>
            View form
          </Button>
        )}
      </div>
    </Card>
  );
}

export function ProgramCardSkeleton() {
  return (
    <Card className="p-5" aria-hidden>
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 space-y-3">
          <div className="flex gap-1.5">
            <span className="h-5 w-20 rounded-full bg-slate-100 animate-pulse" />
            <span className="h-5 w-16 rounded-full bg-slate-100 animate-pulse" />
          </div>
          <div className="h-5 w-3/4 rounded-md bg-slate-100 animate-pulse" />
          <div className="h-4 w-1/2 rounded-md bg-slate-100 animate-pulse" />
        </div>
        <div className="h-10 w-12 rounded-md bg-slate-100 animate-pulse" />
      </div>
      <div className="mt-5 space-y-2">
        <div className="h-4 w-2/3 rounded-md bg-slate-100 animate-pulse" />
        <div className="h-4 w-1/2 rounded-md bg-slate-100 animate-pulse" />
      </div>
      <div className="mt-4 h-11 rounded-[10px] bg-slate-100 animate-pulse" />
      <div className="mt-5 flex gap-2 border-t border-slate-100 pt-3.5">
        <div className="h-8 w-16 rounded-[10px] bg-slate-100 animate-pulse" />
        <div className="h-8 w-20 rounded-[10px] bg-slate-100 animate-pulse" />
      </div>
    </Card>
  );
}
