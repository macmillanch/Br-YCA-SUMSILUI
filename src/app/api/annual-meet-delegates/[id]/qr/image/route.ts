import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import {
  getDelegate,
  type DelegateActor,
} from "@/lib/annual-meet-delegates";
import { decryptQrToken } from "@/lib/qr-token-crypto";
import { generateQrPng } from "@/lib/qr-image";

/**
 * GET /api/annual-meet-delegates/[delegateId]/qr/image — Download QR PNG image.
 * Requires encrypted token storage (configured via QR_TOKEN_ENCRYPTION_KEY).
 */
export async function GET(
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

        if (!delegate.qrTokenHash || delegate.qrTokenRevoked) {
          return fail(404, "qr_not_available", "QR credential is not available or has been revoked.");
        }

        if (!delegate.qrTokenEnc) {
          return fail(503, "qr_encryption_unavailable", "QR image download requires token encryption to be configured.");
        }

        const token = decryptQrToken(JSON.parse(delegate.qrTokenEnc));
        if (!token) {
          return fail(500, "qr_decrypt_failed", "Could not decrypt QR token.");
        }

        const png = await generateQrPng(token);

        return new Response(png, {
          status: 200,
          headers: {
            "Content-Type": "image/png",
            "Content-Disposition": `attachment; filename="qr-${delegate.delegateName.replace(/\s+/g, "_")}.png"`,
            "Cache-Control": "no-store",
          },
        });
      } catch (error) {
        return fromError(error);
      }
    },
  );
}
