import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import {
  generateTemporaryPassword,
  getDelegateAccountById,
  resetDelegatePassword,
  toPublicDelegateAccount,
  toggleNotificationPreference,
  updateDelegateAccountStatus,
} from "@/lib/delegate-accounts";

const MANAGE_ROLES = ["editor", "registration_office"] as const;

const BODY = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set_status"), status: z.enum(["active", "suspended", "revoked"]) }),
  z.object({ action: z.literal("reset_password"), password: z.string().min(10).max(200).optional() }),
  z.object({ action: z.literal("toggle_notifications"), enabled: z.boolean() }),
]);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, MANAGE_ROLES, async () => {
    try {
      const { id } = await params;
      if (!ObjectId.isValid(id)) return fail(400, "invalid_id", "Delegate account ID is invalid.");
      const parsed = BODY.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const delegateId = new ObjectId(id);
      let generatedPassword: string | null = null;

      switch (parsed.data.action) {
        case "set_status":
          await updateDelegateAccountStatus(delegateId, parsed.data.status);
          break;
        case "reset_password":
          generatedPassword = parsed.data.password ? null : generateTemporaryPassword();
          await resetDelegatePassword(delegateId, parsed.data.password ?? generatedPassword!);
          break;
        case "toggle_notifications":
          await toggleNotificationPreference(delegateId, parsed.data.enabled);
          break;
      }

      const account = await getDelegateAccountById(delegateId);
      if (!account) return fail(404, "not_found", "No such delegate account.");
      return ok({
        delegate: toPublicDelegateAccount(account),
        credentials: generatedPassword
          ? { username: account.username, password: generatedPassword, oneTime: true }
          : null,
      });
    } catch (error) {
      return fromError(error);
    }
  });
}
