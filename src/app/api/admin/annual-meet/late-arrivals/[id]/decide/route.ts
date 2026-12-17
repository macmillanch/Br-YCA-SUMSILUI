import type { NextRequest } from "next/server";
import { z } from "zod";
import { fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { decideLateArrival } from "@/lib/late-arrivals";

const DECIDE_ROLES = ["editor", "registration_office"] as const;

const BODY = z.object({
  decision: z.enum(["approved", "rejected"]),
  remarks: z.string().trim().max(1000).optional().nullable(),
});

/**
 * Approve or reject a late-arrival request for food planning only. This does
 * not change delegate counts, meal entitlements, event attendance, or admission.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, DECIDE_ROLES, async (ctx) => {
    try {
      const { id } = await params;
      const parsed = BODY.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const result = await decideLateArrival(
        id,
        { id: ctx.user._id, role: ctx.user.role, name: ctx.user.name },
        parsed.data.decision,
        parsed.data.remarks ?? null,
      );
      return ok(result);
    } catch (error) {
      return fromError(error);
    }
  });
}
