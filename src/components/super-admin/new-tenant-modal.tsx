"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, KeyRound } from "lucide-react";
import { Button, CopyButton, Field, Input, Modal, Textarea } from "@/components/ui/kit";
import { useToast } from "@/components/ui/toast";
import {
  BrandPreview,
  ColorField,
  DEFAULT_ACCENT,
  DEFAULT_PRIMARY,
  FormSection,
  LogoPicker,
  PasswordInput,
  api,
  appOrigin,
  generatePassword,
  isEmail,
  isHex,
  passwordProblem,
  toCode,
  toSlug,
} from "./shared";

export interface CreatedTenant {
  institution: { _id: string; name: string; code: string; slug: string };
  admin: { _id: string; name: string; email: string };
  password: string;
}

const EMPTY = {
  name: "",
  code: "",
  slug: "",
  email: "",
  phone: "",
  website: "",
  address: "",
  certificatePrefix: "",
  logoUrl: "",
  primaryColor: DEFAULT_PRIMARY,
  accentColor: DEFAULT_ACCENT,
  tagline: "",
  adminName: "",
  adminEmail: "",
  adminPassword: "",
};
type Form = typeof EMPTY;
type Errors = Partial<Record<keyof Form, string>>;

function validate(f: Form): Errors {
  const e: Errors = {};
  if (!f.name.trim()) e.name = "Enter the institute's name";
  if (f.code.length < 2) e.code = "Use 2–12 letters or numbers";
  if (!isEmail(f.email)) e.email = "Enter a valid email address";
  if (f.certificatePrefix && f.certificatePrefix.length < 2) e.certificatePrefix = "Use 2–12 letters or numbers";
  if (f.primaryColor && !isHex(f.primaryColor)) e.primaryColor = "Invalid colour";
  if (f.accentColor && !isHex(f.accentColor)) e.accentColor = "Invalid colour";
  if (!f.adminName.trim()) e.adminName = "Enter the admin's name";
  if (f.adminEmail && !isEmail(f.adminEmail)) e.adminEmail = "Enter a valid email address";
  const pw = passwordProblem(f.adminPassword);
  if (pw) e.adminPassword = pw;
  return e;
}

