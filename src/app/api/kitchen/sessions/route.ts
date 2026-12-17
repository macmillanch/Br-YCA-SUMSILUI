import type { NextRequest } from "next/server";
import { fromError, ok } from "@/lib/api-response";
import { requireKitchenStaff } from "@/lib/auth/scanner-auth";
import { MEAL_SESSIONS } from "@/lib/annual-meet";

/** Kitchen Staff: the four canonical meal sessions (Master Backend §6). */
export async function GET(request: NextRequest) {
  return requireKitchenStaff(request, async () => {
    try {
      return ok({ sessions: MEAL_SESSIONS });
    } catch (error) {
      return fromError(error);
    }
  });
}
