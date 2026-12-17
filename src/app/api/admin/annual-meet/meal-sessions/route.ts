import type { NextRequest } from "next/server";
import { fromError, ok } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { getPublicMealCounts, MEAL_SESSIONS } from "@/lib/annual-meet";

const READ_ROLES = ["super_admin", "editor", "treasurer", "registration_office"] as const;

/** Admin: canonical meal sessions with current counted totals per session. */
export async function GET(request: NextRequest) {
  return requireRole(request, READ_ROLES, async () => {
    try {
      const totals = await getPublicMealCounts();
      return ok({ sessions: MEAL_SESSIONS, totals: totals.sessions, lastUpdatedAt: totals.lastUpdatedAt });
    } catch (error) {
      return fromError(error);
    }
  });
}
