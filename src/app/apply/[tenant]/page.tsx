import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Clock, GraduationCap } from "lucide-react";
import { Program } from "@/models";
import { findPublicTenant, publicTenantView } from "@/lib/public-tenant";
import { PROGRAM_TYPES } from "@/lib/program-form";
import { brandStyle } from "@/lib/brand";
import { PublicShell } from "../public-shell";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ tenant: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const inst = await findPublicTenant((await params).tenant).catch(() => null);
  if (!inst) return { title: "Application page not found" };
  return {
    title: `Apply · ${inst.name}`,
    description: `Apply for programs at ${inst.name}.`,
    robots: { index: false },
  };
}

export default async function TenantApplyPage({ params }: Props) {
  const inst = await findPublicTenant((await params).tenant);
  if (!inst) notFound();
  const brand = publicTenantView(inst);

  const programs = await Program.find({ institutionId: inst._id, status: "active", acceptingApplications: true })
    .select("name slug type description duration")
    .sort({ createdAt: 1 })
    .lean();

  const typeLabel = (t: string) => PROGRAM_TYPES.find((p) => p.value === t)?.label || "Program";

  return (
    <div style={brandStyle(brand.primaryColor, brand.accentColor)}>
      <PublicShell brand={brand}>
        <div className="text-center max-w-xl mx-auto mb-10 animate-fade-up">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">Apply to {brand.name}</h1>
          <p className="mt-3 text-[15px] text-slate-500 leading-relaxed">
            Choose a program below and fill in a short form. You&apos;ll receive a reference number as soon as you submit.
          </p>
        </div>

        {programs.length === 0 ? (
          <div className="rounded-[18px] border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center">
            <GraduationCap className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-[15px] font-medium text-slate-800">No programs are open right now</p>
            <p className="mt-1 text-sm text-slate-500">Please check back later{brand.email ? ` or write to ${brand.email}` : ""}.</p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:gap-4">
            {programs.map((p, i) => (
              <li key={String(p._id)} className="animate-fade-up" style={{ animationDelay: `${60 * i}ms` }}>
                <Link
                  href={`/apply/${brand.slug}/${p.slug}`}
                  className="group flex items-center gap-4 rounded-[18px] border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs transition-all hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg hover:shadow-sky-900/5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">{typeLabel(p.type)}</span>
                      {p.duration && (
                        <span className="inline-flex items-center gap-1 text-[12px] text-slate-500">
                          <Clock size={12} />
                          {p.duration}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-[17px] font-semibold tracking-tight text-slate-900">{p.name}</h2>
                    {p.description && <p className="mt-1 text-sm text-slate-500 leading-relaxed line-clamp-2">{p.description}</p>}
                  </div>
                  <span className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors group-hover:bg-sky-600 group-hover:text-white">
                    <ArrowRight size={18} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PublicShell>
    </div>
  );
}
