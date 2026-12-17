import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api-response";
import { isSameOrigin } from "@/lib/auth/require-role";
import { SESSION_COOKIE, destroySession } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token && !isSameOrigin(request)) {
    return fail(403, "csrf", "Cross-site request blocked.");
  }
  if (token) {
    await destroySession(token).catch(() => undefined);
  }

  const response = ok({ success: true });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    expires: new Date(0),
    path: "/",
  });
  return response;
}
