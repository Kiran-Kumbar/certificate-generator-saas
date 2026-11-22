"use client";

import { useEffect, useState } from "react";
import { cachedFetch, invalidateCache, peekJSON } from "@/lib/client-cache";
import { Building2, ImagePlus, KeyRound, Link2, Palette, SunMoon, Trash2 } from "lucide-react";
import { ThemePicker } from "@/components/theme";
import {
  Button,
  Card,
  CardHeader,
  CopyButton,
  Field,
  Input,
  PageHeader,
  Spinner,
  Textarea,
  TenantLogo,
  readImageFile,
} from "@/components/ui/kit";
import { useToast } from "@/components/ui/toast";
import { useWorkspace } from "@/components/workspace";

interface Settings {
  name: string;
  code: string;
  slug: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  tagline: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  certificatePrefix: string;
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

function ColorField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={HEX_RE.test(value) ? value : "#0A5CE6"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          disabled={disabled}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-[10px] border border-slate-200 bg-white p-1"
          aria-label={`${label} picker`}
        />
        <Input value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} maxLength={7} className="font-mono uppercase" />
      </div>
    </Field>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toSettings(raw: any): Settings {
  return {
    name: raw.name || "",
    code: raw.code || "",
    slug: raw.slug || "",
    logoUrl: raw.logoUrl || "",
    primaryColor: raw.primaryColor || "#0A5CE6",
    accentColor: raw.accentColor || "#00A8FF",
    tagline: raw.tagline || "",
    website: raw.website || "",
    email: raw.email || "",
    phone: raw.phone || "",
    address: raw.address || "",
    certificatePrefix: raw.certificatePrefix || "",
  };
}

function cachedSettings(): Settings | null {
  const raw = peekJSON<{ settings?: unknown }>("/api/settings")?.settings;
  return raw ? toSettings(raw) : null;
}

export default function SettingsPage() {
  const { refresh, canManage } = useWorkspace();
  const { success, error } = useToast();
  const [form, setForm] = useState<Settings | null>(cachedSettings);
  const [saved, setSaved] = useState<Settings | null>(cachedSettings);
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    const before = cachedSettings(); // what the form was seeded with
    (async () => {
      try {
        const res = await cachedFetch("/api/settings");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        const s = toSettings(data.settings);
        // Don't clobber edits made while the background refresh was in flight.
        setForm((f) => (f && before && JSON.stringify(f) !== JSON.stringify(before) ? f : s));
        setSaved(s);
      } catch (e) {
        error(e instanceof Error && e.message ? e.message : "Couldn't load settings");
      }
    })();
  }, [error]);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));
  const dirty = form && saved && JSON.stringify(form) !== JSON.stringify(saved);

  const save = async () => {
    if (!form || !saved) return;
    if (!HEX_RE.test(form.primaryColor) || !HEX_RE.test(form.accentColor)) {
      error("Colours must be hex values like #0A5CE6");
      return;
    }
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        website: form.website,
        address: form.address,
        certificatePrefix: form.certificatePrefix,
        slug: form.slug,
        branding: {
          primaryColor: form.primaryColor,
          accentColor: form.accentColor,
          tagline: form.tagline,
          ...(form.logoUrl !== saved.logoUrl ? { logoUrl: form.logoUrl } : {}),
        },
      };
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't save");
      const next = { ...form, ...data.settings } as Settings;
      setForm(next);
      setSaved(next);
      invalidateCache("/api/settings");
      await refresh();
      success("Settings saved");
    } catch (e) {
      error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) {
      error("New passwords don't match");
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: pw.currentPassword, newPassword: pw.newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't change password");
      setPw({ currentPassword: "", newPassword: "", confirm: "" });
      success("Password changed");
    } catch (e) {
      error(e instanceof Error ? e.message : "Couldn't change password");
    } finally {
      setPwSaving(false);
    }
  };

  if (!form) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size={22} />
      </div>
    );
  }

  const disabled = !canManage;
  const applyUrl = typeof window !== "undefined" ? `${window.location.origin}/apply/${form.slug}` : `/apply/${form.slug}`;

  return (
    <div className="mx-auto max-w-4xl pb-24">
      <PageHeader
        title="Settings"
        description="Your institute's profile and branding. Branding appears on the dashboard, the student application pages and verification pages."
      />

      {!canManage && (
        <div className="mb-5 rounded-[12px] bg-amber-50 px-4 py-3 text-[13px] text-amber-800 ring-1 ring-amber-200">
          Only admins can change institute settings. You can still change your own password below.
        </div>
      )}

      <div className="space-y-5">
        <Card>
          <CardHeader title={<span className="inline-flex items-center gap-2"><Palette size={16} className="text-sky-600" />Branding</span>} description="Logo and colours. Light colours fall back to Onqeva blue on buttons so text stays readable." />
          <div className="grid gap-6 px-5 pb-5 md:grid-cols-[1fr_260px]">
            <div className="space-y-5">
              <Field label="Logo" hint="PNG, JPG, WEBP or SVG, up to 2 MB. A square or wide mark on a transparent background works best.">
                <div className="flex items-center gap-4">
                  <TenantLogo name={form.name} logoUrl={form.logoUrl} color={form.primaryColor} size={64} />
                  <div className="flex flex-wrap gap-2">
                    <label className={`inline-flex h-9 items-center gap-2 rounded-[10px] border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-700 shadow-xs ${disabled ? "opacity-50" : "cursor-pointer hover:bg-slate-50"}`}>
                      <ImagePlus size={15} />
                      Upload
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="sr-only"
                        disabled={disabled}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          try {
                            set("logoUrl", await readImageFile(file, 2));
                          } catch (err) {
                            error(err instanceof Error ? err.message : "Couldn't read image");
                          }
                        }}
                      />
                    </label>
                    {form.logoUrl && (
                      <Button variant="ghost" size="sm" icon={<Trash2 size={14} />} disabled={disabled} onClick={() => set("logoUrl", "")}>
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <ColorField label="Primary colour" value={form.primaryColor} onChange={(v) => set("primaryColor", v)} disabled={disabled} />
                <ColorField label="Accent colour" value={form.accentColor} onChange={(v) => set("accentColor", v)} disabled={disabled} />
              </div>
              <Field label="Tagline" hint="Shown under your name, e.g. “Skill development & internships”.">
                <Input value={form.tagline} maxLength={160} onChange={(e) => set("tagline", e.target.value)} disabled={disabled} />
              </Field>
            </div>

            {/* Live preview */}
            <div className="rounded-[14px] bg-slate-50 p-4 ring-1 ring-slate-200/70">
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 mb-3">Preview</div>
              <div className="rounded-[12px] bg-white p-4 shadow-xs ring-1 ring-slate-200/70">
                <div className="flex items-center gap-2.5">
                  <TenantLogo name={form.name} logoUrl={form.logoUrl} color={form.primaryColor} size={34} />
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold text-slate-900">{form.name || "Institute"}</div>
                    <div className="truncate text-[11px] text-slate-500">{form.tagline || "Powered by Onqeva"}</div>
                  </div>
                </div>
                <div className="mt-4 h-2 w-3/4 rounded-full bg-slate-100" />
                <div className="mt-2 h-2 w-1/2 rounded-full bg-slate-100" />
                <div
                  className="mt-4 h-9 rounded-[9px] text-[12px] font-medium text-white flex items-center justify-center"
                  style={{ background: HEX_RE.test(form.primaryColor) ? form.primaryColor : "#0A5CE6" }}
                >
                  Submit application
                </div>
                <div className="mt-2 h-1 rounded-full" style={{ background: `linear-gradient(90deg, ${form.primaryColor}, ${form.accentColor})` }} />
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title={<span className="inline-flex items-center gap-2"><Building2 size={16} className="text-sky-600" />Institute profile</span>} description="Used on documents, emails and public pages." />
          <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
            <Field label="Institute name" required className="sm:col-span-2">
              <Input value={form.name} maxLength={160} onChange={(e) => set("name", e.target.value)} disabled={disabled} />
            </Field>
            <Field label="Contact email" required>
              <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} disabled={disabled} />
            </Field>
            <Field label="Phone">
              <Input type="tel" value={form.phone} maxLength={40} onChange={(e) => set("phone", e.target.value)} disabled={disabled} />
            </Field>
            <Field label="Website">
              <Input value={form.website} placeholder="https://" onChange={(e) => set("website", e.target.value)} disabled={disabled} />
            </Field>
            <Field label="Document number prefix" hint="Certificates are numbered like PREFIX-2026-00001.">
              <Input
                value={form.certificatePrefix}
                maxLength={12}
                onChange={(e) => set("certificatePrefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                disabled={disabled}
                className="font-mono"
              />
            </Field>
            <Field label="Address" className="sm:col-span-2">
              <Textarea value={form.address} maxLength={300} rows={2} className="min-h-0" onChange={(e) => set("address", e.target.value)} disabled={disabled} />
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title={<span className="inline-flex items-center gap-2"><Link2 size={16} className="text-sky-600" />Student application link</span>} description="Share this page with students. It lists every program that's accepting applications." />
          <div className="px-5 pb-5 space-y-3">
            <Field label="Link handle" hint="Lowercase letters, numbers and dashes. Changing it breaks links you've already shared.">
              <div className="flex items-stretch overflow-hidden rounded-[10px] border border-slate-200 shadow-xs focus-within:border-sky-500 focus-within:ring-4 focus-within:ring-sky-500/12">
                <span className="hidden sm:flex items-center bg-slate-50 px-3 text-[13px] text-slate-500 border-r border-slate-200">/apply/</span>
                <input
                  value={form.slug}
                  maxLength={60}
                  onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                  disabled={disabled}
                  className="h-10 flex-1 min-w-0 px-3 text-sm outline-none disabled:bg-slate-50"
                />
              </div>
            </Field>
            {saved?.slug && (
              <div className="flex flex-wrap items-center gap-2 rounded-[10px] bg-slate-50 px-3 py-2 ring-1 ring-slate-200/70">
                <code className="min-w-0 flex-1 truncate text-[12.5px] text-slate-700">{applyUrl.replace(form.slug, saved.slug)}</code>
                <CopyButton value={applyUrl.replace(form.slug, saved.slug)} />
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title={<span className="inline-flex items-center gap-2"><SunMoon size={16} className="text-sky-600" />Appearance</span>} description="Theme for this browser. Dark is the default." />
          <div className="px-5 pb-5">
            <ThemePicker />
          </div>
        </Card>

        <Card>
          <CardHeader title={<span className="inline-flex items-center gap-2"><KeyRound size={16} className="text-sky-600" />Your password</span>} description="At least 8 characters with letters and numbers." />
          <form onSubmit={changePassword} className="grid gap-4 px-5 pb-5 sm:grid-cols-3">
            <Field label="Current password">
              <Input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
            </Field>
            <Field label="New password">
              <Input type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
            </Field>
            <Field label="Confirm new password">
              <Input type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            </Field>
            <div className="sm:col-span-3 flex justify-end">
              <Button type="submit" variant="secondary" loading={pwSaving} disabled={!pw.currentPassword || !pw.newPassword}>
                Change password
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {canManage && dirty && (
        <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 md:pl-64 animate-fade-up">
          <div className="flex items-center gap-3 rounded-full bg-slate-900 py-2 pl-5 pr-2 text-[13px] text-white shadow-2xl">
            <span>Unsaved changes</span>
            <Button variant="ghost" size="sm" className="text-slate-300 hover:bg-white/10 hover:text-white dark:text-slate-600" onClick={() => setForm(saved)}>
              Discard
            </Button>
            <Button size="sm" loading={saving} onClick={save} className="rounded-full">
              Save changes
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
