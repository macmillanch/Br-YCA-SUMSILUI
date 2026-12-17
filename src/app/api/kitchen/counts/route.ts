import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireKitchenStaff } from "@/lib/auth/scanner-auth";
import { listMealCounts, recordKitchenMealCount } from "@/lib/annual-meet";

const BODY = z.object({
  token: z.string().min(1),
  mealSession: z.string().min(1),
  actualCount: z.number().int().min(1).max(5000),
  idempotencyKey: z.string().min(1).max(200),
});

/**
 * Kitchen Staff meal counts (Master Backend §7–§9).
 * POST records the physical headcount presented; the response separates
 * actual / permitted / excess and the server alone computes entitlement.
 * GET lists count history, optionally for one group and/or meal session.
 */
export async function POST(request: NextRequest) {
  return requireKitchenStaff(request, async (ctx) => {
    try {
      const parsed = BODY.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);

      const result = await recordKitchenMealCount({
        token: parsed.data.token,
        mealSession: parsed.data.mealSession,
        actualCount: parsed.data.actualCount,
        staffId: ctx.user._id,
        idempotencyKey: parsed.data.idempotencyKey,
      });

      return ok(result, { status: 201 });
    } catch (error) {
      return fromError(error);
    }
  });
}

export async function GET(request: NextRequest) {
  return requireKitchenStaff(request, async () => {
    try {
      const params = request.nextUrl.searchParams;
      const registrationIdParam = params.get("registrationId");
      let registrationId: ObjectId | undefined;
      if (registrationIdParam) {
        if (!ObjectId.isValid(registrationIdParam)) {
          return fail(400, "invalid_registration_id", "registrationId is invalid.");
        }
        registrationId = new ObjectId(registrationIdParam);
      }
      const result = await listMealCounts({
        registrationId,
        mealSession: params.get("mealSession") ?? undefined,
        page: Number(params.get("page") ?? 1),
        limit: Number(params.get("limit") ?? 20),
      });
      return ok(result);
    } catch (error) {
      return fromError(error);
    }
  });
}
