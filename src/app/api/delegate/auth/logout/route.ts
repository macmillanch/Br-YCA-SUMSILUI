import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api-response";
import {
  DELEGATE_SESSION_COOKIE,
  delegateCredentialFromRequest,
  destroyDelegateSession,
} from "@/lib/auth/delegate-auth";
import { csrfBlocked } from "@/lib/auth/require-role";

export async function POST(request: NextRequest) {
  const credential = delegateCredentialFromRequest(request);
  if (credential && csrfBlocked(request, credential.source)) {
    return fail(403, "csrf", "Cross-site request blocked.");
  }
  if (credential) await destroyDelegateSession(credential.token).catch(() => undefined);
  const response = ok({ signedOut: true });
  response.cookies.set(DELEGATE_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });
  return response;
}
