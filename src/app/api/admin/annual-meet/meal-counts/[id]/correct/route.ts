import type { NextRequest } from "next/server";
import { z } from "zod";
import { fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { correctMealCount } from "@/lib/annual-meet";

const CORRECT_ROLES = ["super_admin", "editor", "registration_office"] as const;

const BODY = z.object({
  actualCount: z.number().int().min(1).max(5000),
  reason: z.string().min(3).max(1000),
});

/**
 * Authorized meal-count correction (Master Backend §9). Kitchen/food staff
 * and receptionists cannot reach this route; the correction preserves the
 * original values on the ledger row and writes an audit entry.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, CORRECT_ROLES, async (ctx) => {
    try {
      const { id } = await params;
      const parsed = BODY.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);

      const result = await correctMealCount({
        transactionId: id,
        actualCount: parsed.data.actualCount,
        reason: parsed.data.reason,
        actorId: ctx.user._id,
        actorRole: ctx.user.role,
        actorName: ctx.user.name,
      });
      return ok(result);
    } catch (error) {
      return fromError(error);
    }
  });
}
