"use client";

/**
 * Full-screen preview sheet for an issued document. Shows the PDF (or the PNG
 * render) inline first, with Open / Download actions, instead of jumping
 * straight to a new tab.
 */
import * as React from "react";
import { useEffect, useState } from "react";
import { Download, ExternalLink, FileText, Image as ImageIcon, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Portal } from "@/components/ui/kit";

export interface PreviewDoc {
  id: string;
  title: string;
  subtitle?: string;
}

export function DocumentPreview({ doc, onClose }: { doc: PreviewDoc | null; onClose: () => void }) {
  const [kind, setKind] = useState<"pdf" | "png">("pdf");
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [docId, setDocId] = useState<string | null>(null);

  // Reset whenever a different document opens (state adjusted during render, no effect needed).
  if ((doc?.id || null) !== docId) {
    setDocId(doc?.id || null);
    setKind("pdf");
    setLoaded(false);
    setFailed(false);
  }

  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [doc, onClose]);

  if (!doc) return null;
  const src = `/api/certificates/${doc.id}/${kind}`;
  const switchKind = (k: "pdf" | "png") => {
    if (k === kind) return;
    setKind(k);
    setLoaded(false);
    setFailed(false);
  };

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-0 backdrop-blur-md animate-backdrop-in sm:p-6 dark:bg-black/65"
        onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${doc.title}`}
          className={cn(
            "flex h-full w-full max-w-6xl flex-col overflow-hidden bg-white/95 backdrop-blur-2xl animate-window-in sm:h-[92vh] sm:rounded-[22px]",
            "shadow-[0_40px_120px_-30px_rgb(15_23_42/0.55)] ring-1 ring-black/5",
            "dark:bg-[var(--card-elevated)] dark:ring-[#fff]/10 dark:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.06),0_40px_120px_-30px_rgb(0_0_0/0.9)]"
          )}
        >
          {/* Title bar */}
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200/70 px-4 py-3 sm:px-5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-sky-50 text-sky-600 ring-1 ring-sky-200/70">
                <FileText size={17} />
              </span>
              <div className="min-w-0">
                <div className="truncate text-[14.5px] font-semibold tracking-tight text-slate-900">{doc.title}</div>
                {doc.subtitle && <div className="truncate font-mono text-[11.5px] text-slate-500">{doc.subtitle}</div>}
              </div>
            </div>

            {/* PDF / Image segmented control */}
            <div className="inline-flex rounded-[10px] bg-slate-100 p-0.5 ring-1 ring-slate-200/70" role="tablist">
              {(
                [
                  ["pdf", "PDF", FileText],
                  ["png", "Image", ImageIcon],
                ] as const
              ).map(([k, label, Icon]) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={kind === k}
                  onClick={() => switchKind(k)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-medium transition-all",
                    kind === k ? "bg-white text-slate-900 shadow-sm ring-1 ring-black/5 dark:ring-[#fff]/10" : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  <Icon size={14} /> {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <a
                href={src}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3 text-[12.5px] font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <ExternalLink size={14} /> <span className="hidden sm:inline">Open</span>
              </a>
              <a
                href={src}
                download
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-sky-600 px-3.5 text-[12.5px] font-semibold text-white shadow-[0_8px_20px_-8px_var(--primary-glow,rgb(14_165_233/0.6))] transition-colors hover:bg-sky-500"
              >
                <Download size={14} /> Download
              </a>
              <button
                onClick={onClose}
                aria-label="Close preview"
                className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Document */}
          <div className="relative flex-1 bg-slate-100/80 dark:bg-black/40">
            {!loaded && !failed && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 size={26} className="animate-spin text-sky-600" />
                <span className="text-[13px]">Rendering {kind === "pdf" ? "PDF" : "image"}…</span>
              </div>
            )}
            {failed && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
                <span className="text-[14px] font-semibold text-slate-900">Couldn&apos;t load the {kind === "pdf" ? "PDF" : "image"}</span>
                <span className="max-w-sm text-[13px] text-slate-500">The file may still be generating or was removed. Try Open, or regenerate it from Edit.</span>
              </div>
            )}
            {kind === "pdf" ? (
              <iframe
                key={src}
                src={`${src}#toolbar=1&view=FitH`}
                title={`${doc.title} PDF`}
                onLoad={() => setLoaded(true)}
                className={cn("h-full w-full border-0 transition-opacity duration-300", loaded ? "opacity-100" : "opacity-0")}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center overflow-auto p-4 sm:p-8">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={src}
                  src={src}
                  alt={`${doc.title} certificate`}
                  onLoad={() => setLoaded(true)}
                  onError={() => setFailed(true)}
                  className={cn(
                    "max-h-full max-w-full rounded-[6px] bg-white shadow-[0_30px_80px_-30px_rgb(15_23_42/0.5)] ring-1 ring-black/5 transition-[opacity,transform] duration-500 ease-[var(--ease-apple)]",
                    loaded ? "scale-100 opacity-100" : "scale-[0.97] opacity-0"
                  )}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}
