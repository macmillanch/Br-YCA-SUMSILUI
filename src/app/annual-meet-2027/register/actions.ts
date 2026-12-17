"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { ipOf } from "@/lib/auth/client-ip";
import {
  checkRegistrationThrottle,
  recordRegistrationAttempt,
  registerDelegation,
} from "@/lib/registrations";
import { REGISTRATION_SCHEMA } from "@/lib/validation/registrations";

export type RegistrationState = {
  error?: string;
  fieldErrors?: Record<string, string>;
} | null;

/** The screen the browser lands on once the record is written. */
const SUCCESS_PATH = "/annual-meet-2027/register/success";

/**
 * One delegation's registration.
 *
 * There is no sign-in to hang a rate limit on, so the address that posted is
 * counted in the database before the form is even parsed: a script that sends
 * rubbish is throttled exactly like one that sends a plausible delegation. The
 * honeypot is the cheap first gate, and it answers a bot with the success page
 * so the bot learns nothing about why its submission vanished.
 */
export async function submitRegistration(
  _previous: RegistrationState,
  formData: FormData,
): Promise<RegistrationState> {
  const raw = Object.fromEntries(formData);

  if (typeof raw.website === "string" && raw.website.trim() !== "") {
    redirect(SUCCESS_PATH);
  }

  const requestHeaders = await headers();
  const ip = ipOf({ headers: requestHeaders });

  let throttle: { allowed: boolean; retryAfterSec: number };
  try {
    throttle = await checkRegistrationThrottle(ip);
    // Counted before validation: an invalid submission still cost the server a
    // request, and a limit that only counts successes is no limit at all.
    if (throttle.allowed) await recordRegistrationAttempt(ip);
  } catch (error) {
    console.error("registration throttle could not be read", error);
    return {
      error:
        "Registration is temporarily unavailable. Nothing was recorded — please try again in a moment.",
    };
  }

  if (!throttle.allowed) {
    const minutes = Math.max(1, Math.ceil(throttle.retryAfterSec / 60));
    return {
      error: `Too many attempts from this connection just now. Try again in about ${minutes} minute${
        minutes === 1 ? "" : "s"
      }, or contact the office.`,
    };
  }

  const parsed = REGISTRATION_SCHEMA.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      fieldErrors[field] ??= issue.message;
    }
    return { error: "Some details need attention.", fieldErrors };
  }

  let saved;
  try {
    saved = await registerDelegation(parsed.data);
  } catch (error) {
    console.error("registration could not be saved", error);
    return {
      error:
        "The registration could not be saved just now. Nothing was recorded — please try again, or contact the office if it keeps failing.",
    };
  }

  if (saved.result === "duplicate_name") {
    return {
      error: `"${parsed.data.orgName}" has already registered. If this is a different delegation, contact the office so the old entry can be corrected.`,
      fieldErrors: { orgName: "This branch or zone is already registered." },
    };
  }
  if (saved.result === "duplicate_phone") {
    return {
      error:
        "One of those mobile numbers is already registered for another delegation. Use an office-bearer's own number, or contact the office if the earlier entry is wrong.",
    };
  }

  redirect(SUCCESS_PATH);
}
