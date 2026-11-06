"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { clearEveryDraft } from "@/lib/drafts";

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      // An explicit sign-out is the office-bearer saying they are done, so a
      // half-typed record is dropped with the session rather than left in a tab
      // that the next person at this keyboard may reopen.
      clearEveryDraft();
    } finally {
      setBusy(false);
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={busy}
      className="rounded-[4px] border border-line px-3 py-1.5 text-sm text-green-900 hover:bg-green-100 disabled:opacity-60"
    >
      {busy ? "Signing out" : "Sign out"}
    </button>
  );
}
