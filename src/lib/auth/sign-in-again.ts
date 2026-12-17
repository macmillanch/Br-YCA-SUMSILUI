import { signInAgainUrl } from "@/lib/auth/return-path";

/**
 * A call to write something comes back 401 when the session has ended, which is
 * the one thing an office-bearer cannot do anything about from where they are
 * sitting. Nothing they have typed is lost — every form mirrors its own fields to
 * the tab as they go — so the answer is the login screen, and the screen they
 * were thrown out of is the screen they are brought back to.
 *
 * The whole page moves rather than the router, because the next thing that
 * happens is a sign-in, and a browser that has just lost its session should not
 * be trusted to hold anything else from before it.
 */
export function sessionEnded(response: Response): boolean {
  if (response.status !== 401) return false;
  window.location.assign(signInAgainUrl(window.location.pathname));
  return true;
}