export function NewTenantModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (result: CreatedTenant) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const close = () => {
    if (saving) return;
    onClose();
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error("Check the highlighted fields");
      return;
    }
    setSaving(true);
    try {
      const data = await api<{ institution: CreatedTenant["institution"]; admin: CreatedTenant["admin"] }>("/api/super-admin", {
        method: "POST",
        body: {
          name: form.name.trim(),
          code: form.code,
          slug: form.slug.trim() || undefined,
          email: form.email.trim(),
          phone: form.phone.trim(),
          website: form.website.trim(),
          address: form.address.trim(),
          certificatePrefix: form.certificatePrefix || form.code,
          branding: {
            logoUrl: form.logoUrl,
            primaryColor: form.primaryColor,
            accentColor: form.accentColor,
            tagline: form.tagline.trim(),
          },
          adminName: form.adminName.trim(),
          adminEmail: form.adminEmail.trim() || undefined,
          adminPassword: form.adminPassword,
        },
      });
      onCreated({
        institution: { ...data.institution, _id: String(data.institution._id), slug: data.institution.slug || toSlug(form.slug || form.code) },
        admin: { ...data.admin, _id: String(data.admin._id) },
        password: form.adminPassword,
      });
      setForm(EMPTY);
      setErrors({});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't create the institute");
    } finally {
      setSaving(false);
    }
  };

  const slugPreview = toSlug(form.slug || form.code) || "your-institute";

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="New institute"
      description="Creates the workspace, its first admin and a starter kit of templates and programs."
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving} className="max-sm:h-11">
            Cancel
          </Button>
          <Button type="submit" form="new-tenant-form" loading={saving} className="max-sm:h-11">
            Create institute
          </Button>
        </>
      }
    >
      <form id="new-tenant-form" onSubmit={submit} noValidate className="space-y-8">
        <FormSection title="Institute">
          <Field label="Institute name" required htmlFor="nt-name" error={errors.name}>
            <Input
              id="nt-name"
              autoFocus
              value={form.name}
              maxLength={160}
              invalid={!!errors.name}
              placeholder="Nipani Institute of Technology"
              className="max-sm:h-11"
              onChange={(e) => set("name", e.target.value)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Short code" required htmlFor="nt-code" error={errors.code} hint="2–12 letters or numbers, e.g. NIT">
              <Input
                id="nt-code"
                value={form.code}
                maxLength={12}
                invalid={!!errors.code}
                placeholder="NIT"
                className="font-mono uppercase max-sm:h-11"
                onChange={(e) => set("code", toCode(e.target.value))}
              />
            </Field>
            <Field label="Public link handle" htmlFor="nt-slug" hint={`Apply page: /apply/${slugPreview}`}>
              <Input
                id="nt-slug"
                value={form.slug}
                maxLength={60}
                placeholder={toSlug(form.code) || "optional"}
                className="max-sm:h-11"
                onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"))}
              />
            </Field>
            <Field
              label="Certificate prefix"
              htmlFor="nt-prefix"
              error={errors.certificatePrefix}
              hint="Used in certificate numbers. Defaults to the short code."
            >
              <Input
                id="nt-prefix"
                value={form.certificatePrefix}
                maxLength={12}
                invalid={!!errors.certificatePrefix}
                placeholder={form.code || "NIT"}
                className="font-mono uppercase max-sm:h-11"
                onChange={(e) => set("certificatePrefix", toCode(e.target.value))}
              />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Contact">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Institution email" required htmlFor="nt-email" error={errors.email}>
              <Input
                id="nt-email"
                type="email"
                inputMode="email"
                autoComplete="off"
                value={form.email}
                invalid={!!errors.email}
                placeholder="office@institute.edu"
                className="max-sm:h-11"
                onChange={(e) => set("email", e.target.value)}
              />
            </Field>
            <Field label="Phone" htmlFor="nt-phone">
              <Input
                id="nt-phone"
                type="tel"
                inputMode="tel"
                value={form.phone}
                maxLength={40}
                placeholder="+91 98765 43210"
                className="max-sm:h-11"
                onChange={(e) => set("phone", e.target.value)}
              />
            </Field>
            <Field label="Website" htmlFor="nt-website" className="sm:col-span-2">
              <Input
                id="nt-website"
                inputMode="url"
                value={form.website}
                maxLength={500}
                placeholder="institute.edu"
                className="max-sm:h-11"
                onChange={(e) => set("website", e.target.value)}
              />
            </Field>
            <Field label="Address" htmlFor="nt-address" className="sm:col-span-2">
              <Textarea
                id="nt-address"
                rows={2}
                value={form.address}
                maxLength={300}
                className="min-h-[64px]"
                placeholder="Street, city, state, PIN"
                onChange={(e) => set("address", e.target.value)}
              />
            </Field>
          </div>
        </FormSection>

        <FormSection title="Branding" description="Shown on the institute's workspace, apply page and documents. You can change it later.">
          <LogoPicker name={form.name} logoUrl={form.logoUrl} color={isHex(form.primaryColor) ? form.primaryColor : DEFAULT_PRIMARY} onChange={(v) => set("logoUrl", v)} />
          <div className="grid gap-4 sm:grid-cols-2">
            <ColorField id="nt-primary" label="Primary colour" value={form.primaryColor} fallback={DEFAULT_PRIMARY} onChange={(v) => set("primaryColor", v)} />
            <ColorField id="nt-accent" label="Accent colour" value={form.accentColor} fallback={DEFAULT_ACCENT} onChange={(v) => set("accentColor", v)} />
          </div>
          <Field label="Tagline" htmlFor="nt-tagline">
            <Input
              id="nt-tagline"
              value={form.tagline}
              maxLength={160}
              placeholder="Excellence in technical education"
              className="max-sm:h-11"
              onChange={(e) => set("tagline", e.target.value)}
            />
          </Field>
          <BrandPreview name={form.name} tagline={form.tagline} logoUrl={form.logoUrl} primary={form.primaryColor} accent={form.accentColor} />
        </FormSection>

        <FormSection title="First admin" description="This person signs in to manage the institute. Share the credentials securely.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required htmlFor="nt-admin-name" error={errors.adminName}>
              <Input
                id="nt-admin-name"
                value={form.adminName}
                maxLength={120}
                invalid={!!errors.adminName}
                placeholder="Priya Sharma"
                className="max-sm:h-11"
                onChange={(e) => set("adminName", e.target.value)}
              />
            </Field>
            <Field label="Sign-in email" htmlFor="nt-admin-email" error={errors.adminEmail} hint="Leave blank to use the institution email.">
              <Input
                id="nt-admin-email"
                type="email"
                inputMode="email"
                autoComplete="off"
                value={form.adminEmail}
                invalid={!!errors.adminEmail}
                placeholder={form.email || "admin@institute.edu"}
                className="max-sm:h-11"
                onChange={(e) => set("adminEmail", e.target.value)}
              />
            </Field>
          </div>
          <Field label="Password" required htmlFor="nt-admin-password" error={errors.adminPassword} hint="At least 8 characters with letters and numbers.">
            <PasswordInput
              id="nt-admin-password"
              value={form.adminPassword}
              invalid={!!errors.adminPassword}
              onChange={(v) => set("adminPassword", v)}
              onGenerate={() => set("adminPassword", generatePassword())}
            />
          </Field>
        </FormSection>
      </form>
    </Modal>
  );
}

