import { createHash, randomBytes } from "node:crypto";
import { MongoServerError, ObjectId } from "mongodb";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import type {
  MealCollectionDoc,
  MealEntitlementDoc,
  MealSessionKey,
  MeetingCredentialDoc,
  RegistrationAuditDoc,
  RegistrationDoc,
  Role,
} from "@/lib/types";
import { ApiError } from "@/lib/api-response";
import { decryptQrToken, encryptQrToken } from "@/lib/qr-token-crypto";

export const MEAL_SESSIONS = [
  { id: "18_lunch" as MealSessionKey, date: "2027-02-18", mealType: "lunch" as const, title: "18 February – Lunch", day: 1 },
  { id: "18_dinner" as MealSessionKey, date: "2027-02-18", mealType: "dinner" as const, title: "18 February – Dinner", day: 1 },
  { id: "19_lunch" as MealSessionKey, date: "2027-02-19", mealType: "lunch" as const, title: "19 February – Lunch", day: 2 },
  { id: "19_dinner" as MealSessionKey, date: "2027-02-19", mealType: "dinner" as const, title: "19 February – Dinner", day: 2 },
] as const;

export function isValidMealSession(session: string): session is MealSessionKey {
  return MEAL_SESSIONS.some((s) => s.id === session);
}

export function generateOpaqueToken(): string {
  return `yca_qr_${randomBytes(32).toString("base64url")}`;
}

export function hashQrToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function getOrCreateActiveCredential(
  registrationId: ObjectId,
  now = new Date(),
): Promise<{ credentialId: ObjectId; token?: string; created: boolean }> {
  const credentials = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
  const existing = await credentials.findOne({ registrationId, revoked: false });
  if (existing) {
    return {
      credentialId: existing._id,
      token: decryptQrToken(existing.tokenEnc) ?? undefined,
      created: false,
    };
  }

  const token = generateOpaqueToken();
  const doc: MeetingCredentialDoc = {
    _id: new ObjectId(),
    registrationId,
    tokenHash: hashQrToken(token),
    tokenEnc: encryptQrToken(token),
    revoked: false,
    issuedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await credentials.insertOne(doc);
    return { credentialId: doc._id, token, created: true };
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      const raced = await credentials.findOne({ registrationId, revoked: false });
      if (raced) {
        return {
          credentialId: raced._id,
          token: decryptQrToken(raced.tokenEnc) ?? undefined,
          created: false,
        };
      }
    }
    throw error;
  }
}

/**
 * The group's existing active credential, if any — never creates one.
 * The token is returned only when it was stored encrypted at issuance
 * (QR_TOKEN_ENCRYPTION_KEY configured); otherwise null (reprint of a
 * legacy credential is unavailable and requires office reissue).
 */
export async function getExistingActiveCredential(
  registrationId: ObjectId,
): Promise<{ credentialId: ObjectId; token: string | null } | null> {
  const credentials = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
  const existing = await credentials.findOne({ registrationId, revoked: false });
  if (!existing) return null;
  return { credentialId: existing._id, token: decryptQrToken(existing.tokenEnc) };
}

/** Audit row for QR credential lifecycle events (issue/retrieve/reissue/download). */
export async function logQrCredentialAudit(input: {
  registrationId: ObjectId;
  action: RegistrationAuditDoc["action"];
  actorId: ObjectId | null;
  actorRole: Role | null;
  actorName: string | null;
  credentialId: ObjectId;
  via: string;
  now?: Date;
}): Promise<void> {
  const audit = await collection<RegistrationAuditDoc>(COLLECTIONS.registrationAudit);
  await audit.insertOne({
    _id: new ObjectId(),
    registrationId: input.registrationId,
    action: input.action,
    actorId: input.actorId,
    actorRole: input.actorRole,
    actorName: input.actorName,
    reason: null,
    details: { credentialId: input.credentialId.toHexString(), via: input.via },
    createdAt: input.now ?? new Date(),
  });
}

