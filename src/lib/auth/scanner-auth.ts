import type { NextRequest } from "next/server";
import { fail } from "@/lib/api-response";
import type { AuthContext } from "@/lib/types";
import { csrfBlocked, staffTokenFromRequest } from "./require-role";
import { resolveSession } from "./session";

async function requireFoodStaffRole(
  request: NextRequest,
  unauthenticatedMessage: string,
  forbiddenMessage: string,
  handler: (ctx: AuthContext) => Promise<Response>,
): Promise<Response> {
  const credential = staffTokenFromRequest(request);

  if (credential && csrfBlocked(request, credential.source)) {
    return fail(403, "csrf", "Cross-site request blocked.");
  }

  if (!credential) return fail(401, "unauthenticated", unauthenticatedMessage);

  const ctx = await resolveSession(credential.token);
  if (!ctx) return fail(401, "session_expired", "Your session has expired. Please sign in again.");

  if (ctx.user.role !== "food_staff" && ctx.user.role !== "super_admin") {
    return fail(403, "forbidden", forbiddenMessage);
  }

  return handler(ctx);
}

export async function requireFoodStaff(
  request: NextRequest,
  handler: (ctx: AuthContext) => Promise<Response>,
): Promise<Response> {
  return requireFoodStaffRole(
    request,
    "Please sign in as food staff.",
    "Food scanner access requires food staff or super admin role.",
    handler,
  );
}

/**
 * Kitchen Staff (Master Backend §8): the same `food_staff` account role as
 * the scanner, but gated to the kitchen-count routes only. Server-side this
 * is the whole permission: kitchen accounts cannot reach registration,
 * entitlement, admin, or late-arrival-decision endpoints, which each enforce
 * their own role lists.
 */
export async function requireKitchenStaff(
  request: NextRequest,
  handler: (ctx: AuthContext) => Promise<Response>,
): Promise<Response> {
  return requireFoodStaffRole(
    request,
    "Please sign in as kitchen staff.",
    "Kitchen access requires food staff or super admin role.",
    handler,
  );
}
