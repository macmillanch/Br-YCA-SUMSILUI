import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api-response";
import {
  DELEGATE_SESSION_COOKIE,
  DELEGATE_SESSION_TTL_MS,
  delegateLogin,
} from "@/lib/auth/delegate-auth";
import { toPublicDelegateAccount } from "@/lib/delegate-accounts";
import { isSameOrigin } from "@/lib/auth/require-role";
import { env } from "@/lib/env";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return fail(403, "csrf", "Cross-site request blocked.");
  }
  const result = await delegateLogin(request);
  if ("error" in result) {
    const status = result.code === "rate_limited" ? 429 : result.code === "validation_failed" ? 400 : 401;
    return fail(status, result.code, result.error);
  }
  const response = ok({
    delegate: toPublicDelegateAccount(result.delegate),
    expiresAt: result.expiresAt.toISOString(),
  });
  response.cookies.set(DELEGATE_SESSION_COOKIE, result.token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: "lax",
    path: "/",
    expires: result.expiresAt,
    maxAge: Math.floor(DELEGATE_SESSION_TTL_MS / 1000),
  });
  return response;
}
