import type { NextRequest } from "next/server";
import { fail } from "@/lib/api-response";
import type { AuthContext, Role } from "@/lib/types";
import { SESSION_COOKIE, resolveSession } from "./session";

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * `super_admin` passes every allowlist implicitly, so adding a new role-gated
 * route can never accidentally lock out the account that maintains the site.
 * An empty allowlist therefore means super-admin only.
 */
export function canAccess(role: Role, allowed: readonly Role[]): boolean {
  return role === "super_admin" || allowed.includes(role);
}

/**
 * The cookie is SameSite=Lax, which already blocks cross-site POSTs; this is
 * the second lock. A missing Origin means a non-browser client, which CSRF
 * cannot describe, so it passes.
 */
export function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.nextUrl.host;
  } catch {
    return false;
  }
}

/**
 * The one CSRF rule every cookie-authenticated gate shares: a mutating
 * request whose credential arrived as a cookie (the ambient credential a
 * cross-site form could ride) must be same-origin; a Bearer credential is
 * exempt because no browser attaches someone else's token cross-site.
 * A missing Origin reaches here only from non-browser clients.
 */
export function csrfBlocked(
  request: NextRequest,
  source: "cookie" | "bearer",
): boolean {
  return source === "cookie" && MUTATING.has(request.method) && !isSameOrigin(request);
}

/**
 * The staff session token, however the client presented it. The cookie is the
 * browser session (checked first, so web behaviour is unchanged); the Bearer
 * header is the same token presented explicitly by non-browser clients such as
 * the Flutter staff apps, which cannot rely on ambient cookies. The source is
 * reported because the two are not equally exposed to CSRF: a browser attaches
 * the cookie on its own, while nobody can attach someone else's Bearer token
 * cross-site without first stealing it.
 */
export function staffTokenFromRequest(
  request: NextRequest,
): { token: string; source: "cookie" | "bearer" } | null {
  const cookieToken = request.cookies.get(SESSION_COOKIE)?.value;
  if (cookieToken) return { token: cookieToken, source: "cookie" };

  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    const token = authorization.slice(7).trim();
    if (token) return { token, source: "bearer" };
  }
  return null;
}

/**
 * The single authorisation gate. Every mutating API route goes through here.
 *
 * The same-origin (CSRF) check applies only when the credential arrived as a
 * cookie — the ambient credential a cross-site form could ride. A Bearer
 * token is never attached by a browser on its own, and cross-origin calls
 * carrying one would need a CORS preflight these routes do not grant, so
 * origin-checking them would only break non-browser clients.
 */
export async function requireRole(
  request: NextRequest,
  allowed: readonly Role[],
  handler: (ctx: AuthContext) => Promise<Response>,
): Promise<Response> {
  const credential = staffTokenFromRequest(request);

  if (credential && csrfBlocked(request, credential.source)) {
    return fail(403, "csrf", "Cross-site request blocked.");
  }

  if (!credential) return fail(401, "unauthenticated", "Please sign in.");

  const ctx = await resolveSession(credential.token);
  if (!ctx) return fail(401, "session_expired", "Your session has expired. Please sign in again.");
  if (!canAccess(ctx.user.role, allowed)) {
    return fail(403, "forbidden", "Your role does not allow this action.");
  }

  return handler(ctx);
}
