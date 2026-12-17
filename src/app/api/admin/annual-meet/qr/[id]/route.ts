import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import { fail, fromError, ok } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { getOrCreateActiveCredential, logQrCredentialAudit } from "@/lib/annual-meet";
import type { RegistrationDoc } from "@/lib/types";

// Phase 4B-4 Step 3: QR issuance is Admin-only. Treasurer was removed.
const ALLOWED_ROLES = ["super_admin", "editor"] as const;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, ALLOWED_ROLES, async (ctx) => {
    try {
      const { id } = await params;
      if (!ObjectId.isValid(id)) {
        return fail(400, "invalid_id", "Invalid delegation ID.");
      }

      const regId = new ObjectId(id);
      const registrationsCol = await collection<RegistrationDoc>(COLLECTIONS.registrations);
      const reg = await registrationsCol.findOne({ _id: regId });
      if (!reg) {
        return fail(404, "not_found", "Delegation group not found.");
      }
      if ((reg.status ?? "pending") !== "confirmed") {
        return fail(409, "qr_not_approved", "QR credentials can only be issued for confirmed registrations.");
      }

      const { credentialId, token, created } = await getOrCreateActiveCredential(regId);
      await logQrCredentialAudit({
        registrationId: regId,
        action: created ? "qr_issued" : "qr_retrieved",
        actorId: ctx.user._id,
        actorRole: ctx.user.role,
        actorName: ctx.user.name,
        credentialId,
        via: "admin_qr_rest",
      });

      return ok({
        registrationId: regId.toHexString(),
        orgName: reg.orgName,
        credentialId: credentialId.toHexString(),
        token: token ?? null,
        message: created
          ? "New QR credential generated."
          : token
            ? "Existing active QR credential retrieved."
            : "An active QR credential exists, but it cannot be reprinted. Reissue it from the desk to generate a printable card.",
      });
    } catch (error) {
      return fromError(error);
    }
  });
}
