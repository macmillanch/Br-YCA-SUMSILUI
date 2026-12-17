import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok } from "@/lib/api-response";
import { requireKitchenStaff } from "@/lib/auth/scanner-auth";
import { getMealCountById, toMealCountRecord } from "@/lib/annual-meet";

/** Kitchen Staff: retrieve one count confirmation by transaction ID. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireKitchenStaff(request, async () => {
    try {
      const { id } = await params;
      if (!ObjectId.isValid(id)) {
        return fail(404, "meal_count_not_found", "No such meal count record.");
      }
      const doc = await getMealCountById(new ObjectId(id));
      if (!doc) return fail(404, "meal_count_not_found", "No such meal count record.");
      return ok(toMealCountRecord(doc));
    } catch (error) {
      return fromError(error);
    }
  });
}
