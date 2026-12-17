import { fromError, ok } from "@/lib/api-response";
import { getPublicMealCounts } from "@/lib/annual-meet";

export const dynamic = "force-dynamic";

/**
 * Public read-only Annual Meet figures. Only approved aggregates are exposed:
 * confirmed group/delegate totals and per-session people counted. No names,
 * phone numbers, account identifiers, staff records, or audit details.
 */
export async function GET() {
  try {
    const response = ok(await getPublicMealCounts());
    response.headers.set("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    return response;
  } catch (error) {
    return fromError(error);
  }
}
