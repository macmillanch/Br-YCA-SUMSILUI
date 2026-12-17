import { MongoServerError, ObjectId } from "mongodb";

import { ApiError } from "@/lib/api-response";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import { logRegistrationAudit } from "@/lib/registrations";
import {
  generateOpaqueToken,
  hashQrToken,
} from "@/lib/annual-meet";
import { encryptQrToken, decryptQrToken } from "@/lib/qr-token-crypto";
import type {
  AnnualMeetDelegateDoc,
  DelegateClassification,
  RegistrationAuditDoc,
  RegistrationDoc,
  Role,
} from "@/lib/types";
import { normalizePhone } from "@/lib/validation/registrations";

export const ROSTER_LOCK_DATE = new Date(Date.UTC(2027, 1, 16, 17, 59, 59, 999));
/**
 * 16 February 2027, 23:59:59.999 IST = 2027-02-16T17:59:59.999Z
 * Group Leader roster edits are permitted until this instant (server time).
 */

export type DelegateWrite =
  | { result: "written"; delegate: AnnualMeetDelegateDoc; credentialToken?: string }
  | { result: "duplicate_phone" }
  | { result: "locked" };

export type DelegateActor = {
  id: ObjectId | null;
  role: Role;
  name: string;
};

export type DelegateSummary = {
  id: string;
  delegateName: string;
  phone: string | null;
  classification: DelegateClassification;
  arrivalStatus: "REGISTERED" | "REPORTED_ARRIVED" | "ARRIVED" | "NOT_ARRIVED";
  mealRedeemed: Record<string, boolean>;
  qrActive: boolean;
  specialPermission: boolean;
};

function normalizeDelegatePhone(raw: string): string | null {
  return normalizePhone(raw);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isRosterLocked(now = new Date()): boolean {
  return now.getTime() > ROSTER_LOCK_DATE.getTime();
}

async function findRegistrationOrThrow(registrationId: ObjectId): Promise<RegistrationDoc> {
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const doc = await registrations.findOne({ _id: registrationId });
  if (!doc) {
    throw new ApiError(404, "not_found", "Delegation registration not found.");
  }
  return doc;
}

export async function logDelegateAudit(
  registrationId: ObjectId,
  delegateId: ObjectId,
  action: RegistrationAuditDoc["action"],
  actor: DelegateActor,
  options: {
    reason?: string | null;
    details?: Record<string, unknown> | null;
    now?: Date;
  } = {},
): Promise<void> {
  const audit = await collection<RegistrationAuditDoc>(COLLECTIONS.registrationAudit);
  await audit.insertOne({
    _id: new ObjectId(),
    registrationId,
    action,
    actorId: actor.id,
    actorRole: actor.role,
    actorName: actor.name,
    reason: options.reason ?? null,
    details: { ...options.details, delegateId: delegateId.toHexString() },
    createdAt: options.now ?? new Date(),
  });
}

/**
 * Create an individual delegate record under a confirmed delegation.
 * Generates a unique QR credential for the delegate.
 */
export async function createDelegate(
  registrationId: ObjectId,
  input: {
    delegateName: string;
    phone?: string;
    classification?: DelegateClassification;
    specialPermission?: boolean;
    specialReason?: string;
  },
  actor: DelegateActor,
  now = new Date(),
): Promise<DelegateWrite> {
  if (isRosterLocked(now) && !(actor.role === "registration_office" || actor.role === "editor" || actor.role === "treasurer" || actor.role === "super_admin")) {
    return { result: "locked" };
  }

  const reg = await findRegistrationOrThrow(registrationId);
  if ((reg.status ?? "pending") !== "confirmed") {
    throw new ApiError(409, "not_confirmed", "Delegation must be confirmed before adding delegates.");
  }

  const phone = input.phone ? normalizeDelegatePhone(input.phone) : null;
  if (input.phone && !phone) {
    throw new ApiError(400, "invalid_phone", "Use a valid 10-digit Indian mobile number.");
  }

  // Check for duplicate phone within this delegation
  if (phone) {
    const delegates = await collection<AnnualMeetDelegateDoc>(COLLECTIONS.annualMeetDelegates);
    const existing = await delegates.findOne({ registrationId, phones: phone });
    if (existing) {
      return { result: "duplicate_phone" };
    }
  }

  // Generate QR token for the delegate
  const token = generateOpaqueToken();
  const qrTokenHash = hashQrToken(token);
  const encrypted = encryptQrToken(token);
  const qrTokenEnc = encrypted ? JSON.stringify(encrypted) : null;

  const delegateDoc: AnnualMeetDelegateDoc = {
    _id: new ObjectId(),
    registrationId,
    delegationId: registrationId,
    orgType: reg.orgType,
    orgName: reg.orgName,
    searchName: reg.searchName,
    delegateName: input.delegateName.trim(),
    memberCount: 1,
    phones: phone ? [phone] : [],
    accommodation: reg.accommodation,
    status: "confirmed",
    mealAllowance: { breakfast: 0, lunch: 0, dinner: 0 },
    mealCollected: { breakfast: [], lunch: [], dinner: [] },
    arrivalStatus: "REGISTERED",
    qrTokenHash,
    qrTokenEnc,
    qrTokenRevoked: false,
    createdAt: now,
    updatedAt: now,
    createdById: actor.id,
    updatedById: actor.id,
  };

  const delegates = await collection<AnnualMeetDelegateDoc>(COLLECTIONS.annualMeetDelegates);
  try {
    await delegates.insertOne(delegateDoc);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      return { result: "duplicate_phone" };
    }
    throw error;
  }

  await logDelegateAudit(registrationId, delegateDoc._id, "qr_issued", actor, {
    reason: input.specialPermission ? "Special-permission delegate added" : null,
    details: {
      delegateName: input.delegateName,
      classification: input.classification,
      specialPermission: input.specialPermission ?? false,
    },
    now,
  });

  return {
    result: "written",
    delegate: delegateDoc,
    credentialToken: token,
  };
}

