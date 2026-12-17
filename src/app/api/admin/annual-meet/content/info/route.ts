import type { NextRequest } from "next/server";
import { fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { upsertEventInfoPage } from "@/lib/event-content";
import { EVENT_CONTENT_ROLES, eventContentActor, revalidateEventContent } from "@/lib/event-content-route";
import { EVENT_INFO_PAGE_SCHEMA } from "@/lib/validation/event-content";
import type { EventContentStatus, EventInfoKey } from "@/lib/types";

export async function POST(request: NextRequest) {
  return requireRole(request, EVENT_CONTENT_ROLES, async (ctx) => {
    try {
      const parsed = EVENT_INFO_PAGE_SCHEMA.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const result = await upsertEventInfoPage(
        {
          key: parsed.data.key as EventInfoKey,
          title: parsed.data.title,
          body: parsed.data.body,
          status: parsed.data.status as EventContentStatus | undefined,
        },
        eventContentActor(ctx),
      );
      revalidateEventContent();
      return ok(result);
    } catch (error) {
      return fromError(error);
    }
  });
}