export async function revokeAndRegenerateCredential(
  registrationId: ObjectId,
  revokedById?: ObjectId | null,
  now = new Date(),
): Promise<{ credentialId: ObjectId; token: string }> {
  const credentials = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
  await credentials.updateMany(
    { registrationId, revoked: false },
    { $set: { revoked: true, revokedAt: now, revokedById: revokedById ?? null, updatedAt: now } },
  );

  const token = generateOpaqueToken();
  const doc: MeetingCredentialDoc = {
    _id: new ObjectId(),
    registrationId,
    tokenHash: hashQrToken(token),
    tokenEnc: encryptQrToken(token),
    revoked: false,
    issuedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await credentials.insertOne(doc);
  return { credentialId: doc._id, token };
}

export type VerifiedGroupInfo = {
  registrationId: string;
  orgName: string;
  orgType: string;
  delegateName: string;
  memberCount: number;
  mealSession: MealSessionKey;
  alreadyCollected: number;
  remainingEntitlement: number;
};

export async function verifyQrToken(
  token: string,
  mealSession: string,
): Promise<VerifiedGroupInfo> {
  if (!isValidMealSession(mealSession)) {
    throw new ApiError(400, "invalid_session", "Invalid meal session.");
  }

  const credentials = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
  const cred = await credentials.findOne({ tokenHash: hashQrToken(token), revoked: false });
  if (!cred) {
    throw new ApiError(404, "invalid_qr", "QR credential is invalid or has been revoked.");
  }

  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const reg = await registrations.findOne({ _id: cred.registrationId });
  if (!reg) {
    throw new ApiError(404, "group_not_found", "Delegation group not found.");
  }

  const entitlements = await collection<MealEntitlementDoc>(COLLECTIONS.mealEntitlements);
  const ent = await entitlements.findOne({ registrationId: reg._id, mealSession });
  const alreadyCollected = ent?.redeemedCount ?? 0;
  const memberCount = reg.memberCount;
  const remainingEntitlement = Math.max(0, memberCount - alreadyCollected);

  return {
    registrationId: reg._id.toHexString(),
    orgName: reg.orgName,
    orgType: reg.orgType,
    delegateName: reg.delegateName,
    memberCount,
    mealSession,
    alreadyCollected,
    remainingEntitlement,
  };
}

export type RedeemInput = {
  token: string;
  mealSession: string;
  quantity: number;
  staffId: ObjectId;
  idempotencyKey: string;
};

export type RedeemResult = {
  success: boolean;
  redeemed: number;
  totalCollected: number;
  memberCount: number;
  remainingEntitlement: number;
  transactionId: string;
};

/**
 * ATOMIC CONCURRENCY-SAFE REDEMPTION
 *
 * Uses MongoDB atomic findOneAndUpdate with conditional `$lte` check on `redeemedCount`
 * against `memberCount - quantity`, ensuring absolute safety against concurrent scanners.
 * Commits the entitlement update and inserts the transaction ledger record, supporting
 * idempotency, retries, rollbacks, and partial redemptions.
 */
export async function redeemMeal(input: RedeemInput, now = new Date()): Promise<RedeemResult> {
  const { token, mealSession, quantity, staffId, idempotencyKey } = input;

  if (!isValidMealSession(mealSession)) {
    throw new ApiError(400, "invalid_session", "Invalid meal session.");
  }

  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new ApiError(400, "invalid_quantity", "Redemption quantity must be a positive integer.");
  }

  if (!idempotencyKey || typeof idempotencyKey !== "string") {
    throw new ApiError(400, "missing_idempotency", "Idempotency key is required.");
  }

  const collections = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);
  const entitlementsCol = await collection<MealEntitlementDoc>(COLLECTIONS.mealEntitlements);

  // 1. Idempotency Check
  const existingRedemption = await collections.findOne({ idempotencyKey });
  if (existingRedemption) {
    const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
    const reg = await registrations.findOne({ _id: existingRedemption.registrationId });
    const memberCount = reg?.memberCount ?? existingRedemption.peopleCount;
    const ent = await entitlementsCol.findOne({ registrationId: existingRedemption.registrationId, mealSession });
    const totalCollected = ent?.redeemedCount ?? existingRedemption.peopleCount;
    return {
      success: true,
      redeemed: existingRedemption.peopleCount,
      totalCollected,
      memberCount,
      remainingEntitlement: Math.max(0, memberCount - totalCollected),
      transactionId: existingRedemption._id.toHexString(),
    };
  }

  // 2. Verify Credential
  const credentials = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
  const cred = await credentials.findOne({ tokenHash: hashQrToken(token), revoked: false });
  if (!cred) {
    throw new ApiError(404, "invalid_qr", "QR credential is invalid or has been revoked.");
  }

  // 3. Verify Registration
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const reg = await registrations.findOne({ _id: cred.registrationId });
  if (!reg) {
    throw new ApiError(404, "group_not_found", "Delegation group not found.");
  }

  const memberCount = reg.memberCount;
  const sessionConfig = MEAL_SESSIONS.find((s) => s.id === mealSession)!;

  if (quantity > memberCount) {
    throw new ApiError(
      400,
      "over_entitlement",
      `Requested quantity (${quantity}) exceeds remaining entitlement (${memberCount}/${memberCount}).`,
    );
  }

  // 4. Atomic Conditional Entitlement Update
  // Guaranteed atomic execution boundary preventing over-redemption under concurrent scans.
  // The upsert can lose an insert race (11000 on the unique
  // {registrationId, mealSession} index) when two scanners create the entitlement
  // document at the same moment in different processes; retry so the next pass
  // matches the now-existing document conditionally instead of misreporting
  // over-entitlement. Any other error is real and propagates.
  let updatedEntitlement;
  for (let attempt = 0; attempt < 5 && !updatedEntitlement; attempt += 1) {
    try {
      updatedEntitlement = await entitlementsCol.findOneAndUpdate(
        {
          registrationId: reg._id,
          mealSession,
          $or: [
            { redeemedCount: { $lte: memberCount - quantity } },
            { redeemedCount: { $exists: false } }
          ]
        },
        {
          $inc: { redeemedCount: quantity },
          $setOnInsert: { entitledCount: memberCount, registrationId: reg._id, mealSession },
          $set: { updatedAt: now }
        },
        {
          upsert: true,
          returnDocument: "after"
        }
      );
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) {
        updatedEntitlement = null;
        continue;
      }
      throw error;
    }
  }

  if (!updatedEntitlement) {
    const currentEnt = await entitlementsCol.findOne({ registrationId: reg._id, mealSession });
    const alreadyCollected = currentEnt?.redeemedCount ?? 0;
    const remaining = Math.max(0, memberCount - alreadyCollected);
    if (remaining >= quantity) {
      throw new ApiError(
        409,
        "concurrent_conflict",
        "This redemption collided with a simultaneous scan — please retry.",
      );
    }
    throw new ApiError(
      400,
      "over_entitlement",
      `Requested quantity (${quantity}) exceeds remaining entitlement (${remaining}/${memberCount}).`,
    );
  }

  const totalCollected = updatedEntitlement.redeemedCount;

  // 4b. Delegate-count correction race revalidation. The conditional update
  // above used the memberCount read in step 3; a Registration Office
  // correction may have lowered the entitlement since. Re-read both counters
  // and undo our increment if it no longer fits — the correction itself is
  // guarded by the same invariant, so one of the two linearizes first and
  // the entitlement counter can never exceed the corrected delegate count.
  const freshReg = await registrations.findOne({ _id: reg._id });
  const freshEnt = await entitlementsCol.findOne({
    registrationId: reg._id,
    mealSession,
  });
  const effectiveLimit = Math.min(
    freshReg?.memberCount ?? memberCount,
    freshEnt?.entitledCount ?? memberCount,
  );
  if (totalCollected > effectiveLimit) {
    await entitlementsCol.updateOne(
      { registrationId: reg._id, mealSession },
      { $inc: { redeemedCount: -quantity }, $set: { updatedAt: now } },
    ).catch(() => undefined);
    const remainingBefore = Math.max(0, effectiveLimit - (totalCollected - quantity));
    throw new ApiError(
      400,
      "over_entitlement",
      `Requested quantity (${quantity}) exceeds remaining entitlement (${remainingBefore}/${effectiveLimit}).`,
    );
  }
  const remainingEntitlement = Math.max(0, effectiveLimit - totalCollected);

  // 5. Insert Transaction Ledger Entry
  const doc: MealCollectionDoc = {
    _id: new ObjectId(),
    registrationId: reg._id,
    credentialId: cred._id,
    mealSession,
    mealDate: sessionConfig.date,
    mealType: sessionConfig.mealType,
    peopleCount: quantity,
    remainingCount: remainingEntitlement,
    collectedAt: now,
    collectedById: staffId,
    idempotencyKey,
    actualCount: quantity,
    permittedCount: quantity,
    excessCount: 0,
    countSource: "scanner_redemption",
    recordStatus: "recorded",
  };

  try {
    await collections.insertOne(doc);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      const duplicate = await collections.findOne({ idempotencyKey });
      if (duplicate) {
        // A concurrent scan with the same idempotency key already recorded this
        // redemption — and already counted it once. Undo our own increment so
        // the entitlement is not double-counted, then report the stored total.
        await entitlementsCol.updateOne(
          { registrationId: reg._id, mealSession },
          { $inc: { redeemedCount: -quantity }, $set: { updatedAt: now } }
        ).catch(() => undefined);
        const freshEnt = await entitlementsCol.findOne({ registrationId: reg._id, mealSession });
        const freshTotal = freshEnt?.redeemedCount ?? duplicate.peopleCount;
        return {
          success: true,
          redeemed: duplicate.peopleCount,
          totalCollected: freshTotal,
          memberCount: effectiveLimit,
          remainingEntitlement: Math.max(0, effectiveLimit - freshTotal),
          transactionId: duplicate._id.toHexString(),
        };
      }
    }
    // Rollback entitlement increment if ledger insert fails
    await entitlementsCol.updateOne(
      { registrationId: reg._id, mealSession },
      { $inc: { redeemedCount: -quantity }, $set: { updatedAt: now } }
    ).catch(() => undefined);
    throw error;
  }

  return {
    success: true,
    redeemed: quantity,
    totalCollected,
    memberCount: effectiveLimit,
    remainingEntitlement,
    transactionId: doc._id.toHexString(),
  };
}