/**
 * List all delegates for a delegation, with optional filtering.
 */
export async function listDelegates(
  registrationId: ObjectId,
  actor: DelegateActor,
  options: {
    status?: string;
    arrivalStatus?: string;
    page?: number;
    limit?: number;
  } = {},
): Promise<{ items: AnnualMeetDelegateDoc[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 20)));
  const filter: Record<string, unknown> = { registrationId };
  if (options.status) filter.status = options.status;
  if (options.arrivalStatus) filter.arrivalStatus = options.arrivalStatus;

  const delegates = await collection<AnnualMeetDelegateDoc>(COLLECTIONS.annualMeetDelegates);
  const total = await delegates.countDocuments(filter);
  const docs = await delegates
    .find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return { items: docs, total, page, limit };
}

/**
 * Get a single delegate by ID, only if it belongs to the given registration.
 */
export async function getDelegate(
  delegateId: ObjectId,
  registrationId: ObjectId,
): Promise<AnnualMeetDelegateDoc | null> {
  const delegates = await collection<AnnualMeetDelegateDoc>(COLLECTIONS.annualMeetDelegates);
  return delegates.findOne({ _id: delegateId, registrationId });
}

/**
 * Update an individual delegate (name, phone) — only before roster lock,
 * and only by Group Leader or Registration Office/Admin.
 */
