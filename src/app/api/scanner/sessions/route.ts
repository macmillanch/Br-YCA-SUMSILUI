import type { NextRequest } from "next/server";
import { fromError, ok } from "@/lib/api-response";
import { requireFoodStaff } from "@/lib/auth/scanner-auth";
import { MEAL_SESSIONS } from "@/lib/annual-meet";

export async function GET(request: NextRequest) {
  return requireFoodStaff(request, async () => {
    try {
      return ok({
        sessions: MEAL_SESSIONS.map((s, idx) => ({
          ...s,
          active: idx === 0, // Default active session or all available
        })),
      });
    } catch (error) {
      return fromError(error);
    }
  });
}
