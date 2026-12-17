import type { NextRequest } from "next/server";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import { fail, fromError, ok } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { registerDelegation } from "@/lib/registrations";
import { REGISTRATION_SCHEMA } from "@/lib/validation/registrations";
import type { MeetingCredentialDoc, RegistrationDoc, MealCollectionDoc } from "@/lib/types";

const ALLOWED_ROLES = ["super_admin", "editor", "treasurer"] as const;

/**
 * Assisted group creation is Registration Office work: the desk role that
 * verifies phones, edits records, corrects counts and issues QR credentials
 * is the role that registers a delegation at the desk. Creating is therefore
 * wider than the admin list above (which stays SA/ED/TR), and still excludes
 * receptionist and food_staff by allowlist.
 */
const CREATE_ROLES = ["super_admin", "editor", "treasurer", "registration_office"] as const;

export async function GET(request: NextRequest) {
  return requireRole(request, ALLOWED_ROLES, async () => {
    try {
      const registrationsCol = await collection<RegistrationDoc>(COLLECTIONS.registrations);
      const credentialsCol = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
      const collectionsCol = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);

      const regs = await registrationsCol.find({}).sort({ createdAt: -1 }).toArray();
      const credentials = await credentialsCol.find({ revoked: false }).toArray();
      const credMap = new Map(credentials.map((c) => [c.registrationId.toHexString(), c]));

      const items = await Promise.all(
        regs.map(async (reg) => {
          const redemptions = await collectionsCol.find({ registrationId: reg._id }).toArray();
          const totalRedeemed = redemptions.reduce((sum, r) => sum + r.peopleCount, 0);
          const hasQr = credMap.has(reg._id.toHexString());

          return {
            id: reg._id.toHexString(),
            orgType: reg.orgType,
            orgName: reg.orgName,
            delegateName: reg.delegateName,
            memberCount: reg.memberCount,
            accommodation: reg.accommodation,
            status: reg.status,
            hasQr,
            totalRedeemed,
            createdAt: reg.createdAt.toISOString(),
          };
        }),
      );

      return ok({ items, total: items.length });
    } catch (error) {
      return fromError(error);
    }
  });
}

export async function POST(request: NextRequest) {
  return requireRole(request, CREATE_ROLES, async () => {
    try {
      const json = await request.json().catch(() => null);
      const parsed = REGISTRATION_SCHEMA.safeParse(json);
      if (!parsed.success) {
        return fail(400, "validation_failed", "Invalid delegation registration data.", parsed.error.flatten().fieldErrors as any);
      }

      const saved = await registerDelegation(parsed.data);
      if (saved.result !== "written") {
        const message =
          saved.result === "duplicate_name"
            ? "A delegation group with this name is already registered."
            : "One of the provided phone numbers is already registered.";
        return fail(409, saved.result, message);
      }

      return ok({ success: true, id: saved.id.toHexString() }, { status: 201 });
    } catch (error) {
      return fromError(error);
    }
  });
}
