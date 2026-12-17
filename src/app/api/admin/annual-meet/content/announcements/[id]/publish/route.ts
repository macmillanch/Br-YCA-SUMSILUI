import type { NextRequest } from "next/server";
import { fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { setEventAnnouncementPublished } from "@/lib/event-content";
import { EVENT_CONTENT_ROLES, eventContentActor, revalidateEventContent } from "@/lib/event-content-route";
import { PUBLISH_SCHEMA } from "@/lib/validation/event-content";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, EVENT_CONTENT_ROLES, async (ctx) => {
    try {
      const { id } = await params;
      const parsed = PUBLISH_SCHEMA.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const result = await setEventAnnouncementPublished(id, parsed.data.published, eventContentActor(ctx));
      revalidateEventContent();
      return ok(result);
    } catch (error) {
      return fromError(error);
    }
  });
}
