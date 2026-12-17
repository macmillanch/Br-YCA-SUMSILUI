import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireDelegate } from "@/lib/auth/delegate-auth";
import { listLateArrivals, submitLateArrivalRequest } from "@/lib/late-arrivals";

const BODY = z.object({
  requestedCount: z.number().int().min(1).max(500),
  delegateNames: z.array(z.string().trim().min(1).max(120)).max(500).optional(),
  expectedArrivalAt: z.string().datetime().optional().nullable(),
  reason: z.string().trim().min(3).max(1000),
  explanation: z.string().trim().max(1000).optional(),
});

/**
 * Delegate-owned late-arrival requests. The registration is taken from the
 * signed-in delegate account, never from the request body, so a delegate can
 * only submit for their own linked group.
 */
export async function GET(request: NextRequest) {
  return requireDelegate(request, async (delegate) => {
    try {
      if (!delegate.registrationId) {
        return fail(409, "delegate_not_linked", "This delegate account is not linked to a registration group.");
      }
      const params = request.nextUrl.searchParams;
      const result = await listLateArrivals({
        registrationId: delegate.registrationId,
        status: params.get("status") ?? undefined,
        page: Number(params.get("page") ?? 1),
        limit: Number(params.get("limit") ?? 20),
      });
      return ok({ ...result, scope: "food_planning_only" });
    } catch (error) {
      return fromError(error);
    }
  });
}

export async function POST(request: NextRequest) {
  return requireDelegate(request, async (delegate) => {
    try {
      if (!delegate.registrationId) {
        return fail(409, "delegate_not_linked", "This delegate account is not linked to a registration group.");
      }
      const parsed = BODY.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const result = await submitLateArrivalRequest({
        registrationId: delegate.registrationId,
        requestedCount: parsed.data.requestedCount,
        delegateNames: parsed.data.delegateNames,
        expectedArrivalAt: parsed.data.expectedArrivalAt ?? null,
        reason: parsed.data.reason,
        explanation: parsed.data.explanation,
        requestedByType: "delegate",
        requestedById: delegate._id,
        requestedByName: delegate.delegateName,
        requestedByRole: null,
      });
      return ok(result, { status: 201 });
    } catch (error) {
      return fromError(error);
    }
  });
}