export async function updateDelegate(
  delegateId: ObjectId,
  registrationId: ObjectId,
  actor: DelegateActor,
  patch: {
    delegateName?: string;
    phone?: string;
  },
  reason?: string,
  now = new Date(),
): Promise<AnnualMeetDelegateDoc> {
  if (isRosterLocked(now) && !(actor.role === "registration_office" || actor.role === "editor" || actor.role === "treasurer" || actor.role === "super_admin")) {
    throw new ApiError(403, "roster_locked", "Roster edits are locked after 16 February 2027, 23:59 IST.");
  }

  const delegate = await getDelegate(delegateId, registrationId);
  if (!delegate) {
    throw new ApiError(404, "not_found", "Delegate not found.");
  }

  const updates: Partial<AnnualMeetDelegateDoc> = { updatedAt: now, updatedById: actor.id };

  if (patch.delegateName !== undefined) {
    updates.delegateName = patch.delegateName.trim();
  }

  if (patch.phone !== undefined) {
    const phone = patch.phone ? normalizeDelegatePhone(patch.phone) : null;
    if (patch.phone && !phone) {
      throw new ApiError(400, "invalid_phone", "Use a valid 10-digit Indian mobile number.");
    }
    // Check duplicate phone within delegation (excluding self)
    if (phone) {
      const delegates = await collection<AnnualMeetDelegateDoc>(COLLECTIONS.annualMeetDelegates);
      const existing = await delegates.findOne({
        registrationId,
        phones: phone,
        _id: { $ne: delegateId },
      });
      if (existing) {
        throw new ApiError(409, "duplicate_phone", "This phone number is already used by another delegate in the delegation.");
      }
    }
    updates.phones = phone ? [phone] : [];
  }

  const delegates = await collection<AnnualMeetDelegateDoc>(COLLECTIONS.annualMeetDelegates);
  const result = await delegates.findOneAndUpdate(
    { _id: delegateId, registrationId },
    { $set: updates },
    { returnDocument: "after" },
  );
  if (!result) {
    throw new ApiError(404, "not_found", "Delegate not found.");
  }

  await logDelegateAudit(registrationId, delegateId, "details_edited", actor, {
    reason,
    details: { fields: Object.keys(patch) },
    now,
  });

  return result;
}

/**
 * Remove a delegate (soft removal via status change) — only before roster lock
 * unless by Registration Office/Admin.
 */
export async function removeDelegate(
  delegateId: ObjectId,
  registrationId: ObjectId,
  actor: DelegateActor,
  reason?: string,
  now = new Date(),
): Promise<void> {
  if (isRosterLocked(now) && !(actor.role === "registration_office" || actor.role === "editor" || actor.role === "treasurer" || actor.role === "super_admin")) {
    throw new ApiError(403, "roster_locked", "Roster edits are locked after 16 February 2027, 23:59 IST.");
  }

  const delegate = await getDelegate(delegateId, registrationId);
  if (!delegate) {
    throw new ApiError(404, "not_found", "Delegate not found.");
  }

  const delegates = await collection<AnnualMeetDelegateDoc>(COLLECTIONS.annualMeetDelegates);

  // Revoke the delegate's QR credential
  await delegates.updateOne(
    { _id: delegateId, registrationId },
    {
      $set: {
        qrTokenRevoked: true,
        status: "declined",
        updatedAt: now,
        updatedById: actor.id,
      },
    },
  );

  await logDelegateAudit(registrationId, delegateId, "details_edited", actor, {
    reason,
    details: { action: "removed", previousStatus: delegate.status },
    now,
  });
}

/**
 * Add a special-permission delegate (allowed after roster lock by Registration Office/Admin).
 */
export async function addSpecialPermissionDelegate(
  registrationId: ObjectId,
  input: {
    delegateName: string;
    phone?: string;
    reason: string;
    authorizingPerson: string;
    authorizationReference?: string;
  },
  actor: DelegateActor,
  now = new Date(),
): Promise<DelegateWrite> {
  if (!(actor.role === "registration_office" || actor.role === "editor" || actor.role === "treasurer" || actor.role === "super_admin")) {
    throw new ApiError(403, "forbidden", "Only Registration Office or Admin can add special-permission delegates.");
  }

  const trimmedReason = input.reason.trim();
  if (trimmedReason.length < 3) {
    throw new ApiError(400, "missing_reason", "A reason is required for special permission.");
  }

  return createDelegate(
    registrationId,
    {
      delegateName: input.delegateName,
      phone: input.phone,
      classification: "special",
      specialPermission: true,
      specialReason: input.reason,
    },
    actor,
    now,
  );
}

/**
 * Record a Group Leader arrival report for a delegation.
 */
export type ArrivalReport = {
  registrationId: string;
  reportedCount: number;
  reportedDelegates: { delegateId: string; arrived: boolean }[];
  status: "submitted";
};

