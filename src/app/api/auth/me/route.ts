import type { NextRequest } from "next/server";
import { fail, fromError, ok } from "@/lib/api-response";
import { staffTokenFromRequest } from "@/lib/auth/require-role";
import { resolveSession } from "@/lib/auth/session";
import { toPublicUser } from "@/lib/users";

/**
 * Reads the session directly instead of going through `requireRole`: "who am I"
 * has no allowlist, and `[]` there means super-admin only. The credential may
 * arrive as the web session cookie or as a Bearer token from a staff app.
 */
export async function GET(request: NextRequest) {
  try {
    const credential = staffTokenFromRequest(request);
    if (!credential) return fail(401, "unauthenticated", "Please sign in.");
    const ctx = await resolveSession(credential.token);
    if (!ctx) return fail(401, "session_expired", "Your session has expired.");
    return ok({ user: toPublicUser(ctx.user) });
  } catch (error) {
    return fromError(error);
  }
}
