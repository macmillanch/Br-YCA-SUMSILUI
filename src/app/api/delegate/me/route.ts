import type { NextRequest } from "next/server";
import { fromError, ok } from "@/lib/api-response";
import { requireDelegate } from "@/lib/auth/delegate-auth";
import {
  getRegistrationForDelegateAccount,
  getUnreadNotificationCount,
  toPublicDelegateAccount,
} from "@/lib/delegate-accounts";

export async function GET(request: NextRequest) {
  return requireDelegate(request, async (delegate) => {
    try {
      const [registration, unreadCount] = await Promise.all([
        getRegistrationForDelegateAccount(delegate),
        getUnreadNotificationCount(delegate._id),
      ]);
      return ok({
        delegate: toPublicDelegateAccount(delegate),
        registration,
        unreadNotificationCount: unreadCount,
      });
    } catch (error) {
      return fromError(error);
    }
  });
}
