import type { Metadata } from "next";
import Link from "next/link";
import { maySee, readAdminContext } from "@/lib/auth/admin-page";
import { NotPermitted } from "@/components/admin/NotPermitted";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import { listDelegateAccounts } from "@/lib/delegate-accounts";
import type { RegistrationDoc } from "@/lib/types";
import { DelegateAccountsManager } from "./DelegateAccountsManager";

export const metadata: Metadata = {
  title: "Delegate Accounts - Annual Meet 2027 Admin",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

const MANAGE_ROLES = ["editor", "registration_office"] as const;

export default async function AdminDelegateAccountsPage() {
  const ctx = await readAdminContext();
  if (!ctx) return null;
  if (!maySee(ctx, MANAGE_ROLES)) {
    return (
      <NotPermitted
        title="Delegate Accounts"
        body="Creating and managing Delegate PWA accounts requires editor, registration office, or super-admin privileges."
      />
    );
  }

  const [accounts, registrationsCol] = await Promise.all([
    listDelegateAccounts({ page: 1, limit: 50 }),
    collection<RegistrationDoc>(COLLECTIONS.registrations),
  ]);
  const registrationDocs = await registrationsCol
    .find({}, { projection: { orgName: 1, orgType: 1, status: 1, memberCount: 1 } })
    .sort({ orgName: 1 })
    .toArray();

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-green-700">
          <Link href="/admin/annual-meet" className="hover:underline">Annual Meet 2027</Link>
          <span className="mx-2 text-ink-muted">/</span>
          Delegate accounts
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-green-950">Delegate PWA accounts</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-muted">
          Create individual delegate sign-ins, link them to a registration group where applicable, reset passwords, and
          suspend or revoke access. Resetting a password or removing active status destroys that delegate’s sessions.
        </p>
      </div>
      <DelegateAccountsManager
        initialItems={accounts.items}
        registrations={registrationDocs.map((reg) => ({
          id: reg._id.toHexString(),
          orgName: reg.orgName,
          orgType: reg.orgType,
          status: reg.status,
          memberCount: reg.memberCount,
        }))}
      />
    </div>
  );
}
