"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { sessionEnded } from "@/lib/auth/sign-in-again";
import type { WorkflowRegistration } from "@/lib/registration-workflow";

type WorkflowResponse = { data?: Record<string, unknown>; error?: { message?: string } };

async function postWorkflow(
  id: string,
  body: Record<string, unknown>,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; message: string }> {
  try {
    const response = await fetch(`/api/admin/annual-meet/delegates/${id}/workflow`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json().catch(() => null)) as WorkflowResponse | null;
    if (sessionEnded(response)) return { ok: false, message: "" };
    if (!response.ok) {
      return { ok: false, message: payload?.error?.message ?? "The action could not be completed." };
    }
    return { ok: true, data: payload?.data ?? {} };
  } catch {
    return { ok: false, message: "Network problem. Nothing changed — please try again." };
  }
}

const buttonClass =
  "rounded-[4px] px-2 py-1 text-xs font-medium disabled:opacity-40 border border-line hover:bg-green-100";
const primaryClass =
  "rounded-[4px] px-2 py-1 text-xs font-medium disabled:opacity-40 bg-green-700 text-white hover:bg-green-500";
const inputClass =
  "w-full rounded-[4px] border border-line bg-white px-2 py-1 text-sm text-ink";
const labelClass = "block text-[11px] font-semibold uppercase tracking-wide text-ink-muted";

function ErrorText({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-red-700">
      {message}
    </p>
  );
}

export function PhoneVerifyButton({ id, orgName }: { id: string; orgName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    const result = await postWorkflow(id, { action: "phone_verify" });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    router.refresh();
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" className={buttonClass} disabled={busy} onClick={() => void run()} aria-label={`Verify phone for ${orgName}`}>
        Verify phone
      </button>
      <ErrorText message={error} />
    </div>
  );
}

export function ArrivalCheckInButton({ id, orgName }: { id: string; orgName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    const result = await postWorkflow(id, { action: "arrival_verify" });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    router.refresh();
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" className={primaryClass} disabled={busy} onClick={() => void run()} aria-label={`Check in ${orgName}`}>
        Arrival check-in
      </button>
      <ErrorText message={error} />
    </div>
  );
}

export function ArrivalReviewButtons({ id, orgName }: { id: string; orgName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(decision: "accepted" | "rejected") {
    setBusy(true);
    setError("");
    const result = await postWorkflow(id, { action: "arrival_review", decision });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    router.refresh();
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryClass} disabled={busy} onClick={() => void run("accepted")} aria-label={`Accept arrival of ${orgName}`}>
          Accept arrival
        </button>
        <button type="button" className={`${buttonClass} border-red-300 text-red-700 hover:bg-red-50`} disabled={busy} onClick={() => void run("rejected")} aria-label={`Reject arrival of ${orgName}`}>
          Reject arrival
        </button>
      </div>
      <ErrorText message={error} />
    </div>
  );
}

