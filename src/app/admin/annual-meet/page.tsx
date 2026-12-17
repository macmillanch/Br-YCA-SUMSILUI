import type { Metadata } from "next";
import Link from "next/link";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import { maySee, readAdminContext } from "@/lib/auth/admin-page";
import { NotPermitted } from "@/components/admin/NotPermitted";
import { MEAL_SESSIONS } from "@/lib/annual-meet";
import type { RegistrationDoc, MeetingCredentialDoc, MealCollectionDoc } from "@/lib/types";

export const metadata: Metadata = {
  title: "Annual Meet 2027 Management - Admin",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

const MANAGE_ROLES = ["editor", "treasurer"] as const;

export default async function AdminAnnualMeetPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const ctx = await readAdminContext();
  if (!ctx) return null;
  if (!maySee(ctx, MANAGE_ROLES)) {
    return (
      <NotPermitted
        title="Annual Meet 2027 Management"
        body="Managing Annual Meet delegations and meal distribution requires editor or treasurer privileges."
      />
    );
  }

  const params = await searchParams;
  const tab = params.tab === "reports" ? "reports" : params.tab === "meals" ? "meals" : "registrations";

  const registrationsCol = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const credentialsCol = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
  const collectionsCol = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);

  const regs = await registrationsCol.find({}).sort({ createdAt: -1 }).toArray();
  const credentials = await credentialsCol.find({ revoked: false }).toArray();
  const credMap = new Map(credentials.map((c) => [c.registrationId.toHexString(), c]));
  const allRedemptions = await collectionsCol.find({}).toArray();

  const totalGroups = regs.length;
  const totalDelegates = regs.reduce((sum, r) => (r.status === "confirmed" ? sum + r.memberCount : sum), 0);
  const pendingCount = regs.filter((r) => r.status === "pending").length;
  const confirmedCount = regs.filter((r) => r.status === "confirmed").length;
  const waitlistedCount = regs.filter((r) => r.status === "waitlisted").length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-green-950 font-display">Annual Meet 2027 Management</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Manage delegation registrations, QR credentials, and live meal distribution.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/admin/annual-meet/delegate-accounts"
            className="rounded-[4px] border border-line bg-white px-3 py-1.5 text-sm font-medium text-green-900 hover:bg-green-50"
          >
            Delegate Accounts &rarr;
          </Link>
          <Link
            href="/admin/annual-meet/content"
            className="rounded-[4px] border border-line bg-white px-3 py-1.5 text-sm font-medium text-green-900 hover:bg-green-50"
          >
            Event Information CMS &rarr;
          </Link>
          <Link
            href="/annual-meet-2027/status"
            target="_blank"
            className="rounded-[4px] border border-line bg-white px-3 py-1.5 text-sm font-medium text-green-900 hover:bg-green-50"
          >
            Public Status Portal &rarr;
          </Link>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <span className="block text-xs font-medium uppercase tracking-wider text-ink-muted">Total Groups</span>
          <span className="mt-2 block text-3xl font-black text-green-950">{totalGroups}</span>
        </div>
        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <span className="block text-xs font-medium uppercase tracking-wider text-ink-muted">Confirmed Delegates</span>
          <span className="mt-2 block text-3xl font-black text-green-700">{totalDelegates}</span>
        </div>
        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <span className="block text-xs font-medium uppercase tracking-wider text-ink-muted">Pending Review</span>
          <span className="mt-2 block text-3xl font-black text-amber-600">{pendingCount}</span>
        </div>
        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <span className="block text-xs font-medium uppercase tracking-wider text-ink-muted">Confirmed Groups</span>
          <span className="mt-2 block text-3xl font-black text-emerald-600">{confirmedCount}</span>
        </div>
        <div className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <span className="block text-xs font-medium uppercase tracking-wider text-ink-muted">Waitlisted</span>
          <span className="mt-2 block text-3xl font-black text-slate-600">{waitlistedCount}</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-line gap-6 text-sm font-semibold">
        <Link
          href="/admin/annual-meet?tab=registrations"
          className={`pb-3 border-b-2 transition-colors ${
            tab === "registrations" ? "border-green-700 text-green-900" : "border-transparent text-ink-muted hover:text-ink"
          }`}
        >
          Delegations &amp; QR Management
        </Link>
        <Link
          href="/admin/annual-meet?tab=meals"
          className={`pb-3 border-b-2 transition-colors ${
            tab === "meals" ? "border-green-700 text-green-900" : "border-transparent text-ink-muted hover:text-ink"
          }`}
        >
          Live Meal Distribution
        </Link>
        <Link
          href="/admin/annual-meet?tab=reports"
          className={`pb-3 border-b-2 transition-colors ${
            tab === "reports" ? "border-green-700 text-green-900" : "border-transparent text-ink-muted hover:text-ink"
          }`}
        >
          Collection Reports &amp; Logs
        </Link>
      </div>

      {tab === "registrations" && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-green-950">Registered Delegation Groups</h2>
            <span className="text-xs text-ink-muted">{regs.length} total entries</span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-line bg-white shadow-sm">
            <table className="w-full min-w-[900px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-paper-alt text-left text-xs font-bold uppercase tracking-wider text-green-950">
                  <th scope="col" className="p-3">Branch / Zone</th>
                  <th scope="col" className="p-3">Representative</th>
                  <th scope="col" className="p-3">Delegates</th>
                  <th scope="col" className="p-3">Accommodation</th>
                  <th scope="col" className="p-3">Status</th>
                  <th scope="col" className="p-3">QR Credential</th>
                  <th scope="col" className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {regs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-ink-muted">
                      No delegations registered yet.
                    </td>
                  </tr>
                ) : (
                  regs.map((reg) => {
                    const hasQr = credMap.has(reg._id.toHexString());
                    const cred = credMap.get(reg._id.toHexString());
                    return (
                      <tr key={reg._id.toHexString()} className="border-b border-line align-top">
                        <td className="p-3 font-medium text-green-950">
                          {reg.orgName}
                          <span className="block text-[11px] font-normal uppercase text-ink-muted">
                            {reg.orgType}
                          </span>
                        </td>
                        <td className="p-3">
                          {reg.delegateName}
                          <span className="block text-xs text-ink-muted">{reg.presidentPhone || reg.gsPhone}</span>
                        </td>
                        <td className="p-3 font-bold text-green-900">{reg.memberCount}</td>
                        <td className="p-3 uppercase text-xs">{reg.accommodation}</td>
                        <td className="p-3">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-xs font-bold uppercase ${
                              reg.status === "confirmed"
                                ? "bg-green-100 text-green-900"
                                : reg.status === "waitlisted"
                                ? "bg-amber-100 text-amber-900"
                                : reg.status === "declined"
                                ? "bg-red-100 text-red-900"
                                : "bg-slate-100 text-slate-800"
                            }`}
                          >
                            {reg.status}
                          </span>
                        </td>
                        <td className="p-3">
                          {hasQr ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                              Active QR
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Not Issued</span>
                          )}
                        </td>
                        <td className="p-3 space-x-2 whitespace-nowrap">
                          <Link
                            href={
                              hasQr
                                ? `/api/admin/annual-meet/qr/${reg._id.toHexString()}/image`
                                : `/api/admin/annual-meet/qr/${reg._id.toHexString()}`
                            }
                            target="_blank"
                            className="rounded bg-green-50 px-2 py-1 text-xs font-semibold text-green-900 hover:bg-green-100"
                          >
                            {hasQr ? "Download QR" : "Generate QR"}
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "meals" && (
        <div className="space-y-6">
          <h2 className="text-lg font-bold text-green-950">Live Meal Distribution Sessions</h2>
          <div className="grid gap-6 md:grid-cols-2">
            {MEAL_SESSIONS.map((session) => {
              const sessionRedemptions = allRedemptions.filter((r) => r.mealSession === session.id);
              const totalRedeemedForSession = sessionRedemptions.reduce((sum, r) => sum + r.peopleCount, 0);
              return (
                <div key={session.id} className="rounded-xl border border-line bg-white p-6 shadow-sm space-y-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs font-bold uppercase text-green-700">Day {session.day} — {session.date}</span>
                      <h3 className="text-xl font-bold text-green-950">{session.title}</h3>
                    </div>
                    <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-900">
                      {totalRedeemedForSession} meals served
                    </span>
                  </div>
                  <div className="text-xs text-ink-muted">
                    Independent entitlement equals registered delegate count for confirmed groups.
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "reports" && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-green-950">Collection Reports &amp; Audit Logs</h2>
            <span className="text-xs text-ink-muted">{allRedemptions.length} total redemptions recorded</span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-line bg-white shadow-sm">
            <table className="w-full min-w-[700px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-paper-alt text-left text-xs font-bold uppercase tracking-wider text-green-950">
                  <th scope="col" className="p-3">Meal Session</th>
                  <th scope="col" className="p-3">Quantity</th>
                  <th scope="col" className="p-3">Remaining Balance</th>
                  <th scope="col" className="p-3">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {allRedemptions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-ink-muted">
                      No meal redemptions recorded yet.
                    </td>
                  </tr>
                ) : (
                  allRedemptions.map((r) => (
                    <tr key={r._id.toHexString()} className="border-b border-line">
                      <td className="p-3 font-semibold text-green-950 uppercase">{r.mealSession.replace("_", " ")}</td>
                      <td className="p-3 font-bold text-green-800">{r.peopleCount} delegates</td>
                      <td className="p-3 text-slate-600">{r.remainingCount} remaining</td>
                      <td className="p-3 text-xs text-ink-muted">{new Date(r.collectedAt).toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
