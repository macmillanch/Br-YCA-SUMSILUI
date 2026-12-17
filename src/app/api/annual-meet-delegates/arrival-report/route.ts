import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { z } from "zod";
import {
  submitArrivalReport,
  type DelegateActor,
} from "@/lib/annual-meet-delegates";

const SCHEMA = z.object({
  registrationId: z.string().refine((v) => ObjectId.isValid(v), "Invalid registrationId."),
  reportedCount: z.coerce.number().int().min(0),
  arrivedDelegateIds: z.array(z.string().refine((v) => ObjectId.isValid(v), "Invalid delegate ID.")),
  remarks: z.string().optional(),
});

export async function POST(request: NextRequest) {
  return requireRole(
    request,
    ["registration_office", "editor", "treasurer"],
    async ({ user }) => {
      try {
        const json = await request.json().catch(() => null);
        const parsed = SCHEMA.safeParse(json);
        if (!parsed.success) return validationFail(parsed.error);

        const actor: DelegateActor = { id: user._id, role: user.role, name: user.name };
        const result = await submitArrivalReport(
          new ObjectId(parsed.data.registrationId),
          {
            reportedCount: parsed.data.reportedCount,
            arrivedDelegateIds: parsed.data.arrivedDelegateIds.map((id) => new ObjectId(id)),
            remarks: parsed.data.remarks,
          },
          actor,
        );

        return ok(result, { status: 201 });
      } catch (error) {
        return fromError(error);
      }
    },
  );
}
