import type { NextRequest } from "next/server";
import { fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { createEventAnnouncement } from "@/lib/event-content";
import { EVENT_CONTENT_ROLES, eventContentActor, revalidateEventContent } from "@/lib/event-content-route";
import { EVENT_ANNOUNCEMENT_SCHEMA } from "@/lib/validation/event-content";
import type { EventContentStatus } from "@/lib/types";

export async function POST(request: NextRequest) {
  return requireRole(request, EVENT_CONTENT_ROLES, async (ctx) => {
    try {
      const parsed = EVENT_ANNOUNCEMENT_SCHEMA.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const result = await createEventAnnouncement(
        { ...parsed.data, status: parsed.data.status as EventContentStatus | undefined },
        eventContentActor(ctx),
      );
      revalidateEventContent();
      return ok(result, { status: 201 });
    } catch (error) {
      return fromError(error);
    }
  });
}
