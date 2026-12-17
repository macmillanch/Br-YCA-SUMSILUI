"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type ApiEnvelope<T> = { data: T };
type ErrorEnvelope = { error?: { message?: string } };

async function readError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as ErrorEnvelope | null;
  return body?.error?.message ?? "Something went wrong. Please try again.";
}

export function DelegateLoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/delegate/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ username: username.trim(), password }),
      });
      if (!response.ok) {
        setError(await readError(response));
        return;
      }
      await response.json().catch(() => null);
      router.push("/annual-meet-2027/delegate");
      router.refresh();
    } catch {
      setError("Could not reach the sign-in service. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      ) : null}
      <div>
        <label htmlFor="delegate-username" className="mb-1 block text-sm font-semibold text-green-950">
          Delegate username
        </label>
        <input
          id="delegate-username"
          name="username"
          autoComplete="username"
          required
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          className="w-full rounded-xl border border-line px-4 py-3 text-base focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20"
        />
      </div>
      <div>
        <label htmlFor="delegate-password" className="mb-1 block text-sm font-semibold text-green-950">
          Password
        </label>
        <input
          id="delegate-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-xl border border-line px-4 py-3 text-base focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20"
        />
      </div>
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-green-700 px-5 py-3 font-bold text-white shadow-sm transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Signing in…" : "Sign in to Delegate PWA"}
      </button>
    </form>
  );
}

export function DelegateLogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    await fetch("/api/delegate/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
    router.push("/annual-meet-2027/delegate-login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-bold text-green-900 hover:bg-green-50 disabled:opacity-60"
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}

export function MarkNotificationReadButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function markRead() {
    setBusy(true);
    await fetch(`/api/delegate/notifications/${id}/read`, {
      method: "POST",
      credentials: "same-origin",
    }).catch(() => undefined);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={markRead}
      disabled={busy}
      className="rounded-lg bg-green-50 px-3 py-1.5 text-xs font-bold text-green-900 hover:bg-green-100 disabled:opacity-60"
    >
      {busy ? "Saving…" : "Mark read"}
    </button>
  );
}

export function LateArrivalForm() {
  const router = useRouter();
  const [requestedCount, setRequestedCount] = useState("1");
  const [delegateNames, setDelegateNames] = useState("");
  const [expectedArrivalAt, setExpectedArrivalAt] = useState("");
  const [reason, setReason] = useState("");
  const [explanation, setExplanation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const names = delegateNames.split(/\n|,/).map((name) => name.trim()).filter(Boolean);
      const response = await fetch("/api/delegate/late-arrivals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          requestedCount: Number(requestedCount),
          delegateNames: names,
          expectedArrivalAt: expectedArrivalAt ? new Date(expectedArrivalAt).toISOString() : null,
          reason: reason.trim(),
          explanation: explanation.trim() || undefined,
        }),
      });
      if (!response.ok) {
        setError(await readError(response));
        return;
      }
      const body = (await response.json().catch(() => null)) as ApiEnvelope<{ id: string }> | null;
      setSuccess(body?.data?.id ? "Late-arrival food-planning request submitted." : "Request submitted.");
      setRequestedCount("1");
      setDelegateNames("");
      setExpectedArrivalAt("");
      setReason("");
      setExplanation("");
      router.refresh();
    } catch {
      setError("Could not submit the request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-line px-4 py-3 text-base focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20";

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      ) : null}
      {success ? (
        <div role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900">
          {success}
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="late-count" className="mb-1 block text-sm font-semibold text-green-950">
            Expected late-arriving delegates
          </label>
          <input
            id="late-count"
            type="number"
            min={1}
            max={500}
            required
            value={requestedCount}
            onChange={(event) => setRequestedCount(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="late-expected" className="mb-1 block text-sm font-semibold text-green-950">
            Expected arrival (optional)
          </label>
          <input
            id="late-expected"
            type="datetime-local"
            value={expectedArrivalAt}
            onChange={(event) => setExpectedArrivalAt(event.target.value)}
            className={inputClass}
          />
        </div>
      </div>
      <div>
        <label htmlFor="late-names" className="mb-1 block text-sm font-semibold text-green-950">
          Delegate names (optional, one per line)
        </label>
        <textarea
          id="late-names"
          rows={4}
          value={delegateNames}
          onChange={(event) => setDelegateNames(event.target.value)}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="late-reason" className="mb-1 block text-sm font-semibold text-green-950">
          Reason
        </label>
        <textarea
          id="late-reason"
          rows={3}
          required
          minLength={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="late-explanation" className="mb-1 block text-sm font-semibold text-green-950">
          Explanation (optional)
        </label>
        <textarea
          id="late-explanation"
          rows={3}
          value={explanation}
          onChange={(event) => setExplanation(event.target.value)}
          className={inputClass}
        />
      </div>
      <p className="text-sm leading-relaxed text-ink-muted">
        This is for food planning only. It does not change your registered delegate count or meal entitlement, and it is
        not event attendance or admission approval.
      </p>
      <button
        type="submit"
        disabled={busy}
        className="rounded-xl bg-green-700 px-5 py-3 font-bold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Submitting…" : "Submit late-arrival request"}
      </button>
    </form>
  );
}
