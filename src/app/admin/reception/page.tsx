import type { Metadata } from "next";

import { NotPermitted } from "@/components/admin/NotPermitted";
import {
  ArrivalCheckInButton,
  CorrectionReportForm,
  QrDeskActions,
} from "@/components/admin/DeskActions";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { maySee, readAdminContext } from "@/lib/auth/admin-page";
import { formatPhone, istTimestamp } from "@/lib/registrations";
import { searchDelegations, type WorkflowRegistration } from "@/lib/registration-workflow";
import { REGISTRATION_STATUS_LABEL, type RegistrationStatus } from "@/lib/types";

export const metadata: Metadata = {
  title: "Reception Desk — Annual Meet 2027",
  robots: { index: false },
};

const DESK_ROLES = ["receptionist", "registration_office"] as const;

/**
 * The receptionist's screen: find a delegation at the desk, see its status,
 * check the group in, report (never make) a correction, and help with the
 * shared QR. Approving registrations and changing delegate counts are not
 * on this screen because the server refuses them for this role.
 */
export default async function ReceptionPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const ctx = await readAdminContext();
  if (!ctx) return null;
  if (!maySee(ctx, DESK_ROLES)) {
    return (
      <NotPermitted
        title="Reception Desk"
        body="The desk serves receptionist and registration-office staff. Ask a super-admin to change your role."
      />
    );
  }

  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const actor = { id: ctx.user._id, role: ctx.user.role, name: ctx.user.name };

  let items: WorkflowRegistration[] | null = null;
  try {
    items = await searchDelegations(actor, query);
  } catch (error) {
    console.error("reception delegations could not be read", error);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl">Reception Desk — Annual Meet 2027</h1>
        <p className="mt-1 max-w-prose text-sm text-ink-muted">
          Search a delegation by branch or zone name, lead delegate, or phone
          number. Check the group in when it arrives, report anything that
          looks wrong to the Registration Office, and help confirmed
          delegations retrieve their shared QR. You cannot approve
          registrations or change delegate counts from here.
        </p>
      </div>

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
              ? `No delegation matches “${query}”. Check the spelling, or search by phone number.`
              : "No delegations are on the register yet."}
          </p>
        </Card>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-sm">
            <caption className="sr-only">Delegations at the reception desk</caption>
            <thead>
              <tr className="border-b-2 border-green-900 text-left">
                <th scope="col" className="py-2 pr-4 font-semibold">Branch or zone</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Delegation</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Phones</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Status</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Arrival</th>
                <th scope="col" className="py-2 font-semibold">Desk actions</th>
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
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={registration.status} />
                    <span className="mt-1 block text-xs text-ink-muted">
                      Phone: {registration.phoneVerifiedAt ? `verified by ${registration.phoneVerifiedByName ?? "office"}` : "not verified"}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-xs">
                    {registration.arrivalVerifiedAt ? (
                      <>
                        <span className="font-medium text-green-900">Checked in</span>
                        <span className="mt-1 block text-ink-muted">
                          {registration.arrivalVerifiedByName ?? "Desk"} · {istTimestamp(registration.arrivalVerifiedAt)}
                        </span>
                        <span className="mt-1 block text-ink-muted">
                          Office review: {registration.arrivalReviewDecision ?? "pending"}
                        </span>
                      </>
                    ) : (
                      <span className="text-ink-muted">Not arrived yet</span>
                    )}
                  </td>
                  <td className="py-3">
                    <div className="flex flex-col items-start gap-2">
                      {!registration.arrivalVerifiedAt ? (
                        <ArrivalCheckInButton id={registration.id} orgName={registration.orgName} />
                      ) : null}
                      <CorrectionReportForm id={registration.id} orgName={registration.orgName} />
                      {registration.status === "confirmed" ? (
                        <QrDeskActions id={registration.id} orgName={registration.orgName} hasQr={registration.hasQr} />
                      ) : (
                        <span className="text-xs text-ink-muted">QR is issued after confirmation.</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: RegistrationStatus }) {
  const tone = status === "confirmed" ? "green" : status === "declined" ? "red" : "muted";
  return <Badge tone={tone}>{REGISTRATION_STATUS_LABEL[status]}</Badge>;
}
