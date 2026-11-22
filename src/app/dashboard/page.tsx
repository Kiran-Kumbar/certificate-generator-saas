"use client";

import { useEffect, useState } from "react";
import { cachedFetch, isCached, peekJSON } from "@/lib/client-cache";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Inbox,
  LayoutTemplate,
  Link2,
  Mail,
  PenTool,
} from "lucide-react";
import { Badge, Card, CardHeader, CopyButton, PageHeader, Spinner, StatCard, buttonClass, formatDate } from "@/components/ui/kit";
import { useWorkspace } from "@/components/workspace";
import { APPLICATION_STATUSES } from "@/lib/program-form";

interface RecentApplication {
  _id: string;
  referenceNo: string;
  studentName: string;
  email?: string;
  status: string;
  createdAt: string;
  programId?: string;
}

interface ProgramLite {
  _id: string;
  name: string;
  slug: string;
  status: string;
  acceptingApplications?: boolean;
  counts?: { total: number };
}

interface Overview {
  statusCounts: Record<string, number>;
  recent: RecentApplication[];
  programs: ProgramLite[];
  tenantSlug: string;
  certificates: number;
  offers: number;
  revoked: number;
  templates: number;
}

const OVERVIEW_URLS = ["/api/applications?limit=6", "/api/programs", "/api/certificates?type=all", "/api/templates"] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function shapeOverview([apps, progs, certs, tmpls]: any[]): Overview {
  const docs: { documentType?: string; status?: string }[] = certs.certificates || [];
  return {
    statusCounts: apps.statusCounts || { all: 0 },
    recent: apps.applications || [],
    programs: progs.programs || [],
    tenantSlug: progs.tenantSlug || "",
    certificates: docs.filter((d) => d.documentType !== "offer_letter" && d.status !== "revoked").length,
    offers: docs.filter((d) => d.documentType === "offer_letter" && d.status !== "revoked").length,
    revoked: docs.filter((d) => d.status === "revoked").length,
    templates: (tmpls.templates || []).length,
  };
}

/** Overview from the shared page cache, when every source has been fetched before. */
function cachedOverview(): Overview | null {
  return isCached(...OVERVIEW_URLS) ? shapeOverview(OVERVIEW_URLS.map((u) => peekJSON(u))) : null;
}

async function loadOverview(): Promise<Overview> {
  const get = (url: string): Promise<unknown> =>
    cachedFetch(url)
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));
  return shapeOverview(await Promise.all(OVERVIEW_URLS.map(get)));
}

const QUICK_LINKS = [
  { href: "/dashboard/programs", title: "Programs & forms", desc: "Create an internship or course and its application form.", icon: GraduationCap },
  { href: "/dashboard/setups", title: "Bulk issue from Excel", desc: "Upload a spreadsheet and issue documents in one go.", icon: FileSpreadsheet },
  { href: "/dashboard/certificates", title: "Issue one document", desc: "Fill in a single student's details and generate.", icon: Award },
  { href: "/dashboard/templates", title: "Template editor", desc: "Upload a background and place fields, QR and signatures.", icon: PenTool },
];

