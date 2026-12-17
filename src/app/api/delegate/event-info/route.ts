import type { NextRequest } from "next/server";
import { fromError, ok } from "@/lib/api-response";
import { requireDelegate } from "@/lib/auth/delegate-auth";
import { getPublicEventInfo } from "@/lib/event-content";

export const dynamic = "force-dynamic";

/**
 * Delegate-PWA event information. The payload is the same published content
 * used by the public website; drafts are never included.
 */
export async function GET(request: NextRequest) {
  return requireDelegate(request, async () => {
    try {
      return ok(await getPublicEventInfo());
    } catch (error) {
      return fromError(error);
    }
  });
}
