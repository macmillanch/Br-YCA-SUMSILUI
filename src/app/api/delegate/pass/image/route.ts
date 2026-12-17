import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { fail, fromError } from "@/lib/api-response";
import { getDelegatePassImageToken } from "@/lib/annual-meet";
import { requireDelegate } from "@/lib/auth/delegate-auth";
import { generateQrPng } from "@/lib/qr-image";

/**
 * The signed-in delegate's own group QR image (Phase 4B-4 Step 3).
 * Retrieval/reprint only — the group is taken from the delegate
 * account, never from the request, so one group cannot fetch
 * another's credential. Every download is audited.
 */
export async function GET(request: NextRequest) {
  return requireDelegate(request, async (delegate) => {
    try {
      if (!delegate.registrationId) {
        return fail(409, "delegate_not_linked", "This delegate account is not linked to a registration group.");
      }
      const token = await getDelegatePassImageToken(delegate.registrationId, {
        id: delegate._id,
        name: delegate.delegateName,
      });
      const png = await generateQrPng(token);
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