export default function DashboardOverviewPage() {
  const { workspace } = useWorkspace();
  const [data, setData] = useState<Overview | null>(cachedOverview);

  useEffect(() => {
    let alive = true;
    loadOverview().then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, []);

  const inst = workspace?.institution;
  const firstName = workspace?.user.name?.split(" ")[0];
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const slug = data?.tenantSlug || inst?.slug || "";
  const applyUrl = slug ? `${origin}/apply/${slug}` : "";
  const sc = data?.statusCounts || {};
  const needsAction = (sc.submitted || 0) + (sc.completed || 0);
  const activePrograms = (data?.programs || []).filter((p) => p.status === "active");

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        eyebrow={inst?.name}
        title={firstName ? `Welcome back, ${firstName}` : "Overview"}
        description="Applications, offer letters and certificates for your institute, all in one place."
        actions={
          <>
            <Link href="/dashboard/applications" className={buttonClass("secondary")}>
              <Inbox size={16} />
              Applications
            </Link>
            <Link href="/dashboard/certificates" className={buttonClass("primary")}>
              <Award size={16} />
              Issue document
            </Link>
          </>
        }
      />

      {!data ? (
        <div className="flex h-60 items-center justify-center">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-6 animate-fade-up">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Applications"
              value={sc.all || 0}
              icon={<ClipboardList size={18} />}
              tone="sky"
              hint={needsAction ? `${needsAction} need your attention` : "All caught up"}
            />
            <StatCard label="Offer letters" value={data.offers} icon={<Mail size={18} />} tone="indigo" hint="Issued and valid" />
            <StatCard
              label="Certificates"
              value={data.certificates}
              icon={<Award size={18} />}
              tone="emerald"
              hint={data.revoked ? `${data.revoked} revoked` : "None revoked"}
            />
            <StatCard
              label="Programs"
              value={activePrograms.length}
              icon={<GraduationCap size={18} />}
              tone="amber"
              hint={`${data.templates} template${data.templates === 1 ? "" : "s"}`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <Card>
              <CardHeader
                title="Recent applications"
                description="Newest submissions from your public application forms."
                action={
                  <Link href="/dashboard/applications" className="inline-flex items-center gap-1 text-[13px] font-medium text-sky-700 hover:text-sky-800">
                    View all <ArrowRight size={14} />
                  </Link>
                }
              />
              {data.recent.length === 0 ? (
                <div className="px-5 pb-8 pt-2 text-center">
                  <Inbox className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-sm text-slate-500">No applications yet. Share your application link with students.</p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recent.map((a) => {
                    const st = APPLICATION_STATUSES.find((s) => s.value === a.status);
                    return (
                      <li key={a._id}>
                        <Link
                          href={`/dashboard/applications?id=${a._id}`}
                          className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50"
                        >
                          <span className="h-9 w-9 shrink-0 rounded-full bg-sky-50 text-sky-700 text-sm font-semibold inline-flex items-center justify-center">
                            {(a.studentName || "?").slice(0, 1).toUpperCase()}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-slate-900">{a.studentName}</span>
                            <span className="block truncate text-[12px] text-slate-500">
                              {a.referenceNo} · {formatDate(a.createdAt)}
                            </span>
                          </span>
                          {st && (
                            <Badge tone={st.tone} dot>
                              {st.label}
                            </Badge>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <div className="space-y-6">
              <Card className="p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Link2 size={16} className="text-sky-600" />
                  Student application link
                </div>
                <p className="mt-1 text-[13px] text-slate-500">
                  Students only see this form. They never see your records or other students&apos; documents.
                </p>
                {applyUrl ? (
                  <>
                    <div className="mt-3 truncate rounded-[10px] bg-slate-50 px-3 py-2 font-mono text-[12px] text-slate-700 ring-1 ring-slate-200">
                      {applyUrl}
                    </div>
                    <div className="mt-3 flex gap-2">
                      <CopyButton value={applyUrl} label="Copy link" />
                      <a href={applyUrl} target="_blank" rel="noreferrer" className={buttonClass("ghost", "sm")}>
                        Open
                      </a>
                    </div>
                  </>
                ) : (
                  <p className="mt-3 text-[13px] text-slate-500">Set a link name in Settings to enable it.</p>
                )}
              </Card>

              <Card className="p-5">
                <div className="text-sm font-semibold text-slate-900">Pipeline</div>
                <ul className="mt-3 space-y-2">
                  {APPLICATION_STATUSES.map((s) => (
                    <li key={s.value}>
                      <Link
                        href={`/dashboard/applications?status=${s.value}`}
                        className="flex items-center justify-between rounded-[8px] px-2 py-1.5 text-[13px] hover:bg-slate-50"
                      >
                        <Badge tone={s.tone} dot>
                          {s.label}
                        </Badge>
                        <span className="tabular-nums font-medium text-slate-700">{sc[s.value] || 0}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>

          <div>
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Quick actions</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {QUICK_LINKS.map(({ href, title, desc, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="group rounded-[14px] bg-white p-4 ring-1 ring-slate-200/80 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-sky-50 text-sky-700">
                    <Icon size={18} />
                  </span>
                  <span className="mt-3 flex items-center gap-1 text-sm font-semibold text-slate-900">
                    {title}
                    <ArrowRight size={14} className="text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-600" />
                  </span>
                  <span className="mt-0.5 block text-[12.5px] leading-relaxed text-slate-500">{desc}</span>
                </Link>
              ))}
            </div>
          </div>

          {activePrograms.length > 0 && (
            <Card>
              <CardHeader
                title="Programs"
                action={
                  <Link href="/dashboard/programs" className="inline-flex items-center gap-1 text-[13px] font-medium text-sky-700 hover:text-sky-800">
                    Manage <ArrowRight size={14} />
                  </Link>
                }
              />
              <ul className="divide-y divide-slate-100">
                {activePrograms.slice(0, 6).map((p) => (
                  <li key={p._id} className="flex items-center gap-3 px-5 py-3">
                    <LayoutTemplate size={16} className="shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{p.name}</span>
                    {p.acceptingApplications === false && <Badge tone="slate">Paused</Badge>}
                    <Link
                      href={`/dashboard/applications?program=${p._id}`}
                      className="text-[12.5px] tabular-nums text-slate-500 hover:text-sky-700"
                    >
                      {p.counts?.total || 0} applications
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <p className="flex items-center gap-1.5 text-[12px] text-slate-400">
            <FileText size={13} />
            Every issued document has a QR code that opens a public verification page.
          </p>
        </div>
      )}
    </div>
  );
}
