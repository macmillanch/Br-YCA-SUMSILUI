import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { listLateArrivalsForAdmin, submitLateArrivalRequest } from "@/lib/late-arrivals";

const READ_ROLES = ["editor", "registration_office"] as const;
const SUBMIT_ROLES = ["editor", "registration_office"] as const;

const BODY = z.object({
  registrationId: z.string().refine((value) => ObjectId.isValid(value), "registrationId is invalid."),
  requestedCount: z.number().int().min(1).max(500),
  delegateNames: z.array(z.string().trim().min(1).max(120)).max(500).optional(),
  expectedArrivalAt: z.string().datetime().optional().nullable(),
  reason: z.string().trim().min(3).max(1000),
  explanation: z.string().trim().max(1000).optional(),
});

/**
 * Admin/staff late-arrival food-planning requests. Decisions are available on
 * the sibling `[id]/decide` route. These records never change a group's
 * registered delegate count or meal entitlement.
 */
export async function GET(request: NextRequest) {
  return requireRole(request, READ_ROLES, async () => {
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
      const result = await listLateArrivalsForAdmin({
        status: params.get("status") ?? undefined,
        registrationId,
        page: Number(params.get("page") ?? 1),
        limit: Number(params.get("limit") ?? 20),
      });
      return ok(result);
    } catch (error) {
      return fromError(error);
    }
  });
}

export async function POST(request: NextRequest) {
  return requireRole(request, SUBMIT_ROLES, async (ctx) => {
    try {
      const parsed = BODY.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const result = await submitLateArrivalRequest({
        registrationId: new ObjectId(parsed.data.registrationId),
        requestedCount: parsed.data.requestedCount,
        delegateNames: parsed.data.delegateNames,
        expectedArrivalAt: parsed.data.expectedArrivalAt ?? null,
        reason: parsed.data.reason,
        explanation: parsed.data.explanation,
        requestedByType: "staff",
        requestedById: ctx.user._id,
        requestedByName: ctx.user.name,
        requestedByRole: ctx.user.role,
      });
      return ok(result, { status: 201 });
    } catch (error) {
      return fromError(error);
    }
  });
}
