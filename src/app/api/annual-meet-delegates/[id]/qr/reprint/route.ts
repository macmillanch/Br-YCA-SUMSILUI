import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { z } from "zod";
import {
  getDelegate,
  type DelegateActor,
} from "@/lib/annual-meet-delegates";
import { decryptQrToken } from "@/lib/qr-token-crypto";
import { logDelegateAudit } from "@/lib/annual-meet-delegates";

const SCHEMA = z.object({
  registrationId: z.string().refine((v) => ObjectId.isValid(v), "Invalid registrationId."),
  reason: z.string().optional(),
});

/**
 * POST /api/annual-meet-delegates/[delegateId]/qr/reprint — Reprint/regenerate QR.
 * Returns the existing credential token (decrypted) without creating a duplicate.
 * Only Registration Office, Admin, or Group Leader (own delegation).
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return requireRole(
    request,
    ["registration_office", "editor", "treasurer", "group_leader"],
    async ({ user }) => {
      try {
        const { id } = await context.params;
        if (!ObjectId.isValid(id)) {
          return fail(400, "invalid_delegate_id", "Delegate ID is invalid.");
        }

        const json = await request.json().catch(() => null);
        const parsed = SCHEMA.safeParse(json);
        if (!parsed.success) return validationFail(parsed.error);

        const registrationId = new ObjectId(parsed.data.registrationId);
        const delegate = await getDelegate(new ObjectId(id), registrationId);
        if (!delegate) {
          return fail(404, "not_found", "Delegate not found.");
        }

        // Group Leader can only access their own delegation's delegates
        if (user.role === "group_leader" && user.registrationId?.toString() !== registrationId.toString()) {
          return fail(403, "forbidden", "You can only view delegates from your own delegation.");
        }

        if (!delegate.qrTokenHash || delegate.qrTokenRevoked) {
          return fail(404, "qr_not_available", "QR credential is not available or has been revoked.");
        }

        const token = delegate.qrTokenEnc ? decryptQrToken(JSON.parse(delegate.qrTokenEnc)) : null;

        await logDelegateAudit(registrationId, new ObjectId(id), "qr_retrieved", { id: user._id, role: user.role, name: user.name }, {
          reason: parsed.data.reason ?? null,
          details: { action: "qr_reprint" },
        });

        return ok({
          delegateId: delegate._id.toHexString(),
          delegateName: delegate.delegateName,
          qrToken: token,
          qrActive: true,
          message: "QR credential reprinted. No duplicate was created.",
        });
      } catch (error) {
        return fromError(error);
      }
    },
  );
}