/**
 * Kitchen meal counts (Master Backend §6–§9).
 *
 * Unlike scanner redemption — where staff enter the quantity actually served
 * and an over-entitlement request is refused — a kitchen count records the
 * physical headcount presented. The server splits it into the permitted
 * quantity (bounded by the group's remaining entitlement for that one meal
 * session) and the excess, which is recorded but never served under the
 * group's entitlement and never raises the limit. Only the permitted part
 * moves the entitlement counter, atomically and conditionally, so concurrent
 * counters cannot exceed the registered limit.
 */
export function computePermittedCount(
  actualCount: number,
  remainingEntitlement: number,
): { permittedCount: number; excessCount: number } {
  const remaining = Math.max(0, Math.floor(remainingEntitlement));
  const permittedCount = Math.min(Math.max(0, Math.floor(actualCount)), remaining);
  return { permittedCount, excessCount: Math.max(0, Math.floor(actualCount)) - permittedCount };
}

export type KitchenMealCountResult = {
  success: true;
  transactionId: string;
  registrationId: string;
  mealSession: MealSessionKey;
  actualCount: number;
  permittedCount: number;
  excessCount: number;
  registeredLimit: number;
  totalPermittedCollected: number;
  remainingEntitlement: number;
  recordedAt: string;
};

export type KitchenMealCountInput = {
  token: string;
  mealSession: string;
  actualCount: number;
  staffId: ObjectId;
  idempotencyKey: string;
};

