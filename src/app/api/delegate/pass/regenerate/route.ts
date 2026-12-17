import type { NextRequest } from "next/server";
import { fail } from "@/lib/api-response";
import { requireDelegate } from "@/lib/auth/delegate-auth";

/**
 * Phase 4B-4 Step 3: delegates retrieve/reprint their group's existing
 * QR but never issue or revoke credentials. Reissue (which revokes the
 * old credential) is an Admin/desk action — see the registration-office
 * workflow `regenerateQr` and POST /api/admin/annual-meet/qr/[id]/revoke.
 */
export async function POST(request: NextRequest) {
  return requireDelegate(request, async () => {
    return fail(
      403,
      "forbidden",
      "QR credentials are issued and reissued by the registration office. Please ask the desk to reissue your group QR.",
    );
  });
}
