import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import { fail, fromError } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { getExistingActiveCredential, logQrCredentialAudit } from "@/lib/annual-meet";
import { generateQrPng } from "@/lib/qr-image";
import type { RegistrationDoc } from "@/lib/types";

// Phase 4B-4 Step 3: the QR image is the bearer credential rendered —
// Admin-only, never cached, and every download is audited. Reprinting
// reuses the existing active credential; it never creates a new one.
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

      const existing = await getExistingActiveCredential(regId);
      if (!existing) {
        return fail(404, "qr_not_issued", "No QR credential has been issued for this group yet.");
      }
      if (!existing.token) {
        return fail(
          503,
          "qr_reprint_unavailable",
          "QR reprint is unavailable for this credential. Reissue the group QR from the desk to generate a printable card.",
        );
      }

      await logQrCredentialAudit({
        registrationId: regId,
        action: "qr_card_downloaded",
        actorId: ctx.user._id,
        actorRole: ctx.user.role,
        actorName: ctx.user.name,
        credentialId: existing.credentialId,
        via: "admin_qr_image",
      });

      const png = await generateQrPng(existing.token);
      return new NextResponse(new Uint8Array(png), {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "no-store",
          "Content-Disposition": 'attachment; filename="yca-group-qr.png"',
        },
      });
    } catch (error) {
      return fromError(error);
    }
  });
}
