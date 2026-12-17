import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import { fail, fromError, ok } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { logRegistrationAudit } from "@/lib/registrations";
import type { MeetingCredentialDoc, RegistrationDoc, MealCollectionDoc } from "@/lib/types";

const ALLOWED_ROLES = [
  "super_admin",
  "editor",
  "treasurer",
  "receptionist",
  "registration_office",
] as const;
const WRITE_ROLES = ["editor", "treasurer"] as const;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, ALLOWED_ROLES, async () => {
    try {
      const { id } = await params;
      if (!ObjectId.isValid(id)) {
        return fail(400, "invalid_id", "Invalid delegation ID.");
      }

      const regId = new ObjectId(id);
      const registrationsCol = await collection<RegistrationDoc>(COLLECTIONS.registrations);
      const reg = await registrationsCol.findOne({ _id: regId });
      if (!reg) {
        return fail(404, "not_found", "Delegation group not found.");
      }

      const credentialsCol = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
      const cred = await credentialsCol.findOne({ registrationId: regId, revoked: false });

      const collectionsCol = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);
      const redemptions = await collectionsCol.find({ registrationId: regId }).toArray();

      return ok({
        delegate: {
          id: reg._id.toHexString(),
          orgType: reg.orgType,
          orgName: reg.orgName,
          delegateName: reg.delegateName,
          memberCount: reg.memberCount,
          presidentPhone: reg.presidentPhone,
          gsPhone: reg.gsPhone,
          accommodation: reg.accommodation,
          status: reg.status,
          hasQr: !!cred,
          createdAt: reg.createdAt.toISOString(),
          updatedAt: reg.updatedAt.toISOString(),
        },
        redemptions: redemptions.map((r) => ({
          id: r._id.toHexString(),
          mealSession: r.mealSession,
          mealDate: r.mealDate,
          mealType: r.mealType,
          peopleCount: r.peopleCount,
          remainingCount: r.remainingCount,
          collectedAt: r.collectedAt.toISOString(),
        })),
      });
    } catch (error) {
      return fromError(error);
    }
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, WRITE_ROLES, async (ctx) => {
    try {
      const { id } = await params;
      if (!ObjectId.isValid(id)) {
        return fail(400, "invalid_id", "Invalid delegation ID.");
      }

      const regId = new ObjectId(id);
      const json = await request.json().catch(() => null);
      if (!json || typeof json !== "object") {
        return fail(400, "validation_failed", "Invalid request body.");
      }
      // The delegate count changes only through the registration-office
      // correction workflow, which is reasoned, audited, and guarded against
      // meals already collected. A bare PATCH here would bypass all three.
      if ("memberCount" in json) {
        return fail(
          400,
          "use_correction_workflow",
          "Delegate counts are corrected from the Registration Office with a reason, not edited directly.",
        );
      }

      const updates: Partial<RegistrationDoc> = { updatedAt: new Date() };
      const previousStatus =
        typeof json.status === "string" &&
        ["pending", "confirmed", "waitlisted", "declined"].includes(json.status)
          ? ((
              await (
                await collection<RegistrationDoc>(COLLECTIONS.registrations)
              ).findOne({ _id: regId }, { projection: { status: 1 } })
            )?.status ?? "pending")
          : undefined;
      if (typeof json.status === "string" && ["pending", "confirmed", "waitlisted", "declined"].includes(json.status)) {
        updates.status = json.status;
        updates.statusChangedAt = new Date();
        updates.statusChangedById = ctx.user._id;
      }
      if (typeof json.delegateName === "string" && json.delegateName.trim()) {
        updates.delegateName = json.delegateName.trim();
      }
      if (typeof json.accommodation === "string" && (json.accommodation === "yes" || json.accommodation === "no")) {
        updates.accommodation = json.accommodation;
      }

      const registrationsCol = await collection<RegistrationDoc>(COLLECTIONS.registrations);
      const result = await registrationsCol.updateOne({ _id: regId }, { $set: updates });
      if (result.matchedCount === 0) {
        return fail(404, "not_found", "Delegation group not found.");
      }
      if (updates.status) {
        await logRegistrationAudit(regId, "status_changed", {
          id: ctx.user._id,
          role: ctx.user.role,
          name: ctx.user.name,
        }, { details: { from: previousStatus, to: updates.status } });
      }

      return ok({ success: true });
    } catch (error) {
      return fromError(error);
    }
  });
}
