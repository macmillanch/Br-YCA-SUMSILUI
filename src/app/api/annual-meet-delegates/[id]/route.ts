import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { z } from "zod";
import {
  updateDelegate,
  removeDelegate,
  type DelegateActor,
} from "@/lib/annual-meet-delegates";

const UPDATE_SCHEMA = z.object({
  delegateName: z.string().trim().min(1).optional(),
  phone: z.string().trim().optional(),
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

        const parsed = UPDATE_SCHEMA.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return validationFail(parsed.error);

        const actor: DelegateActor = { id: user._id, role: user.role, name: user.name };

        // We need registrationId from the delegate - but the URL only has delegate id.
        // The client should send registrationId in the body, or we look it up.
        const body = await request.json().catch(() => null);
        const registrationIdParam = body?.registrationId;
        if (!registrationIdParam || !ObjectId.isValid(registrationIdParam)) {
          return fail(400, "invalid_registration_id", "registrationId is required in body.");
        }

        const result = await updateDelegate(
          new ObjectId(id),
          new ObjectId(registrationIdParam),
          actor,
          parsed.data,
          body?.reason ?? null,
        );

        return ok({
          delegateId: result._id.toHexString(),
          delegateName: result.delegateName,
          phone: result.phones[0] ?? null,
          status: result.status,
          updatedAt: result.updatedAt.toISOString(),
        });
      } catch (error) {
        return fromError(error);
      }
    },
  );
}

export async function DELETE(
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

        const body = await request.json().catch(() => null);
        const registrationIdParam = body?.registrationId;
        const reason = body?.reason ?? null;
        if (!registrationIdParam || !ObjectId.isValid(registrationIdParam)) {
          return fail(400, "invalid_registration_id", "registrationId is required in body.");
        }

        const actor: DelegateActor = { id: user._id, role: user.role, name: user.name };
        await removeDelegate(
          new ObjectId(id),
          new ObjectId(registrationIdParam),
          actor,
          reason,
        );

        return ok({ delegateId: id, removed: true });
      } catch (error) {
        return fromError(error);
      }
    },
  );
}
