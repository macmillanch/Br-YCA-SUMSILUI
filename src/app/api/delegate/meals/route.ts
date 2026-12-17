import type { NextRequest } from "next/server";
import { fail, fromError, ok } from "@/lib/api-response";
import { getDelegateMealSummary } from "@/lib/annual-meet";
import { requireDelegate } from "@/lib/auth/delegate-auth";

/**
 * The signed-in delegate's own linked group's meal summary (mapping M1).
 * The registration is taken from the delegate account, never the request,
 * so one group can never read another group's counts.
 */
export async function GET(request: NextRequest) {
  return requireDelegate(request, async (delegate) => {
    try {
      if (!delegate.registrationId) {
        return fail(409, "delegate_not_linked", "This delegate account is not linked to a registration group.");
      }
      const summary = await getDelegateMealSummary(delegate.registrationId);
      return ok(summary);
    } catch (error) {
      return fromError(error);
    }
  });
}
