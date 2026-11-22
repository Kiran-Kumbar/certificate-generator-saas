"use client";

import { useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button, CopyButton, Field, Input, Select, Textarea } from "@/components/ui/kit";
import { DatePicker } from "@/components/ui/date-picker";
import { validateSubmission, type FormField } from "@/lib/program-form";

export function ApplyForm({
  tenantSlug,
  programSlug,
  institutionName,
  fields,
}: {
  tenantSlug: string;
  programSlug: string;
  institutionName: string;
  fields: FormField[];
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [done, setDone] = useState<{ referenceNo: string; message: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const set = (key: string, v: string) => {
    setValues((prev) => ({ ...prev, [key]: v }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const focusFirstError = (errs: Record<string, string>) => {
    const first = fields.find((f) => errs[f.key]);
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first.key}"]`)?.focus();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    const check = validateSubmission(fields, values);
    if (!check.ok) {
      setErrors(check.errors);
      focusFirstError(check.errors);
      return;
    }
    if (!consent) {
      setFormError("Please confirm that your details are correct.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/apply/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(programSlug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values, consent, website_url: honeypot }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.fieldErrors) {
          setErrors(data.fieldErrors);
          focusFirstError(data.fieldErrors);
        }
        setFormError(data.error || "We couldn't submit your application. Please try again.");
        return;
      }
      setDone({ referenceNo: data.referenceNo, message: data.message });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setFormError("You appear to be offline. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-[20px] border border-slate-200/80 bg-white px-6 py-10 sm:px-10 text-center shadow-xs animate-pop">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 size={30} />
        </div>
        <h2 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">Application submitted</h2>
        <p className="mx-auto mt-2 max-w-md text-[15px] text-slate-500 leading-relaxed">{done.message}</p>
        {done.referenceNo && done.referenceNo !== "PENDING" && (
          <div className="mx-auto mt-6 max-w-xs rounded-[14px] bg-slate-50 px-5 py-4 ring-1 ring-slate-200/80">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Your reference number</div>
            <div className="mt-1 font-mono text-lg font-semibold tracking-tight text-slate-900">{done.referenceNo}</div>
            <CopyButton value={done.referenceNo} className="mt-3" />
          </div>
        )}
        <p className="mt-6 text-[13px] text-slate-500">Keep this number for any questions to {institutionName}.</p>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      className="rounded-[20px] border border-slate-200/80 bg-white p-5 sm:p-8 shadow-xs animate-fade-up"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        {fields.map((f) => {
          const id = `f-${f.key}`;
          const full = f.type === "textarea" || f.key === "student_name" || f.key === "address";
          const common = {
            id,
            name: f.key,
            value: values[f.key] || "",
            invalid: Boolean(errors[f.key]),
            required: f.required,
            placeholder: f.placeholder,
          };
          return (
            <Field
              key={f.key}
              label={f.label}
              required={f.required}
              htmlFor={id}
              hint={f.helpText}
              error={errors[f.key]}
              className={full ? "sm:col-span-2" : undefined}
            >
              {f.type === "textarea" ? (
                <Textarea {...common} rows={4} maxLength={2000} onChange={(e) => set(f.key, e.target.value)} />
              ) : f.type === "select" ? (
                <Select {...common} onChange={(e) => set(f.key, e.target.value)} className="h-11">
                  <option value="">Select…</option>
                  {(f.options || []).map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </Select>
              ) : f.type === "date" ? (
                <DatePicker
                  id={id}
                  value={values[f.key] || ""}
                  invalid={Boolean(errors[f.key])}
                  placeholder={f.placeholder || "Pick a date"}
                  className="[&>button]:h-11"
                  onChange={(v) => set(f.key, v)}
                />
              ) : (
                <Input
                  {...common}
                  className="h-11"
                  maxLength={200}
                  type={f.type === "phone" ? "tel" : f.type === "number" ? "text" : f.type}
                  inputMode={f.type === "phone" ? "tel" : f.type === "number" ? "decimal" : f.type === "email" ? "email" : undefined}
                  autoComplete={
                    f.key === "student_name" ? "name" : f.type === "email" ? "email" : f.type === "phone" ? "tel" : f.key === "address" ? "street-address" : "off"
                  }
                  onChange={(e) => set(f.key, e.target.value)}
                />
              )}
            </Field>
          );
        })}
      </div>

      {/* Honeypot: hidden from people and screen readers */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} name="website_url" />
        </label>
      </div>

      <label className="mt-6 flex items-start gap-3 rounded-[12px] bg-slate-50 p-4 text-[13px] text-slate-600 leading-relaxed ring-1 ring-slate-200/70">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            setFormError("");
          }}
          className="mt-0.5 h-4 w-4 shrink-0 accent-sky-600"
        />
        <span>
          I confirm these details are correct. They will be used by {institutionName} for my application, offer letter and
          certificate, so names should be spelled exactly as they should appear.
        </span>
      </label>

      {formError && (
        <p role="alert" className="mt-4 rounded-[10px] bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 ring-1 ring-rose-200">
          {formError}
        </p>
      )}

      <Button type="submit" size="lg" loading={submitting} className="mt-6 w-full">
        {submitting ? "Submitting…" : "Submit application"}
      </Button>
    </form>
  );
}
