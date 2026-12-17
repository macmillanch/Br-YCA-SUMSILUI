import type { NextRequest } from "next/server";
import { fail, fromError } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import {
  EXPORT_REGISTRATIONS,
  REGISTRATIONS_EXPORT_MAX_ROWS,
  isRegistrationStatus,
  logRegistrationsExportAudit,
  readRegistrationsExport,
  registrationsCsv,
} from "@/lib/registrations";
import { REGISTRATION_STATUSES } from "@/lib/types";

function parsePageInteger(raw: string | null): number | null {
  if (raw === null) return null;
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * The register as a spreadsheet, for the office that has to ring the branches.
 *
 * A BOM is written first so Excel reads the file as UTF-8; branch names in
 * Chakma or Bangla would otherwise arrive as mojibake. The filter matches the
 * screen, so a download is the list the office is looking at, not every year's.
 *
 * The download carries phone numbers, so it is limited to
 * `EXPORT_REGISTRATIONS`, paged (`limit`/`offset`, at most
 * `REGISTRATIONS_EXPORT_MAX_ROWS` rows a request), and audited before the
 * file is returned — if the audit write fails, nothing is downloaded.
 */
export async function GET(request: NextRequest) {
  try {
    return await requireRole(request, EXPORT_REGISTRATIONS, async ({ user }) => {
      const params = request.nextUrl.searchParams;

      const rawStatus = params.get("status");
      if (rawStatus !== null && !isRegistrationStatus(rawStatus)) {
        return fail(
          400,
          "validation_failed",
          `status must be one of ${REGISTRATION_STATUSES.join(", ")}.`,
        );
      }
      const status = rawStatus ?? undefined;

      const limit = parsePageInteger(params.get("limit"));
      if (params.get("limit") !== null && (limit === null || limit < 1 || limit > REGISTRATIONS_EXPORT_MAX_ROWS)) {
        return fail(
          400,
          "validation_failed",
          `limit must be a whole number between 1 and ${REGISTRATIONS_EXPORT_MAX_ROWS}.`,
        );
      }

      const offset = parsePageInteger(params.get("offset"));
      if (params.get("offset") !== null && offset === null) {
        return fail(400, "validation_failed", "offset must be a whole number of zero or more.");
      }

      const pageSize = limit ?? REGISTRATIONS_EXPORT_MAX_ROWS;
      const pageOffset = offset ?? 0;

      const page = await readRegistrationsExport(status, pageSize, pageOffset);
      if (page.state === "unavailable") {
        return fail(
          503,
          "unavailable",
          "The register could not be read just now. Nothing has changed — please try again.",
        );
      }

      try {
        await logRegistrationsExportAudit(
          { id: user._id, role: user.role, name: user.name },
          {
            status: status ?? "all",
            limit: pageSize,
            offset: pageOffset,
            rows: page.items.length,
            total: page.total,
            phonesIncluded: true,
          },
        );
      } catch (error) {
        console.error("the registrations export could not be audited", error);
        return fail(
          503,
          "unavailable",
          "The export could not be recorded, so nothing was downloaded. Please try again.",
        );
      }

      return new Response(`\uFEFF${registrationsCsv(page.items)}`, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": 'attachment; filename="annual-meet-2027-registrations.csv"',
          "cache-control": "no-store",
          "x-export-total-count": String(page.total),
          "x-export-row-count": String(page.items.length),
          "x-export-limit": String(pageSize),
          "x-export-offset": String(pageOffset),
        },
      });
    });
  } catch (error) {
    return fromError(error);
  }
}