async function insertMealAudit(
  registrationId: ObjectId,
  action: RegistrationAuditDoc["action"],
  actorId: ObjectId | null,
  actorRole: Role | null,
  actorName: string | null,
  details: Record<string, unknown>,
  now: Date,
  reason: string | null = null,
): Promise<void> {
  try {
    const audit = await collection<RegistrationAuditDoc>(COLLECTIONS.registrationAudit);
    await audit.insertOne({
      _id: new ObjectId(),
      registrationId,
      action,
      actorId,
      actorRole,
      actorName,
      reason,
      details,
      createdAt: now,
    });
  } catch {
    // The ledger row itself is the count's audit record; a failed secondary
    // audit write must not fail a count that is already safely recorded.
  }
}

function kitchenResultFromDoc(
  doc: MealCollectionDoc,
  registeredLimit: number,
  totalPermittedCollected: number,
): KitchenMealCountResult {
  const actualCount = doc.actualCount ?? doc.peopleCount;
  const permittedCount = doc.permittedCount ?? doc.peopleCount;
  return {
    success: true,
    transactionId: doc._id.toHexString(),
    registrationId: doc.registrationId.toHexString(),
    mealSession: doc.mealSession,
    actualCount,
    permittedCount,
    excessCount: doc.excessCount ?? Math.max(0, actualCount - permittedCount),
    registeredLimit,
    totalPermittedCollected,
    remainingEntitlement: Math.max(0, registeredLimit - totalPermittedCollected),
    recordedAt: doc.collectedAt.toISOString(),
  };
}

