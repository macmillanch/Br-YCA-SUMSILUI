import type { Metadata } from "next";
import Link from "next/link";
import { ObjectId } from "mongodb";

import { NotPermitted } from "@/components/admin/NotPermitted";
import {
  ArrivalReviewButtons,
  CorrectCountForm,
  EditRegistrationForm,
  PhoneVerifyButton,
  QrDeskActions,
} from "@/components/admin/DeskActions";
import { RegistrationActions } from "@/components/admin/RegistrationActions";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { maySee, readAdminContext } from "@/lib/auth/admin-page";
import { formatPhone, isRegistrationStatus, istTimestamp } from "@/lib/registrations";
import {
  listAuditHistory,
  searchDelegations,
  type WorkflowAuditEntry,
  type WorkflowRegistration,
} from "@/lib/registration-workflow";
import {
  REGISTRATION_STATUSES,
  REGISTRATION_STATUS_LABEL,
  type RegistrationStatus,
} from "@/lib/types";

export const metadata: Metadata = {
  title: "Registration Office — Annual Meet 2027",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

const OFFICE_ROLES = ["registration_office"] as const;

/**
 * The registration office screen: the pending queue first, then phone
 * verification, editing, reasoned delegate-count corrections, arrival
 * review, status decisions, QR issue after approval, and the audit trail
 * (including the corrections receptionists reported, which arrive here as
 * audit entries rather than silent edits).
 */
export default async function RegistrationOfficePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; status?: string | string[]; audit?: string | string[] }>;
}) {
  const ctx = await readAdminContext();
  if (!ctx) return null;
  if (!maySee(ctx, OFFICE_ROLES)) {
    return (
      <NotPermitted
        title="Registration Office"
        body="Approvals, phone verification, editing and delegate-count corrections belong to the registration office. Ask a super-admin to change your role."
      />
    );
  }

  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const rawStatus = typeof params.status === "string" ? params.status : undefined;
  const status: RegistrationStatus | undefined =
    rawStatus && isRegistrationStatus(rawStatus) ? rawStatus : query ? undefined : "pending";
  const auditIdRaw = typeof params.audit === "string" ? params.audit : undefined;
  const actor = { id: ctx.user._id, role: ctx.user.role, name: ctx.user.name };

  let items: WorkflowRegistration[] | null = null;
  try {
    items = await searchDelegations(actor, query, status);
  } catch (error) {
    console.error("registration office delegations could not be read", error);
  }

  let audit: WorkflowAuditEntry[] | null = null;
  let auditOrgName = "";
  if (items && auditIdRaw && ObjectId.isValid(auditIdRaw)) {
    try {
      audit = await listAuditHistory(actor, new ObjectId(auditIdRaw));
      auditOrgName = items.find((item) => item.id === auditIdRaw)?.orgName ?? "";
    } catch {
      audit = null;
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl">Registration Office — Annual Meet 2027</h1>
        <p className="mt-1 max-w-prose text-sm text-ink-muted">
          Work the pending queue: verify an office-bearer phone, correct the
          record or the delegate count (with a reason), review reception
          check-ins, then confirm, waitlist or decline. Confirming issues the
          delegation its shared QR. Every action lands in the audit history.
        </p>
      </div>

      <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
        <FilterLink href="/admin/registration-office" label="Pending queue" active={!query && status === "pending"} />
        {REGISTRATION_STATUSES.map((value) => (
          <FilterLink
            key={value}
            href={`/admin/registration-office?status=${value}`}
            label={REGISTRATION_STATUS_LABEL[value]}
            active={status === value && !query}
          />
        ))}
      </nav>

      <form method="get" className="flex flex-wrap items-end gap-2" role="search">
        <label className="min-w-64 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Search delegations
          </span>
          <input
            name="q"
            defaultValue={query}
            placeholder="Branch or zone name, lead delegate, or phone number"
            className="mt-1 w-full rounded-[4px] border border-line bg-white px-3 py-2 text-sm text-ink"
          />
        </label>
        <button type="submit" className="rounded-[4px] bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-500">
          Search
        </button>
      </form>

      {items === null ? (
        <p role="alert" className="rounded-[4px] border border-red-700/30 bg-red-100 px-3 py-2 text-sm text-red-700">
          The register could not be read just now. Nothing has changed — try again in a moment.
        </p>
      ) : items.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-ink-muted">
            {query
              ? `No delegation matches “${query}”.`
              : status
                ? `No delegation is ${REGISTRATION_STATUS_LABEL[status].toLowerCase()} right now.`
                : "Registrations will appear here as branches and zonal YCAs send them."}
          </p>
        </Card>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] border-collapse text-sm">
            <caption className="sr-only">Registrations in the registration office</caption>
            <thead>
              <tr className="border-b-2 border-green-900 text-left">
                <th scope="col" className="py-2 pr-4 font-semibold">Branch or zone</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Delegation</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Phones &amp; verification</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Arrival review</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Status</th>
                <th scope="col" className="py-2 font-semibold">Office actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((registration) => (
                <tr key={registration.id} className="border-b border-line align-top">
                  <th scope="row" className="py-3 pr-4 text-left font-normal">
                    <span className="block font-medium text-ink">{registration.orgName}</span>
                    <span className="mt-1 inline-block rounded-[4px] bg-paper-alt px-2 py-0.5 text-[11px] uppercase tracking-wide text-ink-muted">
                      {registration.orgType === "branch" ? "Branch YCA" : "Zonal YCA"}
                    </span>
                    <span className="mt-1 block text-xs text-ink-muted">
                      {registration.accommodation === "yes" ? "Needs a bed" : "Own arrangement"}
                    </span>
                  </th>
                  <td className="py-3 pr-4">
                    <span className="block">{registration.delegateName}</span>
                    <span className="text-xs text-ink-muted">
                      {registration.memberCount} member{registration.memberCount === 1 ? "" : "s"} attending
                    </span>
                  </td>
                  <td className="py-3 pr-4">
                    <ul className="space-y-0.5 text-xs">
                      {(
                        [
                          ["President", registration.presidentPhone],
                          ["General secretary", registration.gsPhone],
                        ] as const
                      )
                        .filter(([, number]) => number !== "")
                        .map(([role, number]) => (
                          <li key={role}>
                            <span className="text-ink-muted">{role}: </span>
                            <span className="tabular-nums">{formatPhone(number)}</span>
                          </li>
                        ))}
                    </ul>
                    <span className="mt-1 block text-xs text-ink-muted">
                      {registration.phoneVerifiedAt
                        ? `Phone verified by ${registration.phoneVerifiedByName ?? "office"} · ${istTimestamp(registration.phoneVerifiedAt)}`
                        : "Phone not verified"}
                    </span>
                    {!registration.phoneVerifiedAt ? (
                      <span className="mt-2 block">
                        <PhoneVerifyButton id={registration.id} orgName={registration.orgName} />
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3 pr-4 text-xs">
                    {registration.arrivalVerifiedAt ? (
                      <>
                        <span className="block">
                          Checked in by {registration.arrivalVerifiedByName ?? "desk"}
                          <span className="block text-ink-muted">{istTimestamp(registration.arrivalVerifiedAt)}</span>
                        </span>
                        <span className="mt-1 block text-ink-muted">
                          Review: {registration.arrivalReviewDecision ?? "pending"}
                        </span>
                        {!registration.arrivalReviewedAt ? (
                          <span className="mt-2 block">
                            <ArrivalReviewButtons id={registration.id} orgName={registration.orgName} />
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span className="text-ink-muted">No check-in yet</span>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={registration.status} />
                  </td>
                  <td className="py-3">
                    <div className="flex flex-col items-start gap-2">
                      <RegistrationActions
                        id={registration.id}
                        orgName={registration.orgName}
                        status={registration.status}
                      />
                      <CorrectCountForm
                        id={registration.id}
                        orgName={registration.orgName}
                        currentCount={registration.memberCount}
                      />
                      <EditRegistrationForm registration={registration} />
                      {registration.status === "confirmed" ? (
                        <QrDeskActions id={registration.id} orgName={registration.orgName} hasQr={registration.hasQr} />
                      ) : (
                        <span className="text-xs text-ink-muted">QR issues after confirmation.</span>
                      )}
                      <Link
                        href={`/admin/registration-office?audit=${registration.id}`}
                        className="text-xs font-medium text-green-800 underline underline-offset-2"
                      >
                        Audit history
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {audit ? (
        <section aria-label="Audit history" className="space-y-3">
          <h2 className="text-lg font-semibold">
            Audit history{auditOrgName ? ` — ${auditOrgName}` : ""}
          </h2>
          {audit.length === 0 ? (
            <p className="text-sm text-ink-muted">No desk actions recorded for this delegation yet.</p>
          ) : (
            <ul className="space-y-2">
              {audit.map((entry) => (
                <li key={entry.id} className="rounded-[4px] border border-line bg-white px-3 py-2 text-sm">
                  <span className="font-medium">{entry.action.replaceAll("_", " ")}</span>
                  <span className="text-ink-muted">
                    {" "}· {entry.actorName ?? "system"} ({entry.actorRole ?? "—"}) · {istTimestamp(entry.createdAt)}
                  </span>
                  {entry.reason ? <span className="block text-ink-muted">“{entry.reason}”</span> : null}
                  {entry.details ? (
                    <span className="block break-words text-xs text-ink-muted">{JSON.stringify(entry.details)}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

function FilterLink({
  href,
  label,
  active,
}: {
  href: string;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-full border px-3 py-1 text-sm ${
        active
          ? "border-green-700 bg-green-700 text-white"
          : "border-line text-ink hover:bg-green-100"
      }`}
    >
      {label}
    </Link>
  );
}

function StatusBadge({ status }: { status: RegistrationStatus }) {
  const tone = status === "confirmed" ? "green" : status === "declined" ? "red" : "muted";
  return <Badge tone={tone}>{REGISTRATION_STATUS_LABEL[status]}</Badge>;
}