export async function submitArrivalReport(
  registrationId: ObjectId,
  input: {
    reportedCount: number;
    arrivedDelegateIds: ObjectId[];
    remarks?: string;
  },
  actor: DelegateActor,
  now = new Date(),
): Promise<ArrivalReport> {
  const reg = await findRegistrationOrThrow(registrationId);

  const delegates = await collection<AnnualMeetDelegateDoc>(COLLECTIONS.annualMeetDelegates);
  const allDelegates = await delegates.find({ registrationId }).toArray();

  const arrivedSet = new Set(input.arrivedDelegateIds.map((id) => id.toHexString()));
  const reportedDelegates = allDelegates.map((d) => ({
    delegateId: d._id.toHexString(),
    arrived: arrivedSet.has(d._id.toHexString()),
  }));

  // Log the arrival report
  await logRegistrationAudit(registrationId, "late_arrival_requested", actor, {
    reason: input.remarks ?? null,
    details: {
      action: "arrival_report_submitted",
      reportedCount: input.reportedCount,
      totalDelegates: allDelegates.length,
      arrivedDelegateIds: input.arrivedDelegateIds.map((id) => id.toHexString()),
    },
    now,
  });

  return {
    registrationId: registrationId.toHexString(),
    reportedCount: input.reportedCount,
    reportedDelegates,
    status: "submitted",
  };
}

/**
 * Registration Office confirms individual arrival status for a delegate.
 * Only confirmed ARRIVED delegates are eligible for meal redemption.
 */
export async function confirmArrival(
  delegateId: ObjectId,
  registrationId: ObjectId,
  actor: DelegateActor,
  input: {
    arrived: boolean;
    reason?: string;
  },
  now = new Date(),
): Promise<{ delegateId: string; arrivalStatus: string }> {
  if (!(actor.role === "registration_office" || actor.role === "editor" || actor.role === "treasurer" || actor.role === "super_admin")) {
    throw new ApiError(403, "forbidden", "Only Registration Office or Admin can confirm arrival status.");
  }

  const delegate = await getDelegate(delegateId, registrationId);
  if (!delegate) {
    throw new ApiError(404, "not_found", "Delegate not found.");
  }

  const newStatus = input.arrived ? "ARRIVED" : "NOT_ARRIVED";

  const delegates = await collection<AnnualMeetDelegateDoc>(COLLECTIONS.annualMeetDelegates);
  await delegates.updateOne(
    { _id: delegateId, registrationId },
    {
      $set: {
        arrivalStatus: newStatus,
        updatedAt: now,
        updatedById: actor.id,
      },
    },
  );

  await logDelegateAudit(registrationId, delegateId, "arrival_verified", actor, {
    reason: input.reason ?? null,
    details: {
      previousStatus: delegate.arrivalStatus,
      newStatus,
    },
    now,
  });

  return { delegateId: delegateId.toHexString(), arrivalStatus: newStatus };
}

/**
 * Get arrival report summary for a delegation.
 */
export async function getArrivalSummary(
  registrationId: ObjectId,
): Promise<{
  totalDelegates: number;
  registered: number;
  reportedArrived: number;
  arrived: number;
  notArrived: number;
}> {
  const delegates = await collection<AnnualMeetDelegateDoc>(COLLECTIONS.annualMeetDelegates);
  const docs = await delegates.find({ registrationId }).toArray();

  const statuses = docs.reduce(
    (acc, d) => {
      const s = d.arrivalStatus ?? "REGISTERED";
      acc[s] = (acc[s] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return {
    totalDelegates: docs.length,
    registered: statuses["REGISTERED"] ?? 0,
    reportedArrived: statuses["REPORTED_ARRIVED"] ?? 0,
    arrived: statuses["ARRIVED"] ?? 0,
    notArrived: statuses["NOT_ARRIVED"] ?? 0,
  };
}

/**
 * Check if roster is locked (for client-side UI hints).
 */
export function isRosterEditable(now = new Date()): boolean {
  return !isRosterLocked(now);
}
