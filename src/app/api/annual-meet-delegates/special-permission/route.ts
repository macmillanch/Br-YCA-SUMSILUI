import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { z } from "zod";
import {
  addSpecialPermissionDelegate,
  type DelegateActor,
} from "@/lib/annual-meet-delegates";

const SCHEMA = z.object({
  registrationId: z.string().refine((v) => ObjectId.isValid(v), "Invalid registrationId."),
  delegateName: z.string().trim().min(1, "Delegate name is required."),
  phone: z.string().trim().optional(),
  reason: z.string().min(3, "A reason is required for special permission."),
  authorizingPerson: z.string().trim().min(1, "Authorizing person is required."),
  authorizationReference: z.string().optional(),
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
        const result = await addSpecialPermissionDelegate(
          new ObjectId(parsed.data.registrationId),
          {
            delegateName: parsed.data.delegateName,
            phone: parsed.data.phone,
            reason: parsed.data.reason,
            authorizingPerson: parsed.data.authorizingPerson,
            authorizationReference: parsed.data.authorizationReference,
          },
          actor,
        );

        if (result.result === "duplicate_phone") {
          return fail(409, "duplicate_phone", "A delegate with this phone number already exists in the delegation.");
        }
        if (result.result === "locked") {
          return fail(403, "roster_locked", "Roster edits are locked after 16 February 2027, 23:59 IST.");
        }

        const delegate = result.delegate;
        return ok(
          {
            delegateId: delegate._id.toHexString(),
            delegateName: delegate.delegateName,
            phone: delegate.phones[0] ?? null,
            status: delegate.status,
            qrToken: result.credentialToken,
          },
          { status: 201 },
        );
      } catch (error) {
        return fromError(error);
      }
    },
  );
}
