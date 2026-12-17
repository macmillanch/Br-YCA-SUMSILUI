import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { z } from "zod";
import {
  confirmArrival,
  type DelegateActor,
} from "@/lib/annual-meet-delegates";

const SCHEMA = z.object({
  registrationId: z.string().refine((v) => ObjectId.isValid(v), "Invalid registrationId."),
  arrived: z.boolean(),
  reason: z.string().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return requireRole(
    request,
    ["registration_office", "editor", "treasurer"],
    async ({ user }) => {
      try {
        const { id } = await context.params;
        if (!ObjectId.isValid(id)) {
          return fail(400, "invalid_delegate_id", "Delegate ID is invalid.");
        }

        const json = await request.json().catch(() => null);
        const parsed = SCHEMA.safeParse(json);
        if (!parsed.success) return validationFail(parsed.error);

        const actor: DelegateActor = { id: user._id, role: user.role, name: user.name };
        const result = await confirmArrival(
          new ObjectId(id),
          new ObjectId(parsed.data.registrationId),
          actor,
          {
            arrived: parsed.data.arrived,
            reason: parsed.data.reason,
          },
        );

        return ok(result);
      } catch (error) {
        return fromError(error);
      }
    },
  );
}
