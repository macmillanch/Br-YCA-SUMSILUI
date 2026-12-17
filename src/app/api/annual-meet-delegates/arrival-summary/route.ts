import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { z } from "zod";
import { getArrivalSummary } from "@/lib/annual-meet-delegates";

const SCHEMA = z.object({
  registrationId: z.string().refine((v) => ObjectId.isValid(v), "Invalid registrationId."),
});

export async function GET(request: NextRequest) {
  return requireRole(
    request,
    ["registration_office", "editor", "treasurer", "receptionist"],
    async ({ user }) => {
      try {
        const parsed = SCHEMA.safeParse(Object.fromEntries(request.nextUrl.searchParams));
        if (!parsed.success) return validationFail(parsed.error);

        const result = await getArrivalSummary(new ObjectId(parsed.data.registrationId));
        return ok(result);
      } catch (error) {
        return fromError(error);
      }
    },
  );
}