export function TenantCreatedModal({ result, onClose }: { result: CreatedTenant | null; onClose: () => void }) {
  if (!result) return null;
  const origin = appOrigin();
  const loginUrl = `${origin}/login`;
  const applyUrl = `${origin}/apply/${result.institution.slug}`;
  const summary = [
    `${result.institution.name} is ready on Onqeva.`,
    `Sign in: ${loginUrl}`,
    `Email: ${result.admin.email}`,
    `Password: ${result.password}`,
    `Student apply page: ${applyUrl}`,
  ].join("\n");

  const rows: { label: string; value: string; mono?: boolean; secret?: boolean }[] = [
    { label: "Sign-in page", value: loginUrl },
    { label: "Admin email", value: result.admin.email },
    { label: "Password", value: result.password, mono: true, secret: true },
    { label: "Student apply page", value: applyUrl },
  ];

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={`${result.institution.name} is ready`}
      description="Their workspace, first admin and starter kit have been created."
      footer={
        <>
          <CopyButton value={summary} label="Copy all" className="h-10 px-4 text-sm max-sm:h-11" />
          <Button onClick={onClose} className="max-sm:h-11">
            Done
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-[12px] bg-emerald-50 p-3.5 text-[13px] text-emerald-800 ring-1 ring-inset ring-emerald-200/70">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
          <span>
            Admin account for <strong className="font-semibold">{result.admin.name}</strong> is active.
          </span>
        </div>

        <dl className="divide-y divide-slate-100 rounded-[12px] border border-slate-200/80">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <dt className="text-[12px] font-medium text-slate-500">{r.label}</dt>
                <dd className={`mt-0.5 break-all text-[14px] text-slate-900 ${r.mono ? "font-mono" : ""}`}>{r.value}</dd>
              </div>
              <CopyButton value={r.value} className="max-sm:h-11" />
            </div>
          ))}
        </dl>

        <div className="flex items-start gap-3 rounded-[12px] bg-amber-50 p-3.5 text-[13px] leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200/70">
          <KeyRound size={17} className="mt-0.5 shrink-0 text-amber-600" />
          <span>This password won&apos;t be shown again. Copy it now and share it privately. You can reset it later from Manage.</span>
        </div>

        <a
          href={`/apply/${result.institution.slug}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-sky-700 hover:text-sky-800"
        >
          <ExternalLink size={14} />
          Open the apply page
        </a>
      </div>
    </Modal>
  );
}