export async function recordKitchenMealCount(
  input: KitchenMealCountInput,
  now = new Date(),
): Promise<KitchenMealCountResult> {
  const { token, mealSession, actualCount, staffId, idempotencyKey } = input;

  if (!isValidMealSession(mealSession)) {
    throw new ApiError(400, "invalid_session", "Invalid meal session.");
  }
  if (!Number.isInteger(actualCount) || actualCount < 1 || actualCount > 5000) {
    throw new ApiError(400, "invalid_count", "Actual people counted must be a whole number from 1 to 5000.");
  }
  if (!idempotencyKey || typeof idempotencyKey !== "string") {
    throw new ApiError(400, "missing_idempotency", "Idempotency key is required.");
  }

  const collectionsCol = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);
  const entitlementsCol = await collection<MealEntitlementDoc>(COLLECTIONS.mealEntitlements);
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);

  const existing = await collectionsCol.findOne({ idempotencyKey });
  if (existing) {
    const reg = await registrations.findOne({ _id: existing.registrationId });
    const ent = await entitlementsCol.findOne({ registrationId: existing.registrationId, mealSession: existing.mealSession });
    const limit = Math.min(reg?.memberCount ?? existing.peopleCount, ent?.entitledCount ?? reg?.memberCount ?? existing.peopleCount);
    return kitchenResultFromDoc(existing, limit, ent?.redeemedCount ?? existing.peopleCount);
  }

  const credentials = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
  const cred = await credentials.findOne({ tokenHash: hashQrToken(token), revoked: false });
  if (!cred) {
    throw new ApiError(404, "invalid_qr", "QR credential is invalid or has been revoked.");
  }
  const reg0 = await registrations.findOne({ _id: cred.registrationId });
  if (!reg0) {
    throw new ApiError(404, "group_not_found", "Delegation group not found.");
  }
  const sessionConfig = MEAL_SESSIONS.find((s) => s.id === mealSession)!;

  // Conditionally claim the permitted part of the entitlement. Concurrent
  // counters that lose the race recompute against the fresh remaining count
  // and still record their full actual headcount (with a smaller permitted
  // part, possibly zero) instead of being refused outright.
  let permittedCount = -1;
  let entitledLimit = reg0.memberCount;
  let claimedEntitlement: MealEntitlementDoc | null = null;
  for (let attempt = 0; attempt < 6 && permittedCount < 0; attempt += 1) {
    const freshReg = await registrations.findOne({ _id: reg0._id });
    if (!freshReg) throw new ApiError(404, "group_not_found", "Delegation group not found.");
    const ent = await entitlementsCol.findOne({ registrationId: freshReg._id, mealSession });
    entitledLimit = Math.min(freshReg.memberCount, ent?.entitledCount ?? freshReg.memberCount);
    const remainingNow = Math.max(0, entitledLimit - (ent?.redeemedCount ?? 0));
    const candidate = computePermittedCount(actualCount, remainingNow).permittedCount;
    if (candidate === 0) {
      permittedCount = 0;
      claimedEntitlement = ent;
      break;
    }
    try {
      const updated = await entitlementsCol.findOneAndUpdate(
        {
          registrationId: freshReg._id,
          mealSession,
          $or: [
            { redeemedCount: { $lte: entitledLimit - candidate } },
            { redeemedCount: { $exists: false } },
          ],
        },
        {
          $inc: { redeemedCount: candidate },
          $setOnInsert: { entitledCount: freshReg.memberCount, registrationId: freshReg._id, mealSession },
          $set: { updatedAt: now },
        },
        { upsert: true, returnDocument: "after" },
      );
      if (updated) {
        permittedCount = candidate;
        claimedEntitlement = updated;
        break;
      }
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) continue;
      throw error;
    }
  }
  if (permittedCount < 0) {
    throw new ApiError(409, "concurrent_conflict", "This count collided with a simultaneous count — please resubmit with a new idempotency key.");
  }
  const excessCount = actualCount - permittedCount;

  // Delegate-count correction race revalidation (mirrors redeemMeal): if a
  // correction lowered the limit under our claim, undo and refuse safely.
  // No ledger row exists yet under this idempotency key, so a retry is safe.
  const freshReg2 = await registrations.findOne({ _id: reg0._id });
  const freshEnt2 = await entitlementsCol.findOne({ registrationId: reg0._id, mealSession });
  const effectiveLimit = Math.min(freshReg2?.memberCount ?? entitledLimit, freshEnt2?.entitledCount ?? entitledLimit);
  const totalAfterClaim = freshEnt2?.redeemedCount ?? permittedCount;
  if (totalAfterClaim > effectiveLimit) {
    if (permittedCount > 0) {
      await entitlementsCol.updateOne(
        { registrationId: reg0._id, mealSession },
        { $inc: { redeemedCount: -permittedCount }, $set: { updatedAt: now } },
      ).catch(() => undefined);
    }
    throw new ApiError(409, "concurrent_conflict", "This count collided with a simultaneous entitlement correction — please resubmit.");
  }
  entitledLimit = effectiveLimit;
  void claimedEntitlement;

  const doc: MealCollectionDoc = {
    _id: new ObjectId(),
    registrationId: reg0._id,
    credentialId: cred._id,
    mealSession,
    mealDate: sessionConfig.date,
    mealType: sessionConfig.mealType,
    peopleCount: permittedCount,
    remainingCount: Math.max(0, entitledLimit - totalAfterClaim),
    collectedAt: now,
    collectedById: staffId,
    idempotencyKey,
    actualCount,
    permittedCount,
    excessCount,
    countSource: "kitchen_count",
    recordStatus: "recorded",
  };

  try {
    await collectionsCol.insertOne(doc);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      const duplicate = await collectionsCol.findOne({ idempotencyKey });
      if (duplicate) {
        if (permittedCount > 0) {
          await entitlementsCol.updateOne(
            { registrationId: reg0._id, mealSession },
            { $inc: { redeemedCount: -permittedCount }, $set: { updatedAt: now } },
          ).catch(() => undefined);
        }
        const ent = await entitlementsCol.findOne({ registrationId: duplicate.registrationId, mealSession: duplicate.mealSession });
        const reg = await registrations.findOne({ _id: duplicate.registrationId });
        const limit = Math.min(reg?.memberCount ?? entitledLimit, ent?.entitledCount ?? reg?.memberCount ?? entitledLimit);
        return kitchenResultFromDoc(duplicate, limit, ent?.redeemedCount ?? duplicate.peopleCount);
      }
    }
    if (permittedCount > 0) {
      await entitlementsCol.updateOne(
        { registrationId: reg0._id, mealSession },
        { $inc: { redeemedCount: -permittedCount }, $set: { updatedAt: now } },
      ).catch(() => undefined);
    }
    throw error;
  }

  await insertMealAudit(reg0._id, "meal_count_recorded", staffId, "food_staff", null, {
    transactionId: doc._id.toHexString(),
    mealSession,
    actualCount,
    permittedCount,
    excessCount,
  }, now);

  return kitchenResultFromDoc(doc, entitledLimit, totalAfterClaim);
}

export type MealCountRecord = {
  transactionId: string;
  registrationId: string;
  credentialId: string;
  mealSession: MealSessionKey;
  mealDate: string;
  mealType: "lunch" | "dinner";
  actualCount: number;
  permittedCount: number;
  excessCount: number;
  remainingCount: number;
  collectedAt: string;
  collectedById: string | null;
  countSource: string;
  recordStatus: string;
  idempotencyKey: string;
};

export function toMealCountRecord(doc: MealCollectionDoc): MealCountRecord {
  const actualCount = doc.actualCount ?? doc.peopleCount;
  const permittedCount = doc.permittedCount ?? doc.peopleCount;
  return {
    transactionId: doc._id.toHexString(),
    registrationId: doc.registrationId.toHexString(),
    credentialId: doc.credentialId.toHexString(),
    mealSession: doc.mealSession,
    mealDate: doc.mealDate,
    mealType: doc.mealType,
    actualCount,
    permittedCount,
    excessCount: doc.excessCount ?? Math.max(0, actualCount - permittedCount),
    remainingCount: doc.remainingCount,
    collectedAt: doc.collectedAt.toISOString(),
    collectedById: doc.collectedById?.toHexString() ?? null,
    countSource: doc.countSource ?? "scanner_redemption",
    recordStatus: doc.recordStatus ?? "recorded",
    idempotencyKey: doc.idempotencyKey,
  };
}

