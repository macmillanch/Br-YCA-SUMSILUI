import { NextResponse, type NextRequest } from "next/server";
import { safeReturnPath } from "@/lib/auth/return-path";

const COOKIE = "yca_session";
const LOGIN_PATH = "/login";

/**
 * Middleware runs on the Edge runtime and cannot reach MongoDB, so this only
 * checks that a cookie exists. The admin layout confirms it resolves; a stale
 * cookie lands on /admin, fails there, and is redirected again with the cookie
 * cleared rather than being trusted.
 *
 * The address the office-bearer was heading for travels as `next` so that one
 * sign-in puts them back at the form they were filling in — with the words they
 * typed, which the browser has been holding in the tab all along.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLogin = pathname === LOGIN_PATH;
  const hasSession = Boolean(request.cookies.get(COOKIE)?.value);

  if (!hasSession && !isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.search = "";
    const next = safeReturnPath(pathname);
    if (next) url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }

  if (hasSession && isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/login"] };
