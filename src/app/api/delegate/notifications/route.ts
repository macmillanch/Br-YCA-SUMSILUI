import type { NextRequest } from "next/server";
import { fromError, ok } from "@/lib/api-response";
import { requireDelegate } from "@/lib/auth/delegate-auth";
import { getDelegateNotifications, getUnreadNotificationCount } from "@/lib/delegate-accounts";

export async function GET(request: NextRequest) {
  return requireDelegate(request, async (delegate) => {
    try {
      const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? 50);
      const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 50;
      const [notifications, unreadCount] = await Promise.all([
        getDelegateNotifications(delegate._id, limit),
        getUnreadNotificationCount(delegate._id),
      ]);
      return ok({
        items: notifications.map((notification) => ({
          id: notification._id.toHexString(),
          category: notification.category,
          title: notification.title,
          body: notification.body,
          read: notification.read,
          createdAt: notification.createdAt.toISOString(),
        })),
        unreadCount,
      });
    } catch (error) {
      return fromError(error);
    }
  });
}
