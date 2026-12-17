import type { NextRequest } from "next/server";
import { fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { updateProgrammeSession } from "@/lib/event-content";
import { EVENT_CONTENT_ROLES, eventContentActor, revalidateEventContent } from "@/lib/event-content-route";
import { PROGRAMME_SESSION_SCHEMA } from "@/lib/validation/event-content";
import type { SessionType } from "@/lib/types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, EVENT_CONTENT_ROLES, async (ctx) => {
    try {
      const { id } = await params;
      const parsed = PROGRAMME_SESSION_SCHEMA.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const result = await updateProgrammeSession(
        id,
        { ...parsed.data, type: parsed.data.type as SessionType },
        eventContentActor(ctx),
      );
      revalidateEventContent();
      return ok(result);
    } catch (error) {
      return fromError(error);
    }
  });
}
