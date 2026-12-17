import type { NextRequest } from "next/server";
import { fromError, ok } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import {
  listEventAnnouncementsForAdmin,
  listEventDocumentsForAdmin,
  listEventInfoPagesForAdmin,
  listProgrammeSessionsForAdmin,
} from "@/lib/event-content";
import { EVENT_CONTENT_ROLES, eventContentActor } from "@/lib/event-content-route";

export async function GET(request: NextRequest) {
  return requireRole(request, EVENT_CONTENT_ROLES, async (ctx) => {
    try {
      const actor = eventContentActor(ctx);
      const [programme, announcements, documents, infoPages] = await Promise.all([
        listProgrammeSessionsForAdmin(actor),
        listEventAnnouncementsForAdmin(actor),
        listEventDocumentsForAdmin(actor),
        listEventInfoPagesForAdmin(actor),
      ]);
      return ok({ programme, announcements, documents, infoPages });
    } catch (error) {
      return fromError(error);
    }
  });
}
