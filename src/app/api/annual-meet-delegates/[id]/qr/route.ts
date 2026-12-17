import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { z } from "zod";
import {
  getDelegate,
  type DelegateActor,
} from "@/lib/annual-meet-delegates";

const QR_IMAGE_SCHEMA = z.object({
  format: z.enum(["png", "svg"]).default("png"),
});

/**
 * GET /api/annual-meet-delegates/[delegateId]/qr — Get QR credential status.
 * Returns whether a QR token is active and its partial info.
 * Caller must be Group Leader (own delegation), Registration Office, or Admin.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return requireRole(
    request,
    ["registration_office", "editor", "treasurer", "group_leader", "food_staff"],
    async ({ user }) => {
      try {
        const { id } = await context.params;
        if (!ObjectId.isValid(id)) {
          return fail(400, "invalid_delegate_id", "Delegate ID is invalid.");
        }

        const body = await request.json().catch(() => null);
        const registrationIdParam = body?.registrationId;
        if (!registrationIdParam || !ObjectId.isValid(registrationIdParam)) {
          return fail(400, "invalid_registration_id", "registrationId is required in body.");
        }

        const registrationId = new ObjectId(registrationIdParam);
        const delegate = await getDelegate(new ObjectId(id), registrationId);
        if (!delegate) {
          return fail(404, "not_found", "Delegate not found.");
        }

        // Group Leader can only access their own delegation's delegates
        if (user.role === "group_leader" && user.registrationId?.toString() !== registrationId.toString()) {
          return fail(403, "forbidden", "You can only view delegates from your own delegation.");
        }

        return ok({
          delegateId: delegate._id.toHexString(),
          delegateName: delegate.delegateName,
          qrActive: delegate.qrTokenHash !== null && !delegate.qrTokenRevoked,
          qrTokenRevoked: delegate.qrTokenRevoked,
          arrivalStatus: delegate.arrivalStatus,
          status: delegate.status,
        });
      } catch (error) {
        return fromError(error);
      }
    },
  );
}
