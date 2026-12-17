"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { sessionEnded } from "@/lib/auth/sign-in-again";
import type { RegistrationStatus } from "@/lib/types";

const NEXT_STATUS: Record<
  RegistrationStatus,
  readonly { status: RegistrationStatus; label: string; tone: string }[]
> = {
  pending: [
    { status: "confirmed", label: "Confirm", tone: "bg-green-700 text-white hover:bg-green-500" },
    { status: "waitlisted", label: "Waitlist", tone: "border border-line hover:bg-green-100" },
    { status: "declined", label: "Decline", tone: "border border-line text-red-700 hover:bg-red-100" },
  ],
  confirmed: [
    { status: "waitlisted", label: "Waitlist", tone: "border border-line hover:bg-green-100" },
    { status: "declined", label: "Decline", tone: "border border-line text-red-700 hover:bg-red-100" },
  ],
  waitlisted: [
    { status: "confirmed", label: "Confirm", tone: "bg-green-700 text-white hover:bg-green-500" },
    { status: "declined", label: "Decline", tone: "border border-line text-red-700 hover:bg-red-100" },
  ],
  declined: [
    { status: "pending", label: "Move to pending", tone: "border border-line hover:bg-green-100" },
  ],
};

/**
 * The status buttons for one delegation. Every change is a PATCH to the one
 * route that owns it, and the page re-reads the register rather than guessing
 * what the new count is — two office-bearers on two phones must see the same
 * list, not two local copies of it.
 */
export function RegistrationActions({
  id,
  orgName,
  status,
}: {
  id: string;
  orgName: string;
  status: RegistrationStatus;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function change(next: RegistrationStatus) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/registrations/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (sessionEnded(response)) return;
      if (!response.ok) {
        setError(body?.error?.message ?? "The status could not be changed.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network problem. Nothing changed — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        {NEXT_STATUS[status].map((option) => (
          <button
            key={option.status}
            type="button"
            disabled={busy}
            onClick={() => void change(option.status)}
            aria-label={`${option.label} ${orgName}`}
            className={`rounded-[4px] px-2 py-1 text-xs font-medium disabled:opacity-40 ${option.tone}`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="max-w-[220px] text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