export async function getMealCountById(transactionId: ObjectId): Promise<MealCollectionDoc | null> {
  const collectionsCol = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);
  return collectionsCol.findOne({ _id: transactionId });
}

export async function listMealCounts(input: {
  registrationId?: ObjectId;
  mealSession?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: MealCountRecord[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(input.limit ?? 20)));
  const filter: Record<string, unknown> = {};
  if (input.registrationId) filter.registrationId = input.registrationId;
  if (input.mealSession) {
    if (!isValidMealSession(input.mealSession)) {
      throw new ApiError(400, "invalid_session", "Invalid meal session.");
    }
    filter.mealSession = input.mealSession;
  }
  const collectionsCol = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);
  const total = await collectionsCol.countDocuments(filter as never);
  const docs = await collectionsCol.find(filter as never).sort({ collectedAt: -1 }).skip((page - 1) * limit).limit(limit).toArray();
  return { items: docs.map(toMealCountRecord), total, page, limit };
}

/**
 * Authorized correction of one recorded count (Master Backend §9). The
 * ledger row keeps its original actual/permitted values; only the permitted
 * delta moves the entitlement counter, conditionally, so a correction can
 * never strand the counter above the registered limit.
 */
export async function correctMealCount(
  input: {
    transactionId: string;
    actualCount: number;
    reason: string;
    actorId: ObjectId | null;
    actorRole: Role;
    actorName: string;
  },
  now = new Date(),
): Promise<KitchenMealCountResult> {
  if (!ObjectId.isValid(input.transactionId)) {
    throw new ApiError(404, "meal_count_not_found", "No such meal count record.");
  }
  if (!Number.isInteger(input.actualCount) || input.actualCount < 1 || input.actualCount > 5000) {
    throw new ApiError(400, "invalid_count", "Actual people counted must be a whole number from 1 to 5000.");
  }
  const reason = input.reason.trim();
  if (reason.length < 3) {
    throw new ApiError(400, "missing_reason", "Give a reason for correcting this count.");
  }

  const collectionsCol = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);
  const entitlementsCol = await collection<MealEntitlementDoc>(COLLECTIONS.mealEntitlements);
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);

  const doc = await collectionsCol.findOne({ _id: new ObjectId(input.transactionId) });
  if (!doc) throw new ApiError(404, "meal_count_not_found", "No such meal count record.");
  if (doc.recordStatus === "cancelled") {
    throw new ApiError(409, "count_cancelled", "A cancelled count cannot be corrected.");
  }
  const reg = await registrations.findOne({ _id: doc.registrationId });
  if (!reg) throw new ApiError(404, "group_not_found", "Delegation group not found.");
  const ent = await entitlementsCol.findOne({ registrationId: doc.registrationId, mealSession: doc.mealSession });
  const entitledLimit = Math.min(reg.memberCount, ent?.entitledCount ?? reg.memberCount);

  const oldActual = doc.actualCount ?? doc.peopleCount;
  const oldPermitted = doc.permittedCount ?? doc.peopleCount;
  const redeemedByOthers = Math.max(0, (ent?.redeemedCount ?? oldPermitted) - oldPermitted);
  const maxPermitted = Math.max(0, entitledLimit - redeemedByOthers);
  const newPermitted = Math.min(input.actualCount, maxPermitted);
  const newExcess = input.actualCount - newPermitted;
  const delta = newPermitted - oldPermitted;

  let redeemedAfter = ent?.redeemedCount ?? oldPermitted;
  if (delta > 0) {
    const updated = await entitlementsCol.findOneAndUpdate(
      {
        registrationId: doc.registrationId,
        mealSession: doc.mealSession,
        $or: [
          { redeemedCount: { $lte: entitledLimit - delta } },
          { redeemedCount: { $exists: false } },
        ],
      },
      {
        $inc: { redeemedCount: delta },
        $setOnInsert: { entitledCount: reg.memberCount, registrationId: doc.registrationId, mealSession: doc.mealSession },
        $set: { updatedAt: now },
      },
      { upsert: true, returnDocument: "after" },
    );
    if (!updated) {
      throw new ApiError(409, "concurrent_conflict", "This correction collided with a simultaneous count — please retry.");
    }
    redeemedAfter = updated.redeemedCount;
  } else if (delta < 0) {
    const result = await entitlementsCol.updateOne(
      { registrationId: doc.registrationId, mealSession: doc.mealSession, redeemedCount: { $gte: oldPermitted } },
      { $inc: { redeemedCount: delta }, $set: { updatedAt: now } },
    );
    if (result.matchedCount === 0) {
      throw new ApiError(409, "concurrent_conflict", "This correction collided with a simultaneous count — please retry.");
    }
    redeemedAfter = Math.max(0, (ent?.redeemedCount ?? oldPermitted) + delta);
  }

  const updatedDoc = await collectionsCol.findOneAndUpdate(
    { _id: doc._id },
    {
      $set: {
        actualCount: input.actualCount,
        permittedCount: newPermitted,
        excessCount: newExcess,
        peopleCount: newPermitted,
        remainingCount: Math.max(0, entitledLimit - redeemedAfter),
        recordStatus: "corrected",
        correctedAt: now,
        correctedById: input.actorId,
        correctionReason: reason,
        ...(doc.originalActualCount === undefined
          ? { originalActualCount: oldActual, originalPermittedCount: oldPermitted }
          : {}),
      },
    },
    { returnDocument: "after" },
  );
  if (!updatedDoc) throw new ApiError(404, "meal_count_not_found", "No such meal count record.");

  await insertMealAudit(doc.registrationId, "meal_count_corrected", input.actorId, input.actorRole, input.actorName, {
    transactionId: doc._id.toHexString(),
    mealSession: doc.mealSession,
    before: { actualCount: oldActual, permittedCount: oldPermitted },
    after: { actualCount: input.actualCount, permittedCount: newPermitted, excessCount: newExcess },
  }, now, reason);

  return kitchenResultFromDoc(updatedDoc, entitledLimit, redeemedAfter);
}

