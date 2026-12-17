import type { NextRequest } from "next/server";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { requireObjectId } from "@/lib/mongo-oid";
import { setWorkflowStatus } from "@/lib/registration-workflow";
import { REGISTRATION_STATUSES } from "@/lib/types";
import { z } from "zod";

const STATUS_SCHEMA = z.object({
  status: z.enum(REGISTRATION_STATUSES as unknown as [string, ...string[]]),
});

/**
 * One delegation's status. The register is not public, but a status is not a
 * private note either: it decides whom the office calls about a bed, so the
 * same roles that may open the screen may change it. The registration office
 * joins editor/treasurer here, but it may confirm only after phone
 * verification (enforced in the service). A receptionist is deliberately not
 * on this allowlist: check-in is theirs, approval is not.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const registrationId = requireObjectId(id);

    return await requireRole(
      request,
      ["editor", "treasurer", "registration_office"],
      async ({ user }) => {
        const parsed = STATUS_SCHEMA.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return validationFail(parsed.error);

        const saved = await setWorkflowStatus(
          registrationId,
          { id: user._id, role: user.role, name: user.name },
          parsed.data.status as (typeof REGISTRATION_STATUSES)[number],
        );
        if (saved.result === "not_found") {
          return fail(404, "not_found", "No such registration.");
        }
        return ok({ status: parsed.data.status });
      },
    );
  } catch (error) {
    return fromError(error);
  }
}
