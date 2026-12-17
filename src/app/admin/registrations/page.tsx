import type { Metadata } from "next";
import Link from "next/link";

import { RegistrationActions } from "@/components/admin/RegistrationActions";
import { NotPermitted } from "@/components/admin/NotPermitted";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { maySee, readAdminContext } from "@/lib/auth/admin-page";
import {
  formatPhone,
  isRegistrationStatus,
  istTimestamp,
  readRegistrations,
} from "@/lib/registrations";
import {
  REGISTRATION_STATUSES,
  REGISTRATION_STATUS_LABEL,
  type RegistrationStatus,
} from "@/lib/types";

export const metadata: Metadata = {
  title: "Annual Meet registrations",
  robots: { index: false },
};

const MANAGE_REGISTRATIONS = ["editor", "treasurer"] as const;

/**
 * The register the office works from: who is coming, how many, whom to ring,
 * and whether a bed has been promised.
 *
 * A status is changed here rather than in the public record, and the counts
 * above the table always describe the whole register — clicking "Pending" must
 * not make the other numbers read as zero.
 */
export default async function RegistrationsAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const ctx = await readAdminContext();
  if (!ctx) return null;
  if (!maySee(ctx, MANAGE_REGISTRATIONS)) {
    return (
      <NotPermitted
        title="Annual Meet registrations"
        body="The register holds delegates' contact numbers, so it is read by the office-bearers who arrange the meet. Ask a super-admin to change your role."
      />
    );
  }

  const params = await searchParams;
  const raw = typeof params.status === "string" ? params.status : undefined;
  const status = raw && isRegistrationStatus(raw) ? raw : undefined;
  const page = await readRegistrations(status);

  if (page.state === "unavailable") {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl">Annual Meet 2027 registrations</h1>
        <p
          role="alert"
          className="rounded-[4px] border border-red-700/30 bg-red-100 px-3 py-2 text-sm text-red-700"
        >
          The register could not be read just now, so none of it is shown rather than a part of
          it. Nothing has changed. Try again in a moment.
        </p>
      </div>
    );
  }

  const exportHref = status
    ? `/api/registrations/export?status=${status}`
    : "/api/registrations/export";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl">Annual Meet 2027 registrations</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {page.total === 0
              ? "No delegation has registered yet."
              : `${page.total} delegation${page.total === 1 ? "" : "s"} on the register.`}
          </p>
        </div>
        <a
          href={exportHref}
          className="rounded-[4px] border border-line px-3 py-1.5 text-sm font-medium text-green-900 hover:bg-green-100"
        >
          Download CSV
        </a>
      </div>

      <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
        <FilterLink href="/admin/registrations" label="All" count={page.total} active={!status} />
        {REGISTRATION_STATUSES.map((value) => (
          <FilterLink
            key={value}
            href={`/admin/registrations?status=${value}`}
            label={REGISTRATION_STATUS_LABEL[value]}
            count={page.counts[value]}
            active={status === value}
          />
        ))}
      </nav>

      {page.items.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-ink-muted">
            {status
              ? `No delegation is ${REGISTRATION_STATUS_LABEL[status].toLowerCase()} right now.`
              : "Registrations will appear here as branches and zonal YCAs send them."}
          </p>
          {status ? (
            <Link
              href="/admin/registrations"
              className="mt-2 inline-block text-sm text-green-700 underline underline-offset-2"
            >
              Show the whole register
            </Link>
          ) : null}
        </Card>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-sm">
            <caption className="sr-only">Annual Meet 2027 registrations</caption>
            <thead>
              <tr className="border-b-2 border-green-900 text-left">
                <th scope="col" className="py-2 pr-4 font-semibold">Branch or zone</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Delegation</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Office-bearers</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Beds</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Received</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Status</th>
                <th scope="col" className="py-2 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((registration) => (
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
                      {registration.memberCount} member
                      {registration.memberCount === 1 ? "" : "s"} attending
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
                            <a
                              href={`tel:+91${number}`}
                              className="tabular-nums text-green-700 underline underline-offset-2"
                            >
                              {formatPhone(number)}
                            </a>
                          </li>
                        ))}
                    </ul>
                  </td>
                  <td className="py-3 pr-4">
                    {registration.accommodation === "yes" ? "Needs a bed" : "Own arrangement"}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap text-xs text-ink-muted">
                    {istTimestamp(registration.createdAt)}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={registration.status} />
                  </td>
                  <td className="py-3">
                    <RegistrationActions
                      id={registration.id}
                      orgName={registration.orgName}
                      status={registration.status}
                    />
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

function FilterLink({
  href,
  label,
  count,
  active,
}: {
  href: string;
  label: string;
  count: number;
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
      {label} <span className="tabular-nums">({count})</span>
    </Link>
  );
}

function StatusBadge({ status }: { status: RegistrationStatus }) {
  const tone = status === "confirmed" ? "green" : status === "declined" ? "red" : "muted";
  return <Badge tone={tone}>{REGISTRATION_STATUS_LABEL[status]}</Badge>;
}