/**
 * Public, read-only Annual Meet figures (Master Backend §12). Only approved
 * aggregates are returned: confirmed group/delegate totals and per-session
 * people counted. No names, phone numbers, account identifiers, staff
 * records, or audit details ever leave through this function.
 */
export async function getPublicMealCounts(): Promise<{
  label: string;
  note: string;
  groupsRegistered: number;
  registeredDelegates: number;
  sessions: {
    id: MealSessionKey;
    title: string;
    date: string;
    mealType: "lunch" | "dinner";
    peopleCounted: number;
    actualPresented: number;
  }[];
  lastUpdatedAt: string | null;
}> {
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const confirmed = await registrations.find({ status: "confirmed" }, { projection: { memberCount: 1 } }).toArray();

  const entitlementsCol = await collection<MealEntitlementDoc>(COLLECTIONS.mealEntitlements);
  const ents = await entitlementsCol.find({}).toArray();
  const permittedBySession = new Map<MealSessionKey, number>();
  for (const e of ents) {
    permittedBySession.set(e.mealSession, (permittedBySession.get(e.mealSession) ?? 0) + e.redeemedCount);
  }

  const collectionsCol = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);
  const ledger = await collectionsCol.find({}, { projection: { mealSession: 1, actualCount: 1, peopleCount: 1, collectedAt: 1 } }).toArray();
  const actualBySession = new Map<MealSessionKey, number>();
  for (const d of ledger) {
    actualBySession.set(d.mealSession, (actualBySession.get(d.mealSession) ?? 0) + (d.actualCount ?? d.peopleCount));
  }

  let lastUpdated: Date | null = null;
  for (const e of ents) if (!lastUpdated || e.updatedAt > lastUpdated) lastUpdated = e.updatedAt;
  for (const d of ledger) if (!lastUpdated || d.collectedAt > lastUpdated) lastUpdated = d.collectedAt;

  return {
    label: "People Counted for Meal Sessions",
    note: "Food counted at meal sessions. This is not official event attendance.",
    groupsRegistered: confirmed.length,
    registeredDelegates: confirmed.reduce((sum, r) => sum + r.memberCount, 0),
    sessions: MEAL_SESSIONS.map((s) => ({
      id: s.id,
      title: s.title,
      date: s.date,
      mealType: s.mealType,
      peopleCounted: permittedBySession.get(s.id) ?? 0,
      actualPresented: actualBySession.get(s.id) ?? 0,
    })),
    lastUpdatedAt: lastUpdated ? lastUpdated.toISOString() : null,
  };
}

/**
 * Delegate-scoped Annual Meet self-service (Phase 2, mapping M1/M2). Every
 * function takes the registration id from the signed-in delegate account —
 * never from the request — so a delegate can only ever see or rotate their
 * own linked group's data. Meal figures are food-planning counts only, never
 * attendance or admission.
 */

export type DelegateMealSummary = {
  registration: {
    id: string;
    orgType: RegistrationDoc["orgType"];
    orgName: string;
    delegateName: string;
    memberCount: number;
    status: RegistrationDoc["status"];
  };
  note: string;
  sessions: {
    id: MealSessionKey;
    title: string;
    date: string;
    mealType: "lunch" | "dinner";
    day: number;
    entitledCount: number;
    collectedCount: number;
    remainingCount: number;
    actualPresentedCount: number;
  }[];
  collections: {
    id: string;
    mealSession: MealSessionKey;
    mealDate: string;
    mealType: "lunch" | "dinner";
    permittedCount: number;
    actualCount: number;
    excessCount: number;
    collectedAt: string;
  }[];
};

async function findRegistrationOrThrow(registrationId: ObjectId): Promise<RegistrationDoc> {
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const reg = await registrations.findOne({ _id: registrationId });
  if (!reg) {
    throw new ApiError(404, "group_not_found", "Delegation group not found.");
  }
  return reg;
}

