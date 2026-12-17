import type { NextRequest } from "next/server";
import { fail, fromError, ok } from "@/lib/api-response";
import { getDelegatePass } from "@/lib/annual-meet";
import { requireDelegate } from "@/lib/auth/delegate-auth";

/**
 * The signed-in delegate's own linked group pass (Phase 4B-4 Step 3):
 * retrieval only. Returns the group's already-issued credential token
 * (decrypted from at-rest encrypted storage) when the office has
 * issued one; never creates a credential. Reissue after a lost copy
 * is handled by the registration office desk.
 */
export async function GET(request: NextRequest) {
  return requireDelegate(request, async (delegate) => {
    try {
      if (!delegate.registrationId) {
        return fail(409, "delegate_not_linked", "This delegate account is not linked to a registration group.");
      }
      const pass = await getDelegatePass(delegate.registrationId, {
        id: delegate._id,
        name: delegate.delegateName,
      });
      return ok(pass);
    } catch (error) {
      return fromError(error);
    }
  });
}
