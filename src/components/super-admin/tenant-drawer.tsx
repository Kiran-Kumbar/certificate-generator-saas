"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, ExternalLink, KeyRound, Pause, Play, RefreshCw, RotateCcw, UserPlus } from "lucide-react";
import {
  Badge,
  Button,
  ConfirmDialog,
  CopyButton,
  Drawer,
  Field,
  Input,
  Modal,
  Segmented,
  Select,
  Spinner,
  Textarea,
  formatDate,
} from "@/components/ui/kit";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  BrandPreview,
  ColorField,
  DEFAULT_ACCENT,
  DEFAULT_PRIMARY,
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
  type TenantCounts,
  type TenantDetail,
  type TenantRow,
  type TenantStatus,
  type TenantUser,
} from "./shared";

interface DetailResponse {
  tenant: TenantDetail;
  users: TenantUser[];
  counts: TenantCounts;
}

type Tab = "profile" | "branding" | "users";

export function TenantDrawer({
  tenant,
  onClose,
  onChanged,
  onOpenWorkspace,
  openingWorkspace,
  onToggleStatus,
}: {
  tenant: TenantRow | null;
  onClose: () => void;
  onChanged: () => void;
  onOpenWorkspace: (t: TenantRow) => void;
  openingWorkspace: boolean;
  onToggleStatus: (t: TenantRow) => void;
}) {
  return (
    <Drawer
      open={!!tenant}
      onClose={onClose}
      width="max-w-2xl"
      title={tenant?.name || "Institute"}
      subtitle={
        tenant && (
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12px]">{tenant.code}</span>
            <span className="text-slate-300">·</span>
            <Badge tone={tenant.status === "active" ? "emerald" : "rose"} dot>
              {tenant.status === "active" ? "Active" : "Suspended"}
            </Badge>
          </span>
        )
      }
      footer={
        tenant && (
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <Button
              variant="ghost"
              className={cn("max-sm:h-11", tenant.status === "active" ? "text-rose-600 hover:bg-rose-50 hover:text-rose-700" : "")}
              icon={tenant.status === "active" ? <Pause size={15} /> : <Play size={15} />}
              onClick={() => onToggleStatus(tenant)}
            >
              {tenant.status === "active" ? "Suspend institute" : "Activate institute"}
            </Button>
            <div className="flex flex-col gap-2 sm:ml-auto sm:flex-row">
              {tenant.slug && (
                <a
                  href={`/apply/${tenant.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 shadow-xs hover:bg-slate-50 max-sm:h-11"
                >
                  <ExternalLink size={15} />
                  Apply page
                </a>
              )}
              <Button className="max-sm:h-11" icon={<ArrowUpRight size={16} />} loading={openingWorkspace} onClick={() => onOpenWorkspace(tenant)}>
                Open workspace
              </Button>
            </div>
          </div>
        )
      }
    >
      {tenant && <TenantManager key={tenant._id} id={tenant._id} onChanged={onChanged} />}
    </Drawer>
  );
}

function TenantManager({ id, onChanged }: { id: string; onChanged: () => void }) {
  const [data, setData] = useState<DetailResponse | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("profile");

  const load = useCallback(async () => {
    try {
      const res = await api<DetailResponse>(`/api/super-admin/tenants/${id}`);
      setData(res);
      setVersion((v) => v + 1);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load this institute");
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const saved = useCallback(async () => {
    await load();
    onChanged();
  }, [load, onChanged]);

  if (!data) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
        {error ? (
          <>
            <p className="text-sm text-slate-600">{error}</p>
            <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={() => void load()}>
              Try again
            </Button>
          </>
        ) : (
          <Spinner size={22} />
        )}
      </div>
    );
  }

  const { tenant, users, counts } = data;
  const tiles: { label: string; value: number }[] = [
    { label: "Certificates", value: counts.certificates },
    { label: "Offer letters", value: counts.offerLetters },
    { label: "Applications", value: counts.applications },
    { label: "Programs", value: counts.programs },
    { label: "Users", value: counts.users },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-[12px] bg-slate-50 px-3 py-2.5 ring-1 ring-inset ring-slate-200/70">
            <div className="text-[18px] font-semibold tabular-nums tracking-tight text-slate-900">{t.value.toLocaleString("en-IN")}</div>
            <div className="truncate text-[11.5px] text-slate-500">{t.label}</div>
          </div>
        ))}
      </div>
      <p className="-mt-3 text-xs text-slate-500">Created {formatDate(tenant.createdAt)}</p>

      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        className="w-full sm:w-auto"
        options={[
          { value: "profile", label: "Profile" },
          { value: "branding", label: "Branding" },
          { value: "users", label: "Users", count: users.length },
        ]}
      />

      {tab === "profile" && <ProfileTab key={`p${version}`} tenant={tenant} tenantId={id} onSaved={saved} />}
      {tab === "branding" && <BrandingTab key={`b${version}`} tenant={tenant} tenantId={id} onSaved={saved} />}
      {tab === "users" && <UsersTab tenantId={id} users={users} onSaved={saved} />}
    </div>
  );
}

/* ------------------------------ Profile ------------------------------ */

type ProfileForm = Pick<TenantDetail, "name" | "code" | "slug" | "email" | "phone" | "website" | "address" | "certificatePrefix">;
const PROFILE_KEYS: (keyof ProfileForm)[] = ["name", "code", "slug", "email", "phone", "website", "address", "certificatePrefix"];

function ProfileTab({ tenant, tenantId, onSaved }: { tenant: TenantDetail; tenantId: string; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const initial = useMemo<ProfileForm>(
    () => Object.fromEntries(PROFILE_KEYS.map((k) => [k, tenant[k] || ""])) as ProfileForm,
    [tenant]
  );
  const [form, setForm] = useState<ProfileForm>(initial);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof ProfileForm, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const changed = PROFILE_KEYS.filter((k) => form[k].trim() !== initial[k]);
  const problems: Partial<Record<keyof ProfileForm, string>> = {};
  if (!form.name.trim()) problems.name = "Name is required";
  if (form.code.length < 2) problems.code = "Use 2–12 letters or numbers";
  if (!toSlug(form.slug)) problems.slug = "Public link handle is required";
  if (!isEmail(form.email)) problems.email = "Enter a valid email address";
  if (form.certificatePrefix.length < 2) problems.certificatePrefix = "Use 2–12 letters or numbers";
  const invalid = Object.keys(problems).length > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changed.length || invalid) return;
    setSaving(true);
    try {
      await api(`/api/super-admin/tenants/${tenantId}`, {
        method: "PATCH",
        body: Object.fromEntries(changed.map((k) => [k, form[k].trim()])),
      });
      toast.success("Profile updated");
      await onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save changes");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <Field label="Institute name" required htmlFor="tp-name" error={problems.name}>
        <Input id="tp-name" value={form.name} maxLength={160} invalid={!!problems.name} className="max-sm:h-11" onChange={(e) => set("name", e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Short code" required htmlFor="tp-code" error={problems.code}>
          <Input
            id="tp-code"
            value={form.code}
            maxLength={12}
            invalid={!!problems.code}
            className="font-mono uppercase max-sm:h-11"
            onChange={(e) => set("code", toCode(e.target.value))}
          />
        </Field>
        <Field label="Certificate prefix" required htmlFor="tp-prefix" error={problems.certificatePrefix}>
          <Input
            id="tp-prefix"
            value={form.certificatePrefix}
            maxLength={12}
            invalid={!!problems.certificatePrefix}
            className="font-mono uppercase max-sm:h-11"
            onChange={(e) => set("certificatePrefix", toCode(e.target.value))}
          />
        </Field>
        <Field
          label="Public link handle"
          required
          htmlFor="tp-slug"
          error={problems.slug}
          hint={`${appOrigin()}/apply/${toSlug(form.slug) || "…"}`}
          className="sm:col-span-2"
        >
          <Input
            id="tp-slug"
            value={form.slug}
            maxLength={60}
            invalid={!!problems.slug}
            className="max-sm:h-11"
            onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"))}
          />
        </Field>
        <Field label="Institution email" required htmlFor="tp-email" error={problems.email}>
          <Input
            id="tp-email"
            type="email"
            inputMode="email"
            value={form.email}
            invalid={!!problems.email}
            className="max-sm:h-11"
            onChange={(e) => set("email", e.target.value)}
          />
        </Field>
        <Field label="Phone" htmlFor="tp-phone">
          <Input id="tp-phone" type="tel" value={form.phone} maxLength={40} className="max-sm:h-11" onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="Website" htmlFor="tp-website" className="sm:col-span-2">
          <Input id="tp-website" inputMode="url" value={form.website} maxLength={500} className="max-sm:h-11" onChange={(e) => set("website", e.target.value)} />
        </Field>
        <Field label="Address" htmlFor="tp-address" className="sm:col-span-2">
          <Textarea id="tp-address" rows={2} value={form.address} maxLength={300} className="min-h-[64px]" onChange={(e) => set("address", e.target.value)} />
        </Field>
      </div>
      {form.slug.trim() !== initial.slug && initial.slug && (
        <p className="rounded-[10px] bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-inset ring-amber-200/70">
          Changing the handle breaks links already shared for /apply/{initial.slug}.
        </p>
      )}
      <SaveBar dirty={changed.length > 0} saving={saving} disabled={invalid} onReset={() => setForm(initial)} />
    </form>
  );
}

/* ------------------------------ Branding ----------------------------- */

function BrandingTab({ tenant, tenantId, onSaved }: { tenant: TenantDetail; tenantId: string; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const initial = useMemo(
    () => ({
      logoUrl: tenant.branding.logoUrl || "",
      primaryColor: tenant.branding.primaryColor || DEFAULT_PRIMARY,
      accentColor: tenant.branding.accentColor || DEFAULT_ACCENT,
      tagline: tenant.branding.tagline || "",
    }),
    [tenant]
  );
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof initial, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const changed = (Object.keys(initial) as (keyof typeof initial)[]).filter((k) => form[k] !== initial[k]);
  const invalid = !isHex(form.primaryColor) || !isHex(form.accentColor);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changed.length || invalid) return;
    setSaving(true);
    try {
      await api(`/api/super-admin/tenants/${tenantId}`, {
        method: "PATCH",
        body: { branding: Object.fromEntries(changed.map((k) => [k, k === "tagline" ? form[k].trim() : form[k]])) },
      });
      toast.success("Branding updated");
      await onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save branding");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="space-y-5">
      <BrandPreview name={tenant.name} tagline={form.tagline} logoUrl={form.logoUrl} primary={form.primaryColor} accent={form.accentColor} />
      <LogoPicker name={tenant.name} logoUrl={form.logoUrl} color={isHex(form.primaryColor) ? form.primaryColor : DEFAULT_PRIMARY} onChange={(v) => set("logoUrl", v)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <ColorField id="tb-primary" label="Primary colour" value={form.primaryColor} fallback={DEFAULT_PRIMARY} onChange={(v) => set("primaryColor", v)} />
        <ColorField id="tb-accent" label="Accent colour" value={form.accentColor} fallback={DEFAULT_ACCENT} onChange={(v) => set("accentColor", v)} />
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="-mt-2 max-sm:h-11"
        icon={<RotateCcw size={13} />}
        onClick={() => setForm((f) => ({ ...f, primaryColor: DEFAULT_PRIMARY, accentColor: DEFAULT_ACCENT }))}
      >
        Use Onqeva colours
      </Button>
      <Field label="Tagline" htmlFor="tb-tagline">
        <Input id="tb-tagline" value={form.tagline} maxLength={160} className="max-sm:h-11" onChange={(e) => set("tagline", e.target.value)} />
      </Field>
      <SaveBar dirty={changed.length > 0} saving={saving} disabled={invalid} onReset={() => setForm(initial)} />
    </form>
  );
}

function SaveBar({ dirty, saving, disabled, onReset }: { dirty: boolean; saving: boolean; disabled?: boolean; onReset: () => void }) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-end">
      {dirty && (
        <Button variant="ghost" className="max-sm:h-11" onClick={onReset} disabled={saving}>
          Discard changes
        </Button>
      )}
      <Button type="submit" className="max-sm:h-11" loading={saving} disabled={!dirty || disabled}>
        Save changes
      </Button>
    </div>
  );
}

/* ------------------------------- Users ------------------------------- */

function UsersTab({ tenantId, users, onSaved }: { tenantId: string; users: TenantUser[]; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [resetFor, setResetFor] = useState<TenantUser | null>(null);
  const [statusFor, setStatusFor] = useState<TenantUser | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [adding, setAdding] = useState(false);

  const toggleStatus = async () => {
    if (!statusFor) return;
    const next: TenantStatus = statusFor.status === "active" ? "suspended" : "active";
    setStatusBusy(true);
    try {
      await api(`/api/super-admin/tenants/${tenantId}`, { method: "PATCH", body: { userStatus: { userId: statusFor._id, status: next } } });
      toast.success(next === "active" ? `${statusFor.name} can sign in again` : `${statusFor.name} is suspended`);
      setStatusFor(null);
      await onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update the user");
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-slate-500">Admins manage settings and team; staff issue documents and review applications.</p>
        <Button size="sm" variant="subtle" className="shrink-0 max-sm:h-11" icon={<UserPlus size={14} />} onClick={() => setAdding(true)}>
          Add user
        </Button>
      </div>

      {users.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">No users yet.</div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-[12px] border border-slate-200/80">
          {users.map((u) => (
            <li key={u._id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={cn(
                    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold",
                    u.status === "active" ? "bg-slate-900 text-white" : "bg-slate-200 text-slate-500"
                  )}
                >
                  {(u.name || u.email).slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={cn("truncate text-[14px] font-medium", u.status === "active" ? "text-slate-900" : "text-slate-500")}>{u.name}</span>
                    <Badge tone={u.role === "admin" ? "sky" : u.role === "super_admin" ? "violet" : "slate"}>
                      {u.role === "super_admin" ? "Super admin" : u.role === "admin" ? "Admin" : "Staff"}
                    </Badge>
                    {u.status !== "active" && (
                      <Badge tone="rose" dot>
                        Suspended
                      </Badge>
                    )}
                  </div>
                  <div className="truncate text-[12.5px] text-slate-500">{u.email}</div>
                </div>
              </div>
              {u.role !== "super_admin" && (
                <div className="flex gap-2 pl-12 sm:pl-0">
                  <Button variant="secondary" size="sm" className="max-sm:h-11 max-sm:flex-1" icon={<KeyRound size={13} />} onClick={() => setResetFor(u)}>
                    Reset password
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={cn("max-sm:h-11 max-sm:flex-1", u.status === "active" && "text-rose-600 hover:bg-rose-50 hover:text-rose-700")}
                    onClick={() => setStatusFor(u)}
                  >
                    {u.status === "active" ? "Suspend" : "Activate"}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ResetPasswordModal tenantId={tenantId} user={resetFor} onClose={() => setResetFor(null)} />
      <AddUserModal open={adding} tenantId={tenantId} onClose={() => setAdding(false)} onAdded={onSaved} />
      <ConfirmDialog
        open={!!statusFor}
        title={statusFor?.status === "active" ? `Suspend ${statusFor?.name}?` : `Activate ${statusFor?.name}?`}
        message={
          statusFor?.status === "active"
            ? "They won't be able to sign in until you activate them again. Their work stays intact."
            : "They'll be able to sign in with their existing password."
        }
        confirmLabel={statusFor?.status === "active" ? "Suspend" : "Activate"}
        tone={statusFor?.status === "active" ? "danger" : "primary"}
        loading={statusBusy}
        onConfirm={toggleStatus}
        onClose={() => !statusBusy && setStatusFor(null)}
      />
    </div>
  );
}

function CredentialsCard({ email, password }: { email: string; password: string }) {
  return (
    <div className="space-y-3">
      <dl className="divide-y divide-slate-100 rounded-[12px] border border-slate-200/80">
        {[
          { label: "Email", value: email, mono: false },
          { label: "Password", value: password, mono: true },
        ].map((r) => (
          <div key={r.label} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <dt className="text-[12px] font-medium text-slate-500">{r.label}</dt>
              <dd className={cn("mt-0.5 break-all text-[14px] text-slate-900", r.mono && "font-mono")}>{r.value}</dd>
            </div>
            <CopyButton value={r.value} className="max-sm:h-11" />
          </div>
        ))}
      </dl>
      <p className="text-xs text-slate-500">This password won&apos;t be shown again. Share it privately.</p>
    </div>
  );
}

function ResetPasswordModal({ tenantId, user, onClose }: { tenantId: string; user: TenantUser | null; onClose: () => void }) {
  return user ? <ResetPasswordInner key={user._id} tenantId={tenantId} user={user} onClose={onClose} /> : null;
}

function ResetPasswordInner({ tenantId, user, onClose }: { tenantId: string; user: TenantUser; onClose: () => void }) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    setSaving(true);
    try {
      await api(`/api/super-admin/tenants/${tenantId}`, { method: "PATCH", body: { resetPassword: { userId: user._id, password } } });
      toast.success(`Password reset for ${user.name}`);
      setDone(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't reset the password");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      size="sm"
      title={done ? "Password updated" : `Reset password`}
      description={done ? undefined : `Set a new password for ${user.name}. They'll use it next time they sign in.`}
      footer={
        done ? (
          <Button className="max-sm:h-11" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" className="max-sm:h-11" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="reset-pw-form" className="max-sm:h-11" loading={saving}>
              Reset password
            </Button>
          </>
        )
      }
    >
      {done ? (
        <CredentialsCard email={user.email} password={password} />
      ) : (
        <form id="reset-pw-form" onSubmit={submit} noValidate>
          <Field label="New password" htmlFor="reset-pw" error={error} hint="At least 8 characters with letters and numbers.">
            <PasswordInput
              id="reset-pw"
              value={password}
              invalid={!!error}
              onChange={(v) => {
                setPassword(v);
                setError("");
              }}
              onGenerate={() => {
                setPassword(generatePassword());
                setError("");
              }}
            />
          </Field>
        </form>
      )}
    </Modal>
  );
}

function AddUserModal({ open, tenantId, onClose, onAdded }: { open: boolean; tenantId: string; onClose: () => void; onAdded: () => Promise<void> }) {
  return open ? <AddUserInner tenantId={tenantId} onClose={onClose} onAdded={onAdded} /> : null;
}

function AddUserInner({ tenantId, onClose, onAdded }: { tenantId: string; onClose: () => void; onAdded: () => Promise<void> }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: "", email: "", role: "staff" as "admin" | "staff", password: "" });
  const [errors, setErrors] = useState<Partial<Record<"name" | "email" | "password", string>>>({});
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!form.name.trim()) errs.name = "Enter their name";
    if (!isEmail(form.email)) errs.email = "Enter a valid email address";
    const pw = passwordProblem(form.password);
    if (pw) errs.password = pw;
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await api(`/api/super-admin/tenants/${tenantId}`, {
        method: "PATCH",
        body: { addUser: { name: form.name.trim(), email: form.email.trim(), password: form.password, role: form.role } },
      });
      toast.success(`${form.name.trim()} added`);
      setDone(true);
      await onAdded();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't add the user");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      size="md"
      title={done ? "User added" : "Add user"}
      description={done ? `${form.name.trim()} can now sign in.` : "Create a sign-in for someone at this institute."}
      footer={
        done ? (
          <Button className="max-sm:h-11" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" className="max-sm:h-11" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="add-user-form" className="max-sm:h-11" loading={saving}>
              Add user
            </Button>
          </>
        )
      }
    >
      {done ? (
        <CredentialsCard email={form.email.trim().toLowerCase()} password={form.password} />
      ) : (
        <form id="add-user-form" onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required htmlFor="au-name" error={errors.name}>
              <Input
                id="au-name"
                autoFocus
                value={form.name}
                maxLength={120}
                invalid={!!errors.name}
                className="max-sm:h-11"
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </Field>
            <Field label="Role" htmlFor="au-role">
              <Select
                id="au-role"
                value={form.role}
                className="max-sm:h-11"
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value === "admin" ? "admin" : "staff" }))}
              >
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </Select>
            </Field>
          </div>
          <Field label="Email" required htmlFor="au-email" error={errors.email}>
            <Input
              id="au-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              value={form.email}
              invalid={!!errors.email}
              className="max-sm:h-11"
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </Field>
          <Field label="Password" required htmlFor="au-password" error={errors.password} hint="At least 8 characters with letters and numbers.">
            <PasswordInput
              id="au-password"
              value={form.password}
              invalid={!!errors.password}
              onChange={(v) => setForm((f) => ({ ...f, password: v }))}
              onGenerate={() => setForm((f) => ({ ...f, password: generatePassword() }))}
            />
          </Field>
        </form>
      )}
    </Modal>
  );
}