export async function getDelegateMealSummary(registrationId: ObjectId): Promise<DelegateMealSummary> {
  const reg = await findRegistrationOrThrow(registrationId);

  const entitlementsCol = await collection<MealEntitlementDoc>(COLLECTIONS.mealEntitlements);
  const ents = await entitlementsCol.find({ registrationId }).toArray();
  const entBySession = new Map(ents.map((e) => [e.mealSession, e]));

  const collectionsCol = await collection<MealCollectionDoc>(COLLECTIONS.mealCollections);
  const docs = await collectionsCol
    .find({ registrationId })
    .sort({ collectedAt: -1 })
    .toArray();
  const live = docs.filter((d) => d.recordStatus !== "cancelled");

  const actualBySession = new Map<MealSessionKey, number>();
  for (const d of live) {
    actualBySession.set(d.mealSession, (actualBySession.get(d.mealSession) ?? 0) + (d.actualCount ?? d.peopleCount));
  }

  return {
    registration: {
      id: reg._id.toHexString(),
      orgType: reg.orgType,
      orgName: reg.orgName,
      delegateName: reg.delegateName,
      memberCount: reg.memberCount,
      status: reg.status,
    },
    note: "Food counted at meal sessions for your group. This is not official event attendance.",
    sessions: MEAL_SESSIONS.map((s) => {
      const ent = entBySession.get(s.id);
      const entitledCount = ent?.entitledCount ?? reg.memberCount;
      const collectedCount = ent?.redeemedCount ?? 0;
      return {
        id: s.id,
        title: s.title,
        date: s.date,
        mealType: s.mealType,
        day: s.day,
        entitledCount,
        collectedCount,
        remainingCount: Math.max(0, entitledCount - collectedCount),
        actualPresentedCount: actualBySession.get(s.id) ?? 0,
      };
    }),
    collections: live.map((d) => {
      const permittedCount = d.permittedCount ?? d.peopleCount;
      const actualCount = d.actualCount ?? d.peopleCount;
      return {
        id: d._id.toHexString(),
        mealSession: d.mealSession,
        mealDate: d.mealDate,
        mealType: d.mealType,
        permittedCount,
        actualCount,
        excessCount: d.excessCount ?? Math.max(0, actualCount - permittedCount),
        collectedAt: d.collectedAt.toISOString(),
      };
    }),
  };
}

export type DelegatePassActor = { id: ObjectId; name: string };

export type DelegatePass = {
  registrationId: string;
  orgName: string;
  memberCount: number;
  status: RegistrationDoc["status"];
  credentialId: string | null;
  token: string | null;
  issued: boolean;
  hasQr: boolean;
};

function assertGroupConfirmedForPass(reg: RegistrationDoc): void {
  if ((reg.status ?? "pending") !== "confirmed") {
    throw new ApiError(
      409,
      "qr_not_approved",
      "The shared QR is issued only after the registration office confirms the delegation.",
    );
  }
}

/**
 * The delegate's own group pass (Phase 4B-4 Step 3): retrieval only.
 * Delegates never issue or revoke credentials — issuance and reissue
 * are Admin/desk actions. When the office has already issued the
 * group's credential, the token is returned (decrypted from its
 * at-rest encrypted form) so the QR card can be shown or downloaded;
 * when none exists yet, `hasQr` is false and nothing is created.
 */
export async function getDelegatePass(
  registrationId: ObjectId,
  actor: DelegatePassActor,
  now = new Date(),
): Promise<DelegatePass> {
  const reg = await findRegistrationOrThrow(registrationId);
  assertGroupConfirmedForPass(reg);
  const existing = await getExistingActiveCredential(registrationId);
  if (!existing) {
    return {
      registrationId: reg._id.toHexString(),
      orgName: reg.orgName,
      memberCount: reg.memberCount,
      status: reg.status,
      credentialId: null,
      token: null,
      issued: false,
      hasQr: false,
    };
  }
  await logQrCredentialAudit({
    registrationId,
    action: "qr_retrieved",
    actorId: actor.id,
    actorRole: null,
    actorName: actor.name,
    credentialId: existing.credentialId,
    via: "delegate_pass",
    now,
  });
  return {
    registrationId: reg._id.toHexString(),
    orgName: reg.orgName,
    memberCount: reg.memberCount,
    status: reg.status,
    credentialId: existing.credentialId.toHexString(),
    token: existing.token,
    issued: false,
    hasQr: true,
  };
}

/**
 * Token for rendering/downloading the delegate group's existing QR
 * image. Audited as a card download. Throws when no credential has
 * been issued yet, or when the issued credential predates encrypted
 * storage (reprints then require office reissue — never silently
 * rotated here).
 */
export async function getDelegatePassImageToken(
  registrationId: ObjectId,
  actor: DelegatePassActor,
  now = new Date(),
): Promise<string> {
  const reg = await findRegistrationOrThrow(registrationId);
  assertGroupConfirmedForPass(reg);
  const existing = await getExistingActiveCredential(registrationId);
  if (!existing) {
    throw new ApiError(404, "qr_not_issued", "No QR credential has been issued for this group yet.");
  }
  if (!existing.token) {
    throw new ApiError(
      503,
      "qr_reprint_unavailable",
      "QR reprint is unavailable for this credential. Please ask the registration office to reissue the group QR.",
    );
  }
  await logQrCredentialAudit({
    registrationId,
    action: "qr_card_downloaded",
    actorId: actor.id,
    actorRole: null,
    actorName: actor.name,
    credentialId: existing.credentialId,
    via: "delegate_pass_image",
    now,
  });
  return existing.token;
}
