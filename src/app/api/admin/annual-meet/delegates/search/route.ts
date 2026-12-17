import type { NextRequest } from "next/server";

import { fromError, ok } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { isRegistrationStatus } from "@/lib/registrations";
import { searchDelegations } from "@/lib/registration-workflow";

const SEARCH_ROLES = ["receptionist", "registration_office", "editor", "treasurer"] as const;

/** Desk search: `?q=` matches name/lead/phones, `?status=` narrows the register. */
export async function GET(request: NextRequest) {
  return requireRole(request, SEARCH_ROLES, async ({ user }) => {
    try {
      const url = new URL(request.url);
      const q = url.searchParams.get("q") ?? "";
      const rawStatus = url.searchParams.get("status") ?? undefined;
      const status = rawStatus && isRegistrationStatus(rawStatus) ? rawStatus : undefined;
      const items = await searchDelegations(
        { id: user._id, role: user.role, name: user.name },
        q,
        status,
      );
      return ok({ items, total: items.length });
    } catch (error) {
      return fromError(error);
    }
  });
}
