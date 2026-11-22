"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Eye, Lock, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Drawer, Field, Input, Select, Switch, Textarea } from "@/components/ui/kit";
import { useToast } from "@/components/ui/toast";
import {
  FIELD_PRESETS,
  FIELD_TYPES,
  PROGRAM_TYPES,
  REQUIRED_KEYS,
  RESERVED_KEYS,
  fieldKeyFromLabel,
  type FormField,
  type FormFieldType,
} from "@/lib/program-form";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Shared types (shape of GET /api/programs)                           */
/* ------------------------------------------------------------------ */

export interface SetupRef {
  _id: string;
  name: string;
  kind?: "certificate" | "offer_letter";
}

export type ProgramCounts = { total: number } & Record<string, number | undefined>;

export interface ProgramRow {
  _id: string;
  name: string;
  slug: string;
  type: string;
  description?: string;
  duration?: string;
  successMessage?: string;
  defaults?: Record<string, string>;
  formFields?: FormField[];
  offerSetupId?: string | null;
  certificateSetupId?: string | null;
  autoOfferLetter?: boolean;
  acceptingApplications?: boolean;
  status: "active" | "archived";
  createdAt?: string;
  counts: ProgramCounts;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const KEY_RE = /^[a-z][a-z0-9_]{0,39}$/;
const MAX_FIELDS = 40;
const MAX_DEFAULTS = 30;
const REQUIRED = new Set<string>(REQUIRED_KEYS);

/** Mirrors the server's slugify so the link preview matches what gets saved. */
export function slugifyLink(input: string): string {
  return String(input || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function cleanKey(v: string) {
  return v.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 40);
}

let uidSeq = 0;
const uid = () => `f${Date.now().toString(36)}${(uidSeq++).toString(36)}`;

interface DraftField {
  uid: string;
  key: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  placeholder: string;
  helpText: string;
  optionsText: string;
  /** Key was set explicitly (preset, saved field or typed); stop deriving it from the label. */
  keyLocked: boolean;
}

interface DraftDefault {
  uid: string;
  key: string;
  value: string;
}

interface Draft {
  name: string;
  type: string;
  slug: string;
  duration: string;
  description: string;
  successMessage: string;
  offerSetupId: string;
  certificateSetupId: string;
  autoOfferLetter: boolean;
  acceptingApplications: boolean;
  fields: DraftField[];
  defaults: DraftDefault[];
}

function toDraftField(f: FormField, keyLocked = true): DraftField {
  return {
    uid: uid(),
    key: f.key,
    label: f.label,
    type: f.type,
    required: REQUIRED.has(f.key) ? true : Boolean(f.required),
    placeholder: f.placeholder || "",
    helpText: f.helpText || "",
    optionsText: (f.options || []).join("\n"),
    keyLocked,
  };
}

function initialDraft(program: ProgramRow | null): Draft {
  if (!program) {
    return {
      name: "",
      type: "internship",
      slug: "",
      duration: "",
      description: "",
      successMessage: "",
      offerSetupId: "",
      certificateSetupId: "",
      autoOfferLetter: true,
      acceptingApplications: true,
      fields: FIELD_PRESETS.slice(0, 4).map((f) => toDraftField(f)),
      defaults: [],
    };
  }
  const fields = (program.formFields?.length ? program.formFields : FIELD_PRESETS.slice(0, 2)).map((f) => toDraftField(f));
  return {
    name: program.name || "",
    type: program.type || "internship",
    slug: program.slug || "",
    duration: program.duration || "",
    description: program.description || "",
    successMessage: program.successMessage || "",
    offerSetupId: program.offerSetupId ? String(program.offerSetupId) : "",
    certificateSetupId: program.certificateSetupId ? String(program.certificateSetupId) : "",
    autoOfferLetter: program.autoOfferLetter !== false,
    acceptingApplications: program.acceptingApplications !== false,
    fields,
    defaults: Object.entries(program.defaults || {}).map(([key, value]) => ({ uid: uid(), key, value: String(value ?? "") })),
  };
}

function optionsOf(f: DraftField) {
  return f.optionsText
    .split(/\n/)
    .map((o) => o.trim())
    .filter(Boolean);
}

/** Client-side copy of the server rules so problems show inline before saving. */
function fieldErrors(fields: DraftField[]): Record<string, string> {
  const errors: Record<string, string> = {};
  const seen = new Map<string, string>();
  for (const f of fields) {
    if (!f.label.trim()) errors[f.uid] = "Add a label";
    else if (!KEY_RE.test(f.key)) errors[f.uid] = "Key must start with a letter and use a–z, 0–9 or _";
    else if (RESERVED_KEYS.has(f.key)) errors[f.uid] = `"${f.key}" is filled in automatically — use a different key`;
    else if (seen.has(f.key)) errors[f.uid] = `Same key as "${seen.get(f.key)}"`;
    else if (f.type === "select" && optionsOf(f).length === 0) errors[f.uid] = "Add at least one option";
    if (f.key) seen.set(f.key, f.label || f.key);
  }
  return errors;
}

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */

export function ProgramEditor({
  open,
  program,
  setups,
  tenantSlug,
  origin,
  readOnly,
  onClose,
  onSaved,
}: {
  open: boolean;
  program: ProgramRow | null;
  setups: SetupRef[];
  tenantSlug: string;
  origin: string;
  readOnly?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => initialDraft(program));
  const [openField, setOpenField] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const offerSetups = useMemo(() => setups.filter((s) => s.kind === "offer_letter"), [setups]);
  const certSetups = useMemo(() => setups.filter((s) => (s.kind || "certificate") === "certificate"), [setups]);
  const errors = useMemo(() => fieldErrors(draft.fields), [draft.fields]);
  const usedKeys = useMemo(() => new Set(draft.fields.map((f) => f.key)), [draft.fields]);
  const availablePresets = FIELD_PRESETS.filter((p) => !usedKeys.has(p.key));

  const linkSlug = slugifyLink(draft.slug || draft.name) || "program";
  const publicLink = `${origin}/apply/${tenantSlug || "your-institute"}/${linkSlug}`;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const updateField = (id: string, patch: Partial<DraftField>) =>
    setDraft((d) => ({
      ...d,
      fields: d.fields.map((f) => {
        if (f.uid !== id) return f;
        const next = { ...f, ...patch };
        if (patch.label !== undefined && !f.keyLocked && !REQUIRED.has(f.key)) next.key = fieldKeyFromLabel(patch.label);
        return next;
      }),
    }));

  const moveField = (index: number, dir: -1 | 1) =>
    setDraft((d) => {
      const target = index + dir;
      if (target < 0 || target >= d.fields.length) return d;
      const fields = [...d.fields];
      [fields[index], fields[target]] = [fields[target], fields[index]];
      return { ...d, fields };
    });

  const removeField = (id: string) => setDraft((d) => ({ ...d, fields: d.fields.filter((f) => f.uid !== id) }));

  const addField = (preset?: FormField) => {
    if (draft.fields.length >= MAX_FIELDS) {
      toast.error(`A form can have at most ${MAX_FIELDS} fields`);
      return;
    }
    const field = preset
      ? toDraftField(preset)
      : toDraftField({ key: "", label: "", type: "text", required: false }, false);
    setDraft((d) => ({ ...d, fields: [...d.fields, field] }));
    setOpenField(preset ? null : field.uid);
  };

  const updateDefault = (id: string, patch: Partial<DraftDefault>) =>
    setDraft((d) => ({ ...d, defaults: d.defaults.map((x) => (x.uid === id ? { ...x, ...patch } : x)) }));

  const save = async () => {
    if (readOnly) return;
    if (!draft.name.trim()) {
      setShowErrors(true);
      toast.error("Give the program a name");
      return;
    }
    const firstError = draft.fields.find((f) => errors[f.uid]);
    if (firstError) {
      setShowErrors(true);
      setOpenField(firstError.uid);
      toast.error(`${firstError.label || "A field"}: ${errors[firstError.uid]}`);
      return;
    }

    const defaults: Record<string, string> = {};
    for (const d of draft.defaults) {
      const key = cleanKey(d.key.trim());
      if (/^[a-z]/.test(key) && d.value.trim()) defaults[key] = d.value.trim();
    }

    const body: Record<string, unknown> = {
      name: draft.name.trim(),
      type: draft.type,
      duration: draft.duration,
      description: draft.description,
      successMessage: draft.successMessage,
      offerSetupId: draft.offerSetupId || null,
      certificateSetupId: draft.certificateSetupId || null,
      autoOfferLetter: draft.autoOfferLetter,
      acceptingApplications: draft.acceptingApplications,
      formFields: draft.fields.map((f) => ({
        key: f.key,
        label: f.label.trim(),
        type: f.type,
        required: f.required,
        placeholder: f.placeholder.trim() || undefined,
        helpText: f.helpText.trim() || undefined,
        options: f.type === "select" ? optionsOf(f) : undefined,
      })),
      defaults,
    };
    const slug = slugifyLink(draft.slug);
    if (program) {
      if (slug && slug !== program.slug) body.slug = slug;
    } else if (slug) {
      body.slug = slug;
    }

    setSaving(true);
    try {
      const res = await fetch(program ? `/api/programs/${program._id}` : "/api/programs", {
        method: program ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        toast.error(data.error || "Could not save the program");
        return;
      }
      toast.success(program ? "Program saved" : "Program created — share the link to start collecting applications");
      onSaved();
    } catch {
      toast.error("Network error — check your connection and try again");
    } finally {
      setSaving(false);
    }
  };

  const title = readOnly ? draft.name || "Program" : program ? "Edit program" : "New program";

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      subtitle={
        <span className="block truncate font-mono text-[12px] text-slate-500" title={publicLink}>
          {publicLink.replace(/^https?:\/\//, "")}
        </span>
      }
      width="max-w-6xl"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving} className="max-sm:h-11">
            {readOnly ? "Close" : "Cancel"}
          </Button>
          {!readOnly && (
            <Button onClick={save} loading={saving} className="max-sm:h-11">
              {program ? "Save changes" : "Create program"}
            </Button>
          )}
        </div>
      }
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <fieldset disabled={readOnly || saving} className="min-w-0 space-y-10">
          {readOnly && (
            <div className="flex items-center gap-2 rounded-[12px] bg-slate-50 px-4 py-3 text-[13px] text-slate-600 ring-1 ring-inset ring-slate-200/80">
              <Lock size={14} className="shrink-0 text-slate-400" />
              Only admins can change programs. You can view the setup and share the link.
            </div>
          )}

          {/* 1. Basics */}
          <Section number={1} title="Basics" description="What students see at the top of the application form.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Program name"
                required
                htmlFor="pg-name"
                className="sm:col-span-2"
                error={showErrors && !draft.name.trim() ? "Program name is required" : undefined}
              >
                <Input
                  id="pg-name"
                  value={draft.name}
                  maxLength={120}
                  placeholder="e.g. Summer Web Development Internship"
                  invalid={showErrors && !draft.name.trim()}
                  onChange={(e) => set("name", e.target.value)}
                  autoFocus={!program && !readOnly}
                />
              </Field>
              <Field label="Type" htmlFor="pg-type">
                <Select id="pg-type" value={draft.type} onChange={(e) => set("type", e.target.value)}>
                  {PROGRAM_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Duration" htmlFor="pg-duration" hint="Shown on the form and available to documents.">
                <Input
                  id="pg-duration"
                  value={draft.duration}
                  maxLength={80}
                  placeholder="e.g. 8 weeks"
                  onChange={(e) => set("duration", e.target.value)}
                />
              </Field>
              <Field
                label="Link name"
                htmlFor="pg-slug"
                className="sm:col-span-2"
                hint={
                  draft.slug
                    ? `Students will open …/apply/${tenantSlug || "your-institute"}/${linkSlug}`
                    : "Optional. Made from the program name if left empty."
                }
              >
                <Input
                  id="pg-slug"
                  value={draft.slug}
                  maxLength={60}
                  placeholder={slugifyLink(draft.name) || "summer-internship"}
                  onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                  onBlur={() => set("slug", slugifyLink(draft.slug))}
                  className="font-mono text-[13px]"
                />
              </Field>
              <Field label="Description" htmlFor="pg-desc" className="sm:col-span-2">
                <Textarea
                  id="pg-desc"
                  value={draft.description}
                  maxLength={2000}
                  rows={3}
                  placeholder="What the program covers, who should apply, and anything students need to know."
                  onChange={(e) => set("description", e.target.value)}
                />
              </Field>
              <Field
                label="Message after submitting"
                htmlFor="pg-success"
                className="sm:col-span-2"
                hint="Shown once a student submits. Leave empty for a standard thank-you."
              >
                <Textarea
                  id="pg-success"
                  value={draft.successMessage}
                  maxLength={600}
                  rows={2}
                  className="min-h-[64px]"
                  placeholder="Thanks for applying! We'll email you your offer letter shortly."
                  onChange={(e) => set("successMessage", e.target.value)}
                />
              </Field>
            </div>
          </Section>

          {/* 2. Documents */}
          <Section number={2} title="Documents" description="Designs used for this program's offer letters and certificates.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Offer letter design"
                htmlFor="pg-offer"
                hint={offerSetups.length === 0 ? "No offer letter setups yet — create one in Setups." : undefined}
              >
                <Select id="pg-offer" value={draft.offerSetupId} onChange={(e) => set("offerSetupId", e.target.value)}>
                  <option value="">None</option>
                  {offerSetups.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Certificate design"
                htmlFor="pg-cert"
                hint={certSetups.length === 0 ? "No certificate setups yet — create one in Setups." : undefined}
              >
                <Select
                  id="pg-cert"
                  value={draft.certificateSetupId}
                  onChange={(e) => set("certificateSetupId", e.target.value)}
                >
                  <option value="">None</option>
                  {certSetups.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="mt-5 divide-y divide-slate-100 rounded-[12px] ring-1 ring-inset ring-slate-200/80">
              <div className="px-4 py-3.5">
                <Switch
                  checked={draft.autoOfferLetter}
                  onChange={(v) => set("autoOfferLetter", v)}
                  label="Send offer letter automatically on submission"
                  description={
                    draft.autoOfferLetter && !draft.offerSetupId
                      ? "Choose an offer letter design above, otherwise nothing is sent."
                      : "Students get their offer letter as soon as they apply."
                  }
                />
              </div>
              <div className="px-4 py-3.5">
                <Switch
                  checked={draft.acceptingApplications}
                  onChange={(v) => set("acceptingApplications", v)}
                  label="Accepting applications"
                  description="Turn off to close the form without deleting the program."
                />
              </div>
            </div>
          </Section>

          {/* 3. Form builder */}
          <Section
            number={3}
            title="Application form"
            description="The questions students answer. Name and email are always included."
            aside={<span className="text-xs tabular-nums text-slate-400">{draft.fields.length}/{MAX_FIELDS}</span>}
          >
            <ol className="space-y-2">
              {draft.fields.map((f, i) => (
                <FieldRow
                  key={f.uid}
                  field={f}
                  index={i}
                  count={draft.fields.length}
                  expanded={openField === f.uid}
                  error={showErrors || f.label ? errors[f.uid] : undefined}
                  readOnly={readOnly}
                  onToggle={() => setOpenField((cur) => (cur === f.uid ? null : f.uid))}
                  onChange={(patch) => updateField(f.uid, patch)}
                  onMove={(dir) => moveField(i, dir)}
                  onRemove={() => removeField(f.uid)}
                />
              ))}
            </ol>

            {!readOnly && (
              <div className="mt-4 space-y-3">
                {availablePresets.length > 0 && (
                  <div>
                    <div className="mb-2 text-xs font-medium text-slate-500">Quick add</div>
                    <div className="flex flex-wrap gap-2">
                      {availablePresets.map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => addField(p)}
                          className="inline-flex h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-[13px] font-medium text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 sm:h-8 sm:px-3 sm:text-xs"
                        >
                          <Plus size={13} />
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <Button variant="secondary" icon={<Plus size={16} />} onClick={() => addField()} className="w-full sm:w-auto max-sm:h-11">
                  Add custom question
                </Button>
              </div>
            )}
          </Section>

          {/* 4. Defaults */}
          <Section
            number={4}
            title="Program details for documents"
            description="Values merged into every offer letter and certificate of this program, e.g. domain or mentor_name."
            aside={<span className="text-xs tabular-nums text-slate-400">{draft.defaults.length}/{MAX_DEFAULTS}</span>}
          >
            {draft.defaults.length > 0 ? (
              <div className="space-y-2">
                <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,3fr)_44px] gap-2 px-1 text-xs font-medium text-slate-500 sm:grid">
                  <span>Key</span>
                  <span>Value</span>
                  <span />
                </div>
                {draft.defaults.map((d) => {
                  const cleaned = cleanKey(d.key.trim());
                  const bad = d.key.trim() !== "" && !/^[a-z]/.test(cleaned);
                  return (
                    <div
                      key={d.uid}
                      className="grid grid-cols-[minmax(0,1fr)_44px] gap-2 rounded-[12px] bg-slate-50/70 p-2 ring-1 ring-inset ring-slate-200/70 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_44px] sm:bg-transparent sm:p-0 sm:ring-0"
                    >
                      <Input
                        aria-label="Key"
                        value={d.key}
                        maxLength={40}
                        placeholder="mentor_name"
                        invalid={bad}
                        className="font-mono text-[13px] max-sm:h-11"
                        onChange={(e) => updateDefault(d.uid, { key: cleanKey(e.target.value) })}
                      />
                      <IconButton
                        label="Remove"
                        className="sm:order-last"
                        onClick={() => setDraft((x) => ({ ...x, defaults: x.defaults.filter((y) => y.uid !== d.uid) }))}
                      >
                        <Trash2 size={16} />
                      </IconButton>
                      <Input
                        aria-label="Value"
                        value={d.value}
                        maxLength={300}
                        placeholder="Value"
                        className="col-span-2 sm:col-span-1 max-sm:h-11"
                        onChange={(e) => updateDefault(d.uid, { value: e.target.value })}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-[12px] border border-dashed border-slate-200 px-4 py-5 text-center text-[13px] text-slate-500">
                No program details yet.
              </p>
            )}
            {!readOnly && (
              <Button
                variant="ghost"
                icon={<Plus size={16} />}
                className="mt-3 max-sm:h-11"
                disabled={draft.defaults.length >= MAX_DEFAULTS}
                onClick={() => setDraft((d) => ({ ...d, defaults: [...d.defaults, { uid: uid(), key: "", value: "" }] }))}
              >
                Add detail
              </Button>
            )}
          </Section>
        </fieldset>

        {/* Live preview (wide screens) */}
        <aside className="hidden lg:block">
          <div className="sticky top-0">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Eye size={14} /> Live preview
            </div>
            <FormPreview draft={draft} />
          </div>
        </aside>
      </div>
    </Drawer>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function Section({
  number,
  title,
  description,
  aside,
  children,
}: {
  number: number;
  title: string;
  description?: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-50 text-[12px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200/70">
            {number}
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold tracking-tight text-slate-900">{title}</h3>
            {description && <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{description}</p>}
          </div>
        </div>
        {aside && <div className="shrink-0 pt-1">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

function IconButton({
  label,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-30 sm:h-9 sm:w-9",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

function FieldRow({
  field,
  index,
  count,
  expanded,
  error,
  readOnly,
  onToggle,
  onChange,
  onMove,
  onRemove,
}: {
  field: DraftField;
  index: number;
  count: number;
  expanded: boolean;
  error?: string;
  readOnly?: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<DraftField>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const isRequiredKey = REQUIRED.has(field.key);
  const typeLabel = FIELD_TYPES.find((t) => t.value === field.type)?.label || field.type;
  const id = `fld-${field.uid}`;

  return (
    <li
      className={cn(
        "rounded-[12px] bg-white ring-1 ring-inset transition-shadow",
        error ? "ring-rose-300" : expanded ? "ring-sky-300 shadow-sm" : "ring-slate-200/80"
      )}
    >
      <div className="flex items-center gap-1 py-1 pl-3 pr-1">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={id}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left sm:min-h-10"
        >
          <span className="w-5 shrink-0 text-right text-xs tabular-nums text-slate-400">{index + 1}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className={cn("truncate text-sm font-medium", field.label ? "text-slate-900" : "text-slate-400")}>
                {field.label || "Untitled question"}
              </span>
              {field.required && <span className="text-rose-500">*</span>}
              {isRequiredKey && <Lock size={12} className="shrink-0 text-slate-400" aria-label="Always included" />}
            </span>
            <span className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
              <span>{typeLabel}</span>
              {field.key && <span className="truncate font-mono text-[11px] text-slate-400">{field.key}</span>}
            </span>
            {error && <span className="mt-0.5 block text-xs font-medium text-rose-600">{error}</span>}
          </span>
          <ChevronDown size={16} className={cn("shrink-0 text-slate-400 transition-transform", expanded && "rotate-180")} />
        </button>
        {!readOnly && (
          <div className="flex shrink-0 items-center">
            <IconButton label="Move up" disabled={index === 0} onClick={() => onMove(-1)} className="max-sm:hidden">
              <ArrowUp size={16} />
            </IconButton>
            <IconButton label="Move down" disabled={index === count - 1} onClick={() => onMove(1)} className="max-sm:hidden">
              <ArrowDown size={16} />
            </IconButton>
            {!isRequiredKey && (
              <IconButton label="Remove question" onClick={onRemove} className="hover:bg-rose-50 hover:text-rose-600">
                <Trash2 size={16} />
              </IconButton>
            )}
          </div>
        )}
      </div>

      {expanded && (
        <div id={id} className="space-y-4 border-t border-slate-100 px-4 pb-4 pt-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
            <Field label="Question" htmlFor={`${id}-label`} required>
              <Input
                id={`${id}-label`}
                value={field.label}
                maxLength={120}
                placeholder="e.g. Year of study"
                autoFocus={!field.label}
                onChange={(e) => onChange({ label: e.target.value })}
              />
            </Field>
            <Field label="Answer type" htmlFor={`${id}-type`}>
              <Select
                id={`${id}-type`}
                value={field.type}
                disabled={isRequiredKey}
                onChange={(e) => onChange({ type: e.target.value as FormFieldType })}
              >
                {FIELD_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {field.type === "select" && (
            <Field label="Options" htmlFor={`${id}-opts`} hint="One option per line.">
              <Textarea
                id={`${id}-opts`}
                value={field.optionsText}
                rows={4}
                placeholder={"First year\nSecond year\nThird year"}
                onChange={(e) => onChange({ optionsText: e.target.value })}
              />
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Placeholder" htmlFor={`${id}-ph`}>
              <Input
                id={`${id}-ph`}
                value={field.placeholder}
                maxLength={160}
                onChange={(e) => onChange({ placeholder: e.target.value })}
              />
            </Field>
            <Field label="Help text" htmlFor={`${id}-help`}>
              <Input
                id={`${id}-help`}
                value={field.helpText}
                maxLength={300}
                onChange={(e) => onChange({ helpText: e.target.value })}
              />
            </Field>
          </div>

          <div className="grid items-end gap-4 sm:grid-cols-2">
            <Field
              label="Key"
              htmlFor={`${id}-key`}
              hint={isRequiredKey ? "Always included in every form." : "Use {{key}} in templates to print this answer."}
            >
              <Input
                id={`${id}-key`}
                value={field.key}
                maxLength={40}
                readOnly={isRequiredKey}
                className="font-mono text-[13px]"
                onChange={(e) => onChange({ key: cleanKey(e.target.value), keyLocked: true })}
              />
            </Field>
            <div className="rounded-[10px] px-3 py-2.5 ring-1 ring-inset ring-slate-200/80 sm:mb-[22px]">
              <Switch
                checked={field.required}
                disabled={isRequiredKey}
                onChange={(v) => onChange({ required: v })}
                label="Required"
              />
            </div>
          </div>

          {!readOnly && (
            <div className="flex gap-2 sm:hidden">
              <Button variant="secondary" className="h-11 flex-1" icon={<ArrowUp size={16} />} disabled={index === 0} onClick={() => onMove(-1)}>
                Up
              </Button>
              <Button
                variant="secondary"
                className="h-11 flex-1"
                icon={<ArrowDown size={16} />}
                disabled={index === count - 1}
                onClick={() => onMove(1)}
              >
                Down
              </Button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function FormPreview({ draft }: { draft: Draft }) {
  const typeLabel = PROGRAM_TYPES.find((t) => t.value === draft.type)?.label;
  const preview = "pointer-events-none select-none";
  return (
    <div className="overflow-hidden rounded-[18px] bg-slate-50 ring-1 ring-slate-200/80" aria-hidden>
      <div className="max-h-[calc(100vh-220px)] overflow-y-auto p-4">
        <div className="rounded-[14px] bg-white p-5 shadow-xs ring-1 ring-slate-200/70">
          <div className="flex flex-wrap items-center gap-1.5">
            {typeLabel && <Badge tone="sky">{typeLabel}</Badge>}
            {draft.duration && <Badge>{draft.duration}</Badge>}
            {!draft.acceptingApplications && <Badge tone="amber">Closed</Badge>}
          </div>
          <h4 className="mt-2 text-[17px] font-semibold leading-snug tracking-tight text-slate-900">
            {draft.name || "Program name"}
          </h4>
          {draft.description && (
            <p className="mt-1.5 line-clamp-4 whitespace-pre-line text-[12px] leading-relaxed text-slate-500">
              {draft.description}
            </p>
          )}
          <div className={cn("mt-5 space-y-3.5", preview)}>
            {draft.fields.map((f) => (
              <div key={f.uid} className="space-y-1">
                <div className="text-[12px] font-medium text-slate-700">
                  {f.label || <span className="text-slate-400">Untitled question</span>}
                  {f.required && <span className="ml-0.5 text-rose-500">*</span>}
                </div>
                {f.type === "textarea" ? (
                  <div className="h-14 rounded-[8px] border border-slate-200 px-2.5 py-1.5 text-[12px] text-slate-400">{f.placeholder}</div>
                ) : f.type === "select" ? (
                  <div className="flex h-8 items-center justify-between rounded-[8px] border border-slate-200 px-2.5 text-[12px] text-slate-400">
                    <span className="truncate">{optionsOf(f)[0] ? "Choose…" : "No options yet"}</span>
                    <ChevronDown size={12} />
                  </div>
                ) : (
                  <div className="flex h-8 items-center rounded-[8px] border border-slate-200 px-2.5 text-[12px] text-slate-400">
                    <span className="truncate">{f.placeholder || (f.type === "date" ? "dd / mm / yyyy" : "")}</span>
                  </div>
                )}
                {f.helpText && <div className="text-[11px] text-slate-400">{f.helpText}</div>}
              </div>
            ))}
          </div>
          <div className="mt-5 flex h-9 items-center justify-center rounded-[10px] bg-sky-600 text-[13px] font-medium text-white">
            Submit application
          </div>
        </div>
      </div>
    </div>
  );
}
