/**
 * The login screen is the one page that sends a browser somewhere on request, so
 * the address it was handed is a promise it has to keep: it returns an
 * office-bearer to the screen they were on, and to nowhere else.
 */

/**
 * A screen inside the office area, in the characters such an address is made
 * of. Nothing with a scheme, an authority, a query, an encoded separator or a
 * dot-segment passes, so the parameter can never name a site to hand a signed-in
 * session to — nor carry anything in a URL, which is where the branch's
 * credentials must never appear.
 */
const ADMIN_PATH = /^\/admin(?:\/[\w.~-]+)*$/;

export function safeReturnPath(raw: string | string[] | undefined): string | null {
  if (typeof raw !== "string") return null;
  if (raw.includes("..")) return null;
  return ADMIN_PATH.test(raw) ? raw : null;
}

/** Where to send the browser so that signing in brings it back here. */
export function signInAgainUrl(pathname: string): string {
  const next = safeReturnPath(pathname);
  return next ? `/login?next=${encodeURIComponent(next)}` : "/login";
}
