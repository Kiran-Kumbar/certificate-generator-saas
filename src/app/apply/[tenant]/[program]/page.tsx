import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Clock } from "lucide-react";
import { findPublicProgram, findPublicTenant, publicTenantView } from "@/lib/public-tenant";
import { PROGRAM_TYPES, type FormField } from "@/lib/program-form";
import { brandStyle } from "@/lib/brand";
import { PublicShell } from "../../public-shell";
import { ApplyForm } from "./apply-form";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ tenant: string; program: string }> };

async function load(params: Props["params"]) {
  const { tenant, program: programSlug } = await params;
  const inst = await findPublicTenant(tenant);
  if (!inst) return null;
  const program = await findPublicProgram(inst._id, programSlug);
  if (!program) return null;
  return { inst, program };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load(params).catch(() => null);
  if (!found) return { title: "Program not found" };
  return {
    title: `${found.program.name} · ${found.inst.name}`,
    description: found.program.description || `Apply for ${found.program.name} at ${found.inst.name}.`,
    robots: { index: false },
  };
}

export default async function ProgramApplyPage({ params }: Props) {
  const found = await load(params);
  if (!found) notFound();
  const { inst, program } = found;
  const brand = publicTenantView(inst);
  const typeLabel = PROGRAM_TYPES.find((p) => p.value === program.type)?.label || "Program";

  // Plain objects only: this crosses into a client component
  const fields: FormField[] = (program.formFields || []).map((f: FormField) => ({
    key: f.key,
    label: f.label,
    type: f.type,
    required: Boolean(f.required),
    options: f.options ? [...f.options] : undefined,
    placeholder: f.placeholder || undefined,
    helpText: f.helpText || undefined,
  }));

  return (
    <div style={brandStyle(brand.primaryColor, brand.accentColor)}>
      <PublicShell brand={brand}>
        <Link
          href={`/apply/${brand.slug}`}
          className="mb-5 inline-flex items-center gap-1 text-[13px] font-medium text-slate-500 hover:text-slate-800"
        >
          <ChevronLeft size={16} />
          All programs
        </Link>

        <div className="mb-6 animate-fade-up">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">{typeLabel}</span>
            {program.duration && (
              <span className="inline-flex items-center gap-1 text-[12px] text-slate-500">
                <Clock size={12} />
                {program.duration}
              </span>
            )}
          </div>
          <h1 className="mt-2 text-3xl sm:text-[34px] font-semibold tracking-tight text-slate-900 leading-tight">{program.name}</h1>
          {program.description && (
            <p className="mt-3 text-[15px] text-slate-500 leading-relaxed whitespace-pre-line">{program.description}</p>
          )}
        </div>

        {program.acceptingApplications ? (
          <ApplyForm
            tenantSlug={brand.slug}
            programSlug={program.slug}
            institutionName={brand.name}
            fields={fields}
          />
        ) : (
          <div className="rounded-[18px] border border-slate-200 bg-white px-6 py-10 text-center shadow-xs">
            <p className="text-[15px] font-medium text-slate-800">Applications for this program are closed</p>
            <p className="mt-1 text-sm text-slate-500">
              Please check back later{brand.email ? ` or contact ${brand.email}` : ""}.
            </p>
          </div>
        )}
      </PublicShell>
    </div>
  );
}
