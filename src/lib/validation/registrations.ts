import { z } from "zod";

/**
 * The rules for one delegation's registration, shared by the public form's
 * server action and the tests — a browser copy would drift from this within a
 * week.
 *
 * A branch name and a mobile number are the two things a delegation can be
 * recognised by, so both are folded to a form the database can compare. The
 * name is only normalized, never shortened: "Sumsilui Branch" and "Sumsilui
 * Branch YCA" may be different delegations, and merging them is not this
 * schema's call.
 */

/** Case, width and spacing are typing, not identity. */
export function normalizeOrgName(raw: string): string {
  return raw.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * An Indian mobile number as ten digits, or `null` when it is not one.
 *
 * The country code and a leading trunk zero are accepted because people type
 * them, then dropped so `+91 98765 43210`, `098765 43210` and `9876543210`
 * are the same number to the unique index.
 */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  const local =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(local) ? local : null;
}

/** The non-empty numbers on a submission, normalized and de-duplicated. */
export function normalizedPhones(value: {
  presidentPhone: string;
  gsPhone: string;
}): string[] {
  const numbers = [value.presidentPhone, value.gsPhone]
    .map((number) => normalizePhone(number))
    .filter((number): number is string => number !== null);
  return [...new Set(numbers)];
}

const phone = z
  .string()
  .trim()
  .max(20, "Keep a phone number under 20 characters")
  .optional()
  .default("");

export const REGISTRATION_SCHEMA = z
  .object({
    orgType: z.enum(["branch", "zonal"], {
      errorMap: () => ({ message: "Choose whether this is a branch or a zonal YCA." }),
    }),
    orgName: z
      .string()
      .trim()
      .min(2, "Give the branch or zone its name.")
      .max(120, "Keep the name under 120 characters."),
    delegateName: z
      .string()
      .trim()
      .min(2, "Give the lead delegate's name.")
      .max(120, "Keep the name under 120 characters."),
    memberCount: z.coerce
      .number()
      .int("Use a whole number of members.")
      .min(1, "At least one member is attending.")
      .max(500, "That is more members than this form accepts — contact the office."),
    presidentPhone: phone,
    gsPhone: phone,
    accommodation: z.enum(["yes", "no"], {
      errorMap: () => ({ message: "Say whether the delegation needs accommodation." }),
    }),
    groupLeaderEmail: z
      .string()
      .trim()
      .optional(),
    groupLeaderPassword: z
      .string()
      .min(8, "Group Leader password must be at least 8 characters.")
      .max(128)
      .optional(),
  })
  .refine((data) => {
    if (data.groupLeaderEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.groupLeaderEmail)) {
      return false;
    }
    return true;
  }, {
    path: ["groupLeaderEmail"],
    message: "Enter a valid Group Leader email address.",
  })
  .superRefine((value, issues) => {
    const entries = [
      ["presidentPhone", value.presidentPhone],
      ["gsPhone", value.gsPhone],
    ] as const;

    const given = entries.filter(([, number]) => number !== "");
    if (given.length === 0) {
      issues.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["presidentPhone"],
        message: "Give at least one office-bearer's mobile number.",
      });
      return;
    }

    const seen = new Set<string>();
    for (const [field, number] of given) {
      const normalized = normalizePhone(number);
      if (!normalized) {
        issues.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: "Use a 10-digit Indian mobile number, with +91 if you like.",
        });
        continue;
      }
      if (seen.has(normalized)) {
        issues.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: "That number is already entered for another office-bearer.",
        });
        continue;
      }
      seen.add(normalized);
    }
  });

export type RegistrationInput = z.infer<typeof REGISTRATION_SCHEMA>;

/** The name the unique index compares. */
export function searchNameOf(orgName: string): string {
  return normalizeOrgName(orgName);
}
