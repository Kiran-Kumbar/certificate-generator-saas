"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { GraduationCap, Plus, RefreshCw } from "lucide-react";
import { Button, ConfirmDialog, PageHeader, Segmented } from "@/components/ui/kit";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { useWorkspace } from "@/components/workspace";
import { ProgramCard, ProgramCardSkeleton } from "@/components/programs/program-card";
import { ProgramEditor, type ProgramRow, type SetupRef } from "@/components/programs/program-editor";

type View = "active" | "archived";
type EditorState = { program: ProgramRow | null; nonce: number } | null;
type Confirm = { program: ProgramRow; action: "archive" | "delete" } | null;

import { cachedFetch, isCached, peekJSON } from "@/lib/client-cache";

const noopSubscribe = () => () => undefined;

type ProgramsData = { programs: ProgramRow[]; setups: SetupRef[]; tenantSlug: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function shapePrograms(data: any): ProgramsData {
  return {
    programs: Array.isArray(data.programs) ? data.programs : [],
    setups: Array.isArray(data.setups) ? data.setups : [],
    tenantSlug: String(data?.tenantSlug || ""),
  };
}

async function fetchPrograms(): Promise<ProgramsData> {
  const res = await cachedFetch("/api/programs");
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) throw new Error(data.error || "Could not load programs");
  return shapePrograms(data);
}

const cachedPrograms = () => (isCached("/api/programs") ? shapePrograms(peekJSON("/api/programs")) : null);

export default function ProgramsPage() {
  const toast = useToast();
  const { canManage, loading: workspaceLoading } = useWorkspace();
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => ""
  );

  const [programs, setPrograms] = useState<ProgramRow[]>(() => cachedPrograms()?.programs ?? []);
  const [setups, setSetups] = useState<SetupRef[]>(() => cachedPrograms()?.setups ?? []);
  const [tenantSlug, setTenantSlug] = useState(() => cachedPrograms()?.tenantSlug ?? "");
  const [loading, setLoading] = useState(() => !isCached("/api/programs"));
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState<View>("active");
  const [editor, setEditor] = useState<EditorState>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    () =>
      fetchPrograms().then(
        (data) => {
          setPrograms(data.programs);
          setSetups(data.setups);
          setTenantSlug(data.tenantSlug);
          setLoadError("");
          setLoading(false);
        },
        (e: Error) => {
          setLoadError(e.message || "Could not load programs");
          setLoading(false);
        }
      ),
    []
  );

  useEffect(() => {
    void load();
  }, [load]);

  const active = useMemo(() => programs.filter((p) => p.status !== "archived"), [programs]);
  const archived = useMemo(() => programs.filter((p) => p.status === "archived"), [programs]);
  const currentView: View = archived.length === 0 ? "active" : view;
  const list = currentView === "archived" ? archived : active;

  const linkFor = (p: ProgramRow) => `${origin}/apply/${tenantSlug}/${p.slug}`;
  const openEditor = (program: ProgramRow | null) => setEditor({ program, nonce: Date.now() });

  const patch = async (p: ProgramRow, body: Record<string, unknown>, okMessage: string) => {
    setBusyId(p._id);
    try {
      const res = await fetch(`/api/programs/${p._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        toast.error(data.error || "Could not update the program");
        return;
      }
      setPrograms((list) => list.map((x) => (x._id === p._id ? { ...x, ...body } as ProgramRow : x)));
      toast.success(okMessage);
    } catch {
      toast.error("Network error — check your connection and try again");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!confirm) return;
    const p = confirm.program;
    setBusyId(p._id);
    try {
      const res = await fetch(`/api/programs/${p._id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        toast.error(data.error || "Could not remove the program");
        return;
      }
      toast.success(data.archived ? data.message || "Program archived" : "Program deleted");
      setConfirm(null);
      await load();
    } catch {
      toast.error("Network error — check your connection and try again");
    } finally {
      setBusyId(null);
    }
  };

  const showSkeleton = loading || workspaceLoading;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        eyebrow="Students"
        title="Programs & Forms"
        description="Each program has its own application form and link. Students apply there; offer letters and certificates are made from their answers."
        actions={
          canManage && programs.length > 0 ? (
            <Button icon={<Plus size={16} />} onClick={() => openEditor(null)} className="max-sm:h-11 max-sm:w-full">
              New program
            </Button>
          ) : undefined
        }
      />

      {archived.length > 0 && !showSkeleton && (
        <Segmented<View>
          className="mb-5"
          value={currentView}
          onChange={setView}
          options={[
            { value: "active", label: "Active", count: active.length },
            { value: "archived", label: "Archived", count: archived.length },
          ]}
        />
      )}

      {showSkeleton ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading programs">
          {[0, 1, 2].map((i) => (
            <ProgramCardSkeleton key={i} />
          ))}
        </div>
      ) : loadError && programs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-rose-200 bg-rose-50/40 p-8 text-center">
          <p className="text-sm font-medium text-slate-800">{loadError}</p>
          <Button
            variant="secondary"
            className="mt-4 max-sm:h-11"
            icon={<RefreshCw size={15} />}
            onClick={() => {
              setLoading(true);
              void load();
            }}
          >
            Try again
          </Button>
        </div>
      ) : programs.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No programs yet"
          description={
            canManage
              ? "Create a program to get a shareable application form. Students apply there and receive their offer letter automatically."
              : "Your admin hasn't created any programs yet. Programs appear here once they're set up."
          }
          action={canManage ? { label: "Create your first program", icon: Plus, onClick: () => openEditor(null) } : undefined}
          className="min-h-[320px]"
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title={currentView === "archived" ? "Nothing archived" : "No active programs"}
          description="Restore an archived program or create a new one."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => (
            <ProgramCard
              key={p._id}
              program={p}
              setups={setups}
              link={linkFor(p)}
              canManage={canManage}
              busy={busyId === p._id}
              onEdit={() => openEditor(p)}
              onToggleAccepting={() =>
                patch(
                  p,
                  { acceptingApplications: p.acceptingApplications === false },
                  p.acceptingApplications === false ? "Form reopened — students can apply again" : "Form paused — new applications are closed"
                )
              }
              onArchive={() => setConfirm({ program: p, action: "archive" })}
              onDelete={() => setConfirm({ program: p, action: "delete" })}
              onRestore={() => patch(p, { status: "active" }, "Program restored")}
            />
          ))}
        </div>
      )}

      {editor && (
        <ProgramEditor
          key={`${editor.program?._id || "new"}-${editor.nonce}`}
          open
          program={editor.program}
          setups={setups}
          tenantSlug={tenantSlug}
          origin={origin}
          readOnly={!canManage}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            void load();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.action === "archive" ? "Archive this program?" : "Delete this program?"}
        message={
          confirm?.action === "archive" ? (
            <>
              <strong className="font-semibold text-slate-800">{confirm.program.name}</strong> has applications, so it
              will be archived: the form closes, and existing applications and documents stay available.
            </>
          ) : (
            <>
              <strong className="font-semibold text-slate-800">{confirm?.program.name}</strong> and its form will be
              removed. If any applications arrived in the meantime, it will be archived instead.
            </>
          )
        }
        confirmLabel={confirm?.action === "archive" ? "Archive" : "Delete"}
        tone="danger"
        loading={Boolean(confirm && busyId === confirm.program._id)}
        onConfirm={remove}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
