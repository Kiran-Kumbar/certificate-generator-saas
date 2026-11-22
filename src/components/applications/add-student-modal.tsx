"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Field, Modal, Select, buttonClass } from "@/components/ui/kit";
import { useToast } from "@/components/ui/toast";
import { FormFieldInput, RequestError, errorMessage, requestJson, type ProgramSummary } from "./shared";

/** Staff add a student on their behalf (walk-in, phone enquiry). */
export function AddStudentModal({
  open,
  onClose,
  programs,
  defaultProgramId,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  programs: ProgramSummary[];
  defaultProgramId?: string;
  onAdded: (applicationId: string) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Add student" description="Create an application for a student who didn't use the public form." size="lg">
      {open &&
        (programs.length === 0 ? (
          <div className="space-y-4 text-sm text-slate-600">
            <p>Create a program first. Its application form decides which details you collect.</p>
            <Link href="/dashboard/programs" className={buttonClass("primary", "md", "h-11 sm:h-10")}>
              Go to Programs
            </Link>
          </div>
        ) : (
          <AddStudentForm
            programs={programs}
            defaultProgramId={defaultProgramId && programs.some((p) => p._id === defaultProgramId) ? defaultProgramId : programs[0]._id}
            onClose={onClose}
            onAdded={onAdded}
          />
        ))}
    </Modal>
  );
}

function AddStudentForm({
  programs,
  defaultProgramId,
  onClose,
  onAdded,
}: {
  programs: ProgramSummary[];
  defaultProgramId: string;
  onClose: () => void;
  onAdded: (applicationId: string) => void;
}) {
  const toast = useToast();
  const [programId, setProgramId] = useState(defaultProgramId);
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const program = programs.find((p) => p._id === programId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!program) return;
    setSaving(true);
    setFormError("");
    setErrors({});
    try {
      const data: Record<string, string> = {};
      for (const f of program.formFields) if (values[f.key]?.trim()) data[f.key] = values[f.key].trim();
      const res = await requestJson<{ application: { _id: string }; offerError: string | null }>("/api/applications", {
        method: "POST",
        body: { programId, data },
      });
      if (res.offerError) {
        toast.error(`Student added, but the offer letter wasn't generated: ${res.offerError}`, "Offer letter failed");
      } else {
        toast.success("Student added");
      }
      onAdded(String(res.application._id));
    } catch (err) {
      if (err instanceof RequestError && err.fieldErrors) setErrors(err.fieldErrors);
      setFormError(errorMessage(err, "Could not add the student"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Field label="Program" htmlFor="add-program" required>
        <Select
          id="add-program"
          value={programId}
          onChange={(e) => {
            setProgramId(e.target.value);
            setErrors({});
          }}
        >
          {programs.map((p) => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>

      {program && (
        <div className="grid gap-4 sm:grid-cols-2">
          {program.formFields.map((f) => (
            <div key={f.key} className={f.type === "textarea" ? "sm:col-span-2" : undefined}>
              <FormFieldInput
                idPrefix="add"
                field={f}
                value={values[f.key] || ""}
                error={errors[f.key]}
                onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))}
              />
            </div>
          ))}
        </div>
      )}

      {formError && (
        <p role="alert" className="rounded-[10px] bg-rose-50 px-3 py-2.5 text-[13px] font-medium text-rose-700">
          {formError}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={saving} className="h-11 sm:h-10">
          Cancel
        </Button>
        <Button type="submit" loading={saving} className="h-11 sm:h-10">
          Add student
        </Button>
      </div>
    </form>
  );
}
