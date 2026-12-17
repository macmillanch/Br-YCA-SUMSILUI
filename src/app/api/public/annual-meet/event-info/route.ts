import { fromError, ok } from "@/lib/api-response";
import { getPublicEventInfo } from "@/lib/event-content";

export const dynamic = "force-dynamic";

/**
 * Public Annual Meet event information: published programme sessions,
 * announcements, documents, and information sections only. Drafts and
 * unpublished sessions are filtered by the service layer.
 */
export async function GET() {
  try {
    const response = ok(await getPublicEventInfo());
    response.headers.set("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    return response;
  } catch (error) {
    return fromError(error);
  }
}
