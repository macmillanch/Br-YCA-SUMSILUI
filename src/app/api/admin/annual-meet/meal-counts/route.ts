import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { listMealCounts } from "@/lib/annual-meet";

const READ_ROLES = ["super_admin", "editor", "treasurer", "registration_office"] as const;

/** Admin: paginated meal-count ledger (scanner + kitchen records). */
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
