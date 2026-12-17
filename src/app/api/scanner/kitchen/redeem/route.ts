import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireKitchenStaff } from "@/lib/auth/scanner-auth";
import { z } from "zod";
import {
  getDelegate,
  type DelegateActor,
} from "@/lib/annual-meet-delegates";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import { logDelegateAudit } from "@/lib/annual-meet-delegates";
import { hashQrToken } from "@/lib/annual-meet";
import type { MealCollectionDoc } from "@/lib/types";

const SCHEMA = z.object({
  token: z.string().min(1, "QR token is required."),
  mealSession: z.enum(["18_lunch", "18_dinner", "19_lunch", "19_dinner"], {
    errorMap: () => ({ message: "Invalid meal session." }),
  }),
  idempotencyKey: z.string().min(1, "Idempotency key is required."),
});

/**
 * POST /api/scanner/kitchen/redeem — Individual delegate meal redemption.
 * Kitchen Staff scans an individual delegate QR and the meal is
 * automatically marked as TAKEN. Duplicate scans are rejected.
 *
 * Enforces:
 * - QR credential validation (hash match)
 * - Delegate arrival status must be ARRIVED
 * - No duplicate redemption for same delegate + meal session
 * - Idempotency key for network retry safety
 * - Only four official meal sessions
 */
export async function POST(request: NextRequest) {
  return requireKitchenStaff(request, async (ctx) => {
    try {
      const parsed = SCHEMA.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);

      const { token, mealSession, idempotencyKey } = parsed.data;

      // Idempotency check - prevent duplicate redemption on retry
      const collections = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);
      const existing = await collections.findOne({ idempotencyKey });
      if (existing) {
        return ok({
          success: true,
          redeemed: existing.peopleCount ?? 1,
          duplicate: true,
          transactionId: existing._id.toHexString(),
          message: "ALREADY TAKEN",
        }, { status: 200 });
      }

      // Validate QR token against delegate records
      const tokenHash = hashQrToken(token);
      const delegates = await collection(COLLECTIONS.annualMeetDelegates);
      const delegate = await delegates.findOne({
        qrTokenHash: tokenHash,
        qrTokenRevoked: false,
      });

      if (!delegate) {
        return ok({
          success: false,
          reason: "invalid_qr",
          message: "INVALID QR CODE",
        }, { status: 200 });
      }

      // Check arrival status
      if (delegate.arrivalStatus !== "ARRIVED") {
        return ok({
          success: false,
          reason: "not_arrived",
          message: delegate.arrivalStatus === "NOT_ARRIVED"
            ? "NOT ELIGIBLE — NOT ARRIVED"
            : "NOT CLEARED FOR MEAL",
        }, { status: 200 });
      }

      // Check if already redeemed for this session
      const existingRedemption = await collections.findOne({
        delegateId: delegate._id,
        mealSession,
      });

      if (existingRedemption) {
        // Record duplicate attempt but don't create a new redemption
        return ok({
          success: false,
          reason: "already_taken",
          message: "ALREADY TAKEN",
          redeemedAt: existingRedemption.collectedAt?.toISOString(),
          duplicate: true,
        }, { status: 200 });
      }

      // Record the redemption atomically
      const now = new Date();
      const redemptionDoc: MealCollectionDoc = {
        _id: new ObjectId(),
        registrationId: delegate.registrationId,
        credentialId: delegate._id,
        mealSession,
        mealDate: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
        mealType: mealSession.includes("lunch") ? "lunch" : "dinner",
        peopleCount: 1,
        remainingCount: 0,
        collectedAt: now,
        collectedById: ctx.user._id,
        idempotencyKey,
      };

      await collections.insertOne(redemptionDoc);

      // Log the redemption
      const actor: DelegateActor = { id: ctx.user._id, role: ctx.user.role, name: ctx.user.name };
      await logDelegateAudit(delegate.registrationId, delegate._id, "meal_count_recorded", actor, {
        details: {
          mealSession,
          redemptionId: redemptionDoc._id.toHexString(),
          delegateName: delegate.delegateName,
        },
        now,
      });

      return ok({
        success: true,
        redeemed: 1,
        duplicate: false,
        transactionId: redemptionDoc._id.toHexString(),
        delegateName: delegate.delegateName,
        delegation: delegate.orgName,
        mealSession,
        collectedAt: now.toISOString(),
        message: "MEAL TAKEN SUCCESSFULLY",
      }, { status: 200 });
    } catch (error) {
      return fromError(error);
    }
  });
}
