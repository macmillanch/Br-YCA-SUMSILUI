import type { NextRequest } from "next/server";
import { z } from "zod";
import { fromError, ok, validationFail } from "@/lib/api-response";
import { requireDelegate } from "@/lib/auth/delegate-auth";
import {
  getDelegateAccountById,
  toPublicDelegateAccount,
  toggleNotificationPreference,
} from "@/lib/delegate-accounts";

const BODY = z.object({
  notificationEnabled: z.boolean(),
});

/**
 * Self-service notification preference for the signed-in delegate's own
 * account (mapping M6). Account-level, so it needs no linked group; the
 * account id always comes from the session, never the request body.
 */
export async function PATCH(request: NextRequest) {
  return requireDelegate(request, async (delegate) => {
    try {
      const parsed = BODY.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      await toggleNotificationPreference(delegate._id, parsed.data.notificationEnabled);
      const updated = await getDelegateAccountById(delegate._id);
      return ok({
        notificationEnabled: parsed.data.notificationEnabled,
        delegate: updated ? toPublicDelegateAccount(updated) : null,
      });
    } catch (error) {
      return fromError(error);
    }
  });
}