export function CorrectionReportForm({ id, orgName }: { id: string; orgName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [proposed, setProposed] = useState("");
  const [note, setNote] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const proposedMemberCount = proposed.trim() ? Number(proposed) : null;
    const result = await postWorkflow(id, {
      action: "report_correction",
      proposedMemberCount,
      note,
    });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    setDone(true);
    setOpen(false);
    router.refresh();
  }

  if (done) return <p className="text-xs font-medium text-green-800">Correction reported to the Registration Office.</p>;
  if (!open) {
    return (
      <button type="button" className={buttonClass} onClick={() => setOpen(true)} aria-label={`Report a correction for ${orgName}`}>
        Report correction
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="flex w-56 flex-col gap-2 rounded-[4px] border border-line bg-paper-alt p-2">
      <label className={labelClass}>
        Proposed count (optional)
        <input className={inputClass} type="number" min={1} max={500} value={proposed} onChange={(e) => setProposed(e.target.value)} />
      </label>
      <label className={labelClass}>
        What needs correcting?
        <textarea className={inputClass} required rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <ErrorText message={error} />
      <div className="flex gap-2">
        <button type="submit" className={primaryClass} disabled={busy}>Send report</button>
        <button type="button" className={buttonClass} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

export function CorrectCountForm({
  id,
  orgName,
  currentCount,
}: {
  id: string;
  orgName: string;
  currentCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [count, setCount] = useState(String(currentCount));
  const [reason, setReason] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await postWorkflow(id, {
      action: "correct_count",
      memberCount: Number(count),
      reason,
    });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" className={buttonClass} onClick={() => setOpen(true)} aria-label={`Correct delegate count for ${orgName}`}>
        Correct count
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="flex w-56 flex-col gap-2 rounded-[4px] border border-line bg-paper-alt p-2">
      <label className={labelClass}>
        Corrected delegate count
        <input className={inputClass} type="number" min={1} max={500} required value={count} onChange={(e) => setCount(e.target.value)} />
      </label>
      <label className={labelClass}>
        Reason (required, goes on record)
        <textarea className={inputClass} required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <ErrorText message={error} />
      <div className="flex gap-2">
        <button type="submit" className={primaryClass} disabled={busy}>Save correction</button>
        <button type="button" className={buttonClass} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

export function EditRegistrationForm({ registration }: { registration: WorkflowRegistration }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [orgName, setOrgName] = useState(registration.orgName);
  const [delegateName, setDelegateName] = useState(registration.delegateName);
  const [presidentPhone, setPresidentPhone] = useState(registration.presidentPhone);
  const [gsPhone, setGsPhone] = useState(registration.gsPhone);
  const [accommodation, setAccommodation] = useState(registration.accommodation);
  const [reason, setReason] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await postWorkflow(registration.id, {
      action: "edit",
      orgName,
      delegateName,
      presidentPhone,
      gsPhone,
      accommodation,
      reason: reason.trim() ? reason : undefined,
    });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    setDone(true);
    router.refresh();
  }

  return (
    <details className="w-64">
      <summary className="cursor-pointer text-xs font-medium text-green-800 underline underline-offset-2">
        Edit details
      </summary>
      <form onSubmit={submit} className="mt-2 flex flex-col gap-2 rounded-[4px] border border-line bg-paper-alt p-2">
        <label className={labelClass}>
          Branch or zone
          <input className={inputClass} value={orgName} onChange={(e) => setOrgName(e.target.value)} required />
        </label>
        <label className={labelClass}>
          Lead delegate
          <input className={inputClass} value={delegateName} onChange={(e) => setDelegateName(e.target.value)} required />
        </label>
        <label className={labelClass}>
          President phone
          <input className={inputClass} value={presidentPhone} onChange={(e) => setPresidentPhone(e.target.value)} />
        </label>
        <label className={labelClass}>
          General secretary phone
          <input className={inputClass} value={gsPhone} onChange={(e) => setGsPhone(e.target.value)} />
        </label>
        <label className={labelClass}>
          Accommodation
          <select className={inputClass} value={accommodation} onChange={(e) => setAccommodation(e.target.value as "yes" | "no")}>
            <option value="yes">Needs a bed</option>
            <option value="no">Own arrangement</option>
          </select>
        </label>
        <label className={labelClass}>
          Reason (optional)
          <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <ErrorText message={error} />
        {done ? <p className="text-xs font-medium text-green-800">Details saved.</p> : null}
        <button type="submit" className={primaryClass} disabled={busy}>
          Save details
        </button>
      </form>
    </details>
  );
}

export function QrDeskActions({
  id,
  orgName,
  hasQr,
}: {
  id: string;
  orgName: string;
  hasQr: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [confirming, setConfirming] = useState(false);

  async function run(action: "qr_retrieve" | "qr_regenerate") {
    setBusy(true);
    setError("");
    setNotice("");
    const result = await postWorkflow(id, { action });
    setBusy(false);
    setConfirming(false);
    if (!result.ok) return setError(result.message);
    const nextToken = typeof result.data.token === "string" ? result.data.token : null;
    setToken(nextToken);
    setNotice(
      action === "qr_regenerate"
        ? "A new shared QR was issued — the old one no longer works. Show this token to the delegation now; it cannot be shown again."
        : nextToken
          ? "QR issued for this delegation. Show this token to the delegation now; it cannot be shown again."
          : "This delegation already has an active shared QR. It can be re-shown only by reissuing, which invalidates the old QR.",
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} disabled={busy} onClick={() => void run("qr_retrieve")} aria-label={`Retrieve QR for ${orgName}`}>
          {hasQr ? "Retrieve QR" : "Issue QR"}
        </button>
        {confirming ? (
          <button type="button" className={`${buttonClass} border-red-300 text-red-700 hover:bg-red-50`} disabled={busy} onClick={() => void run("qr_regenerate")} aria-label={`Confirm QR reissue for ${orgName}`}>
            Confirm reissue (old QR invalid)
          </button>
        ) : (
          <button type="button" className={buttonClass} disabled={busy} onClick={() => setConfirming(true)} aria-label={`Reissue QR for ${orgName}`}>
            Reissue QR
          </button>
        )}
      </div>
      <ErrorText message={error} />
      {notice ? <p className="max-w-[260px] text-xs text-ink-muted">{notice}</p> : null}
      {token ? (
        <input
          readOnly
          aria-label={`Shared QR token for ${orgName}`}
          className="w-64 rounded-[4px] border border-green-700 bg-green-50 px-2 py-1 font-mono text-xs text-green-950"
          value={token}
          onFocus={(e) => e.currentTarget.select()}
        />
      ) : null}
    </div>
  );
}
