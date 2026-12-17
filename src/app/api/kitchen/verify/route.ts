import type { NextRequest } from "next/server";
import { z } from "zod";
import { fromError, ok, validationFail } from "@/lib/api-response";
import { requireKitchenStaff } from "@/lib/auth/scanner-auth";
import { verifyQrToken } from "@/lib/annual-meet";

const BODY = z.object({
  token: z.string().min(1),
  mealSession: z.string().min(1),
});

/**
 * Kitchen Staff: validate a group QR for one meal session and read the
 * group's registered limit plus what has already been counted for that
 * session (Master Backend §8). No entitlement or registration data changes.
 */
export async function POST(request: NextRequest) {
  return requireKitchenStaff(request, async () => {
    try {
      const parsed = BODY.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);

      const info = await verifyQrToken(parsed.data.token, parsed.data.mealSession);
      return ok({
        group: {
          id: info.registrationId,
          orgType: info.orgType,
          orgName: info.orgName,
          displayName: info.orgName,
        },
        mealSession: info.mealSession,
        registeredLimit: info.memberCount,
        alreadyCounted: info.alreadyCollected,
        remainingEntitlement: info.remainingEntitlement,
      });
    } catch (error) {
      return fromError(error);
    }
  });
}
