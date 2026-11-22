"use client";

import { useCallback, useEffect, useState } from "react";
import { cachedFetch, peekJSON } from "@/lib/client-cache";
import { KeyRound, MoreHorizontal, ShieldCheck, UserPlus, Users } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  formatDate,
} from "@/components/ui/kit";
import { useToast } from "@/components/ui/toast";
import { useWorkspace } from "@/components/workspace";

interface Member {
  _id: string;
  name: string;
  email: string;
  role: "admin" | "staff" | "super_admin";
  status: "active" | "suspended";
  createdAt: string;
}

const ROLE_INFO = {
  admin: { label: "Admin", desc: "Everything, including settings, programs and team." },
  staff: { label: "Staff", desc: "Applications, documents and templates. No settings or team." },
};

function generatePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const pick = (s: string, n: number) =>
    Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => s[x % s.length]).join("");
  return `${pick(chars, 7)}${pick(digits, 3)}`;
}

export default function TeamPage() {
  const { canManage } = useWorkspace();
  const { success, error } = useToast();
  const [members, setMembers] = useState<Member[] | null>(() => peekJSON<{ users?: Member[] }>("/api/users")?.users ?? null);
  const [me, setMe] = useState(() => peekJSON<{ me?: string }>("/api/users")?.me ?? "");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState({ name: "", email: "", password: "", role: "staff" });
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<Member | null>(null);
  const [resetPw, setResetPw] = useState("");
  const [confirm, setConfirm] = useState<{ member: Member; action: "suspend" | "activate" | "role" } | null>(null);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await cachedFetch("/api/users");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMembers(data.users);
      setMe(data.me);
    } catch (e) {
      error(e instanceof Error && e.message ? e.message : "Couldn't load team");
      setMembers([]);
    }
  }, [error]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menu]);

  const patch = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't update");
      success(ok);
      await load();
      return true;
    } catch (e) {
      error(e instanceof Error ? e.message : "Couldn't update");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const addMember = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(invite),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't add member");
      setCreated({ email: invite.email.trim().toLowerCase(), password: invite.password });
      setInviteOpen(false);
      setInvite({ name: "", email: "", password: "", role: "staff" });
      await load();
    } catch (e) {
      error(e instanceof Error ? e.message : "Couldn't add member");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Team"
        description="People who can sign in to this workspace. Students never get accounts; they only use the public application form."
        actions={
          canManage && (
            <Button
              icon={<UserPlus size={16} />}
              onClick={() => {
                setInvite({ name: "", email: "", password: generatePassword(), role: "staff" });
                setInviteOpen(true);
              }}
            >
              Add member
            </Button>
          )
        }
      />

      <Card className="overflow-visible">
        {members === null ? (
          <div className="flex h-40 items-center justify-center">
            <Spinner />
          </div>
        ) : members.length === 0 ? (
          <div className="flex flex-col items-center py-14 text-center">
            <Users className="h-7 w-7 text-slate-400" />
            <p className="mt-2 text-sm text-slate-500">No team members yet.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {members.map((m) => {
              const isMe = m._id === me;
              return (
                <li key={m._id} className="flex items-center gap-3 px-4 sm:px-5 py-3.5">
                  <span className="h-10 w-10 shrink-0 rounded-full bg-slate-100 text-slate-700 text-sm font-semibold inline-flex items-center justify-center">
                    {(m.name || m.email).slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-slate-900">{m.name || m.email}</span>
                      {isMe && <Badge tone="sky">You</Badge>}
                      {m.status === "suspended" && <Badge tone="rose" dot>Suspended</Badge>}
                    </div>
                    <div className="truncate text-[12.5px] text-slate-500">
                      {m.email} · joined {formatDate(m.createdAt)}
                    </div>
                  </div>
                  <Badge tone={m.role === "staff" ? "slate" : "indigo"} className="hidden sm:inline-flex">
                    {m.role !== "staff" && <ShieldCheck size={11} />}
                    {m.role === "super_admin" ? "Super admin" : ROLE_INFO[m.role].label}
                  </Badge>
                  {canManage && !isMe && m.role !== "super_admin" && (
                    <div className="relative">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenu(menu === m._id ? null : m._id);
                        }}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        aria-label={`Actions for ${m.name || m.email}`}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                      {menu === m._id && (
                        <div className="absolute right-0 top-10 z-20 w-56 rounded-[12px] bg-white p-1 shadow-xl ring-1 ring-slate-200 animate-pop">
                          <button
                            className="w-full rounded-[8px] px-3 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
                            onClick={() => setConfirm({ member: m, action: "role" })}
                          >
                            Make {m.role === "admin" ? "staff" : "admin"}
                          </button>
                          <button
                            className="w-full rounded-[8px] px-3 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
                            onClick={() => {
                              setResetFor(m);
                              setResetPw(generatePassword());
                            }}
                          >
                            Reset password
                          </button>
                          <button
                            className={`w-full rounded-[8px] px-3 py-2 text-left text-[13px] hover:bg-slate-50 ${m.status === "active" ? "text-rose-600" : "text-emerald-700"}`}
                            onClick={() => setConfirm({ member: m, action: m.status === "active" ? "suspend" : "activate" })}
                          >
                            {m.status === "active" ? "Suspend access" : "Restore access"}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(Object.keys(ROLE_INFO) as (keyof typeof ROLE_INFO)[]).map((r) => (
          <div key={r} className="rounded-[12px] bg-white/60 px-4 py-3 ring-1 ring-slate-200/70">
            <div className="text-[13px] font-semibold text-slate-800">{ROLE_INFO[r].label}</div>
            <div className="text-[12.5px] text-slate-500">{ROLE_INFO[r].desc}</div>
          </div>
        ))}
      </div>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Add a team member"
        description="Share the email and password with them; they can change the password in Settings."
        footer={
          <>
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button onClick={addMember} loading={busy} disabled={!invite.name || !invite.email || !invite.password}>
              Add member
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Full name" required>
            <Input value={invite.name} maxLength={120} onChange={(e) => setInvite({ ...invite, name: e.target.value })} autoFocus />
          </Field>
          <Field label="Email" required>
            <Input type="email" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
          </Field>
          <Field label="Temporary password" required hint="At least 8 characters with letters and numbers.">
            <div className="flex gap-2">
              <Input value={invite.password} onChange={(e) => setInvite({ ...invite, password: e.target.value })} className="font-mono" />
              <Button variant="secondary" onClick={() => setInvite({ ...invite, password: generatePassword() })} icon={<KeyRound size={14} />}>
                New
              </Button>
            </div>
          </Field>
          <Field label="Role">
            <Select value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>
              <option value="staff">Staff — {ROLE_INFO.staff.desc}</option>
              <option value="admin">Admin — {ROLE_INFO.admin.desc}</option>
            </Select>
          </Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(created)}
        onClose={() => setCreated(null)}
        title="Member added"
        description="This password is shown only once. Share it securely."
        size="sm"
        footer={<Button onClick={() => setCreated(null)}>Done</Button>}
      >
        {created && (
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-[12px] text-slate-500">Email</dt>
              <dd className="font-medium text-slate-900">{created.email}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-slate-500">Password</dt>
              <dd className="font-mono font-medium text-slate-900">{created.password}</dd>
            </div>
          </dl>
        )}
      </Modal>

      <Modal
        open={Boolean(resetFor)}
        onClose={() => setResetFor(null)}
        title={`Reset password for ${resetFor?.name || resetFor?.email || ""}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetFor(null)}>
              Cancel
            </Button>
            <Button
              loading={busy}
              onClick={async () => {
                if (resetFor && (await patch({ id: resetFor._id, password: resetPw }, "Password reset"))) {
                  setCreated({ email: resetFor.email, password: resetPw });
                  setResetFor(null);
                }
              }}
            >
              Reset password
            </Button>
          </>
        }
      >
        <Field label="New password" hint="They'll use this to sign in next time.">
          <Input value={resetPw} onChange={(e) => setResetPw(e.target.value)} className="font-mono" />
        </Field>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        loading={busy}
        tone={confirm?.action === "suspend" ? "danger" : "primary"}
        title={
          confirm?.action === "suspend"
            ? "Suspend access?"
            : confirm?.action === "activate"
              ? "Restore access?"
              : `Make ${confirm?.member.role === "admin" ? "staff" : "admin"}?`
        }
        message={
          confirm?.action === "suspend"
            ? `${confirm.member.name || confirm.member.email} won't be able to sign in until you restore access.`
            : confirm?.action === "activate"
              ? `${confirm.member.name || confirm.member.email} will be able to sign in again.`
              : confirm
                ? `${confirm.member.name || confirm.member.email} will get ${confirm.member.role === "admin" ? "staff" : "admin"} permissions.`
                : ""
        }
        confirmLabel={confirm?.action === "suspend" ? "Suspend" : "Confirm"}
        onConfirm={async () => {
          if (!confirm) return;
          const { member, action } = confirm;
          const body =
            action === "role"
              ? { id: member._id, role: member.role === "admin" ? "staff" : "admin" }
              : { id: member._id, status: action === "suspend" ? "suspended" : "active" };
          await patch(body, "Updated");
          setConfirm(null);
        }}
      />
    </div>
  );
}
