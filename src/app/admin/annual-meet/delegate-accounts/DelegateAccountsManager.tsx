"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { AdminDelegateAccountRecord } from "@/lib/delegate-accounts";

type RegistrationOption = { id: string; orgName: string; orgType: string; status: string; memberCount: number };
type Credentials = { username: string; password: string | null; oneTime: boolean } | null;

const inputClass =
  "w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20";
const labelClass = "mb-1 block text-xs font-bold uppercase tracking-wide text-ink-muted";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const body = (await response.json().catch(() => null)) as { data: T; error?: { message?: string } } | null;
  if (!response.ok) throw new Error(body?.error?.message ?? "Request failed. Please try again.");
  return body?.data as T;
}

export function DelegateAccountsManager({
  initialItems,
  registrations,
}: {
  initialItems: AdminDelegateAccountRecord[];
  registrations: RegistrationOption[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<Credentials>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    registrationId: "",
    delegateName: "",
    classification: "branch",
    zone: "",
    branch: "",
    specialDesignation: "",
    specialReason: "",
    specialOrganization: "",
    username: "",
    password: "",
  });

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Request failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function replaceItem(record: AdminDelegateAccountRecord) {
    setItems((current) =>
      current.some((item) => item.id === record.id)
        ? current.map((item) => (item.id === record.id ? record : item))
        : [record, ...current],
    );
  }

  async function refreshSearch(event?: FormEvent) {
    event?.preventDefault();
    await run(async () => {
      const params = new URLSearchParams({ q: search, page: "1", limit: "50" });
      const result = await api<{ items: AdminDelegateAccountRecord[] }>(`/api/admin/annual-meet/delegate-accounts?${params}`);
      setItems(result.items);
    }, "Delegate accounts refreshed.");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      const result = await api<{ delegate: AdminDelegateAccountRecord; credentials: Credentials }>(
        "/api/admin/annual-meet/delegate-accounts",
        {
          method: "POST",
          body: JSON.stringify({
            registrationId: form.registrationId || null,
            delegateName: form.delegateName,
            classification: form.classification,
            zone: form.zone || undefined,
            branch: form.branch || undefined,
            specialDesignation: form.specialDesignation || undefined,
            specialReason: form.specialReason || undefined,
            specialOrganization: form.specialOrganization || undefined,
            username: form.username || undefined,
            password: form.password || undefined,
          }),
        },
      );
      replaceItem(result.delegate);
      setCredentials(result.credentials);
      setForm({
        registrationId: "",
        delegateName: "",
        classification: "branch",
        zone: "",
        branch: "",
        specialDesignation: "",
        specialReason: "",
        specialOrganization: "",
        username: "",
        password: "",
      });
    }, "Delegate account created.");
  }

  async function act(record: AdminDelegateAccountRecord, body: Record<string, unknown>, success: string) {
    await run(async () => {
      const result = await api<{ delegate: AdminDelegateAccountRecord; credentials: Credentials }>(
        `/api/admin/annual-meet/delegate-accounts/${record.id}/actions`,
        { method: "POST", body: JSON.stringify(body) },
      );
      replaceItem(result.delegate);
      setCredentials(result.credentials);
    }, success);
  }

  return (
    <div className="space-y-8">
      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div>
      ) : null}
      {notice ? (
        <div role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900">{notice}</div>
      ) : null}
      {credentials?.password ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
          <h2 className="font-bold text-amber-950">One-time delegate credentials — copy now</h2>
          <p className="mt-2 text-sm text-amber-900">
            Username: <strong className="font-mono">{credentials.username}</strong>
            <br />
            Password: <strong className="font-mono">{credentials.password}</strong>
          </p>
          <p className="mt-2 text-xs text-amber-800">This password is shown once. Give it to the delegate through a secure channel; it is stored only as a bcrypt hash.</p>
        </div>
      ) : null}

      <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
        <h2 className="font-display text-xl font-semibold text-green-950">Create delegate account</h2>
        <form onSubmit={submit} className="mt-5 grid gap-4 md:grid-cols-3">
          <div>
            <label className={labelClass} htmlFor="delegate-registration">Linked registration group (optional)</label>
            <select id="delegate-registration" value={form.registrationId} onChange={(e) => setForm({ ...form, registrationId: e.target.value })} className={inputClass}>
              <option value="">Not linked</option>
              {registrations.map((reg) => (
                <option key={reg.id} value={reg.id}>{reg.orgName} ({reg.status}, {reg.memberCount})</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="delegate-name">Delegate name</label>
            <input id="delegate-name" required value={form.delegateName} onChange={(e) => setForm({ ...form, delegateName: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="delegate-classification">Classification</label>
            <select id="delegate-classification" value={form.classification} onChange={(e) => setForm({ ...form, classification: e.target.value })} className={inputClass}>
              <option value="branch">Branch delegate</option>
              <option value="zone">Zone delegate</option>
              <option value="special">Special delegate</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="delegate-zone">Zone (if applicable)</label>
            <input id="delegate-zone" value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="delegate-branch">Branch (if applicable)</label>
            <input id="delegate-branch" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="delegate-special-organization">Special organisation (if applicable)</label>
            <input id="delegate-special-organization" value={form.specialOrganization} onChange={(e) => setForm({ ...form, specialOrganization: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="delegate-special-designation">Special designation (if applicable)</label>
            <input id="delegate-special-designation" value={form.specialDesignation} onChange={(e) => setForm({ ...form, specialDesignation: e.target.value })} className={inputClass} />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass} htmlFor="delegate-special-reason">Special reason / invitation reference (if applicable)</label>
            <input id="delegate-special-reason" value={form.specialReason} onChange={(e) => setForm({ ...form, specialReason: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="delegate-username">Username (optional)</label>
            <input id="delegate-username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="delegate-password">Password (optional)</label>
            <input id="delegate-password" type="text" autoComplete="off" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Leave blank to generate" className={inputClass} />
          </div>
          <div className="flex items-end">
            <button disabled={busy} className="rounded-lg bg-green-700 px-4 py-2 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-60">Create account</button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-xl font-semibold text-green-950">Delegate accounts</h2>
          <form onSubmit={refreshSearch} className="flex gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, username, zone, branch" className={`${inputClass} min-w-64`} />
            <button disabled={busy} className="rounded-lg border border-line px-4 py-2 text-sm font-bold text-green-900 hover:bg-green-50 disabled:opacity-60">Search</button>
          </form>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs font-bold uppercase tracking-wider text-green-950">
                <th scope="col" className="p-3">Delegate</th>
                <th scope="col" className="p-3">Classification</th>
                <th scope="col" className="p-3">Linked group</th>
                <th scope="col" className="p-3">Status</th>
                <th scope="col" className="p-3">Notifications</th>
                <th scope="col" className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={6} className="p-6 text-center text-ink-muted">No delegate accounts found.</td></tr>
              ) : items.map((record) => (
                <tr key={record.id} className="border-b border-line align-top">
                  <td className="p-3">
                    <span className="font-semibold text-green-950">{record.delegateName}</span>
                    <span className="block font-mono text-xs text-ink-muted">{record.username}</span>
                    <span className="block text-xs text-ink-muted">Last login: {record.lastLoginAt ? new Date(record.lastLoginAt).toLocaleString() : "Never"}{record.firstLogin ? " · First login pending" : ""}</span>
                  </td>
                  <td className="p-3 uppercase text-xs">
                    {record.classification}
                    <span className="block normal-case text-ink-muted">{[record.zone, record.branch, record.specialDesignation].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td className="p-3">{record.registration ? <span>{record.registration.orgName}<span className="block text-xs text-ink-muted">{record.registration.status} · {record.registration.memberCount} delegates</span></span> : <span className="text-ink-muted">Not linked</span>}</td>
                  <td className="p-3"><span className={`inline-block rounded px-2 py-0.5 text-xs font-bold uppercase ${record.status === "active" ? "bg-green-100 text-green-900" : record.status === "suspended" ? "bg-amber-100 text-amber-900" : "bg-red-100 text-red-900"}`}>{record.status}</span></td>
                  <td className="p-3">{record.notificationEnabled ? "Enabled" : "Disabled"}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      {record.status !== "active" ? <button disabled={busy} onClick={() => act(record, { action: "set_status", status: "active" }, "Delegate account activated.")} className="rounded bg-green-700 px-2 py-1 text-xs font-bold text-white disabled:opacity-60">Activate</button> : null}
                      {record.status === "active" ? <button disabled={busy} onClick={() => act(record, { action: "set_status", status: "suspended" }, "Delegate account suspended and sessions revoked.")} className="rounded bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900 disabled:opacity-60">Suspend</button> : null}
                      {record.status !== "revoked" ? <button disabled={busy} onClick={() => act(record, { action: "set_status", status: "revoked" }, "Delegate account revoked and sessions destroyed.")} className="rounded bg-red-100 px-2 py-1 text-xs font-bold text-red-900 disabled:opacity-60">Revoke</button> : null}
                      <button disabled={busy} onClick={() => act(record, { action: "reset_password" }, "Password reset. Copy the one-time credentials above.")} className="rounded bg-green-50 px-2 py-1 text-xs font-bold text-green-900 disabled:opacity-60">Reset password</button>
                      <button disabled={busy} onClick={() => act(record, { action: "toggle_notifications", enabled: !record.notificationEnabled }, "Notification preference updated.")} className="rounded bg-slate-100 px-2 py-1 text-xs font-bold text-slate-800 disabled:opacity-60">{record.notificationEnabled ? "Disable notifications" : "Enable notifications"}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
