import type { NextRequest } from "next/server";
import { fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { updateEventAnnouncement } from "@/lib/event-content";
import { EVENT_CONTENT_ROLES, eventContentActor, revalidateEventContent } from "@/lib/event-content-route";
import { EVENT_ANNOUNCEMENT_SCHEMA } from "@/lib/validation/event-content";
import type { EventContentStatus } from "@/lib/types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, EVENT_CONTENT_ROLES, async (ctx) => {
    try {
      const { id } = await params;
      const parsed = EVENT_ANNOUNCEMENT_SCHEMA.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const result = await updateEventAnnouncement(
        id,
        { ...parsed.data, status: parsed.data.status as EventContentStatus | undefined },
        eventContentActor(ctx),
      );
      revalidateEventContent();
      return ok(result);
    } catch (error) {
      return fromError(error);
    }
  });
}
