import type { NextRequest } from "next/server";
import { fail, fromError, ok } from "@/lib/api-response";
import { requireFoodStaff } from "@/lib/auth/scanner-auth";
import { verifyQrToken } from "@/lib/annual-meet";

export async function POST(request: NextRequest) {
  return requireFoodStaff(request, async () => {
    try {
      const json = await request.json().catch(() => null);
      if (!json || typeof json.token !== "string" || typeof json.mealSession !== "string") {
        return fail(400, "validation_failed", "Token and mealSession are required.");
      }

      const info = await verifyQrToken(json.token, json.mealSession);
      return ok({ valid: true, group: info });
    } catch (error) {
      return fromError(error);
    }
  });
}
