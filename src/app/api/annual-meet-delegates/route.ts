import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { z } from "zod";
import {
  createDelegate,
  listDelegates,
  type DelegateActor,
} from "@/lib/annual-meet-delegates";

const CREATE_SCHEMA = z.object({
  registrationId: z.string().refine((v) => ObjectId.isValid(v), "Invalid registrationId."),
  delegateName: z.string().trim().min(1, "Delegate name is required."),
  phone: z.string().trim().optional(),
  classification: z.enum(["zone", "branch", "special"]).optional(),
  specialPermission: z.boolean().optional(),
  specialReason: z.string().optional(),
});

const LIST_SCHEMA = z.object({
  registrationId: z.string().optional(),
  status: z.string().optional(),
  arrivalStatus: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: NextRequest) {
  return requireRole(
    request,
    ["registration_office", "editor", "treasurer", "receptionist", "food_staff"],
    async ({ user }) => {
      try {
        const parsed = LIST_SCHEMA.safeParse(Object.fromEntries(request.nextUrl.searchParams));
        if (!parsed.success) return validationFail(parsed.error);

        if (!parsed.data.registrationId) {
          return fail(400, "missing_registration_id", "registrationId is required.");
        }

        if (!ObjectId.isValid(parsed.data.registrationId)) {
          return fail(400, "invalid_registration_id", "registrationId is invalid.");
        }

        const registrationId = new ObjectId(parsed.data.registrationId);
        const actor: DelegateActor = { id: user._id, role: user.role, name: user.name };

        const result = await listDelegates(registrationId, actor, {
          status: parsed.data.status,
          arrivalStatus: parsed.data.arrivalStatus,
          page: parsed.data.page,
          limit: parsed.data.limit,
        });

        return ok(result);
      } catch (error) {
        return fromError(error);
      }
    },
  );
}

export async function POST(request: NextRequest) {
  return requireRole(
    request,
    ["registration_office", "editor", "treasurer"],
    async ({ user }) => {
      try {
        const json = await request.json().catch(() => null);
        const parsed = CREATE_SCHEMA.safeParse(json);
        if (!parsed.success) return validationFail(parsed.error);

        const actor: DelegateActor = { id: user._id, role: user.role, name: user.name };
        const result = await createDelegate(
          new ObjectId(parsed.data.registrationId),
          {
            delegateName: parsed.data.delegateName,
            phone: parsed.data.phone,
            classification: parsed.data.classification,
            specialPermission: parsed.data.specialPermission,
            specialReason: parsed.data.specialReason,
          },
          actor,
        );

        if (result.result === "duplicate_phone") {
          return fail(409, "duplicate_phone", "A delegate with this phone number already exists in the delegation.");
        }
        if (result.result === "locked") {
          return fail(403, "roster_locked", "Roster edits are locked after 16 February 2027, 23:59 IST.");
        }

        return ok(
          {
            delegateId: result.delegate._id.toHexString(),
            delegateName: result.delegate.delegateName,
            phone: result.delegate.phones[0] ?? null,
            status: result.delegate.status,
            qrToken: result.credentialToken,
            qrActive: true,
          },
          { status: 201 },
        );
      } catch (error) {
        return fromError(error);
      }
    },
  );
}
