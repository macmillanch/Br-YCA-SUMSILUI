import type { NextRequest } from "next/server";
import { fail, fromError, ok } from "@/lib/api-response";
import { requireFoodStaff } from "@/lib/auth/scanner-auth";
import { redeemMeal } from "@/lib/annual-meet";

export async function POST(request: NextRequest) {
  return requireFoodStaff(request, async (ctx) => {
    try {
      const json = await request.json().catch(() => null);
      if (
        !json ||
        typeof json.token !== "string" ||
        typeof json.mealSession !== "string" ||
        typeof json.quantity !== "number" ||
        typeof json.idempotencyKey !== "string"
      ) {
        return fail(400, "validation_failed", "token, mealSession, quantity, and idempotencyKey are required.");
      }

      const result = await redeemMeal({
        token: json.token,
        mealSession: json.mealSession,
        quantity: json.quantity,
        staffId: ctx.user._id,
        idempotencyKey: json.idempotencyKey,
      });

      return ok(result);
    } catch (error) {
      return fromError(error);
    }
  });
}
