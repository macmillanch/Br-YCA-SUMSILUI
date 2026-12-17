import { MongoServerError, ObjectId, type Filter } from "mongodb";

import { ApiError } from "@/lib/api-response";
import {
  getOrCreateActiveCredential,
  revokeAndRegenerateCredential,
} from "@/lib/annual-meet";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import {
  logRegistrationAudit,
  setRegistrationStatus,
  toAdminRegistration,
  type AdminRegistration,
  type RegistrationActor,
} from "@/lib/registrations";
import type {
  MealEntitlementDoc,
  MeetingCredentialDoc,
  RegistrationAuditDoc,
  RegistrationDoc,
  RegistrationStatus,
  Role,
} from "@/lib/types";
import {
  normalizePhone,
  normalizedPhones,
  searchNameOf,
} from "@/lib/validation/registrations";

/**
 * The Annual Meet desk workflows. Server-side permission checks live here, in
 * the service, so an API route that forgets its allowlist still cannot let a
 * receptionist approve a registration or rewrite a delegate count: the
 * function itself refuses. `super_admin` passes every check, matching
 * `canAccess` in require-role.ts.
 *
 * Receptionist: search, view status, check in an arrival, report a needed
 * correction, help retrieve/reissue the QR of a confirmed delegation.
 * Registration office: everything the receptionist can do except report-only
 * corrections, plus phone verification, arrival review, editing, counted
 * corrections with a reason, status changes, and QR issue after approval.
 */

export type WorkflowActor = RegistrationActor;

/**
 * The permission matrix, in one place. Both the API routes and this service
 * check against it, and the unit tests pin it: a receptionist can check in
 * and report, never approve or recount; the registration office can do the
 * office work; a super-admin passes everything, matching `canAccess`.
 */
export const WORKFLOW_ACTION_ROLES = {
  search: ["receptionist", "registration_office"],
  view_detail: ["receptionist", "registration_office", "editor", "treasurer"],
  audit_history: ["receptionist", "registration_office", "editor", "treasurer"],
  phone_verify: ["registration_office"],
  arrival_verify: ["receptionist", "registration_office"],
  arrival_review: ["registration_office"],
  edit: ["registration_office"],
  correct_count: ["registration_office"],
  report_correction: ["receptionist"],
  qr_retrieve: ["receptionist", "registration_office"],
  qr_regenerate: ["receptionist", "registration_office"],
  set_status: ["editor", "treasurer", "registration_office"],
} as const satisfies Record<string, readonly Role[]>;

export type WorkflowAction = keyof typeof WORKFLOW_ACTION_ROLES;

const WORKFLOW_ACTION_LABEL: Record<WorkflowAction, string> = {
  search: "searching delegations",
  view_detail: "viewing a delegation",
  audit_history: "viewing audit history",
  phone_verify: "verifying a phone number",
  arrival_verify: "verifying an arrival",
  arrival_review: "reviewing an arrival",
  edit: "editing a registration",
  correct_count: "correcting a delegate count",
  report_correction: "reporting a correction",
  qr_retrieve: "retrieving a QR credential",
  qr_regenerate: "reissuing a QR credential",
  set_status: "changing a registration status",
};

export function canPerformWorkflowAction(role: Role, action: WorkflowAction): boolean {
  return (
    role === "super_admin" ||
    (WORKFLOW_ACTION_ROLES[action] as readonly Role[]).includes(role)
  );
}

function assertRole(actor: WorkflowActor, action: WorkflowAction): void {
  if (!canPerformWorkflowAction(actor.role, action)) {
    throw new ApiError(
      403,
      "forbidden",
      `Your role does not allow ${WORKFLOW_ACTION_LABEL[action]}.`,
    );
  }
}

export type WorkflowRegistration = AdminRegistration & { hasQr: boolean };

async function findRegistration(id: ObjectId): Promise<RegistrationDoc> {
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const doc = await registrations.findOne({ _id: id });
  if (!doc) {
    throw new ApiError(404, "not_found", "No such delegation registration.");
  }
  return doc;
}

async function hasActiveQr(registrationId: ObjectId): Promise<boolean> {
  const credentials = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
  const cred = await credentials.findOne({ registrationId, revoked: false });
  return cred !== null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Desk search over name, lead delegate and office-bearer numbers. An empty
 * query lists the register (optionally one status), newest first, capped so a
 * desk screen never streams the whole collection into HTML.
 */
export async function searchDelegations(
  actor: WorkflowActor,
  query: string,
  status?: RegistrationStatus,
): Promise<WorkflowRegistration[]> {
  assertRole(actor, "search");
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const trimmed = query.trim();
  const conditions: Filter<RegistrationDoc>[] = [];
  if (trimmed) {
    const pattern = escapeRegExp(trimmed);
    const regex = { $regex: pattern, $options: "i" };
    const fieldConditions: Filter<RegistrationDoc>[] = [
      { orgName: regex },
      { delegateName: regex },
      { searchName: regex },
      { presidentPhone: regex },
      { gsPhone: regex },
    ];
    const digits = trimmed.replace(/\D/g, "");
    if (digits) fieldConditions.push({ phones: digits.slice(-10) });
    conditions.push({ $or: fieldConditions });
  }
  if (status) {
    conditions.push(
      status === "pending"
        ? { $or: [{ status: "pending" }, { status: { $exists: false } }] }
        : { status },
    );
  }
  const filter: Filter<RegistrationDoc> =
    conditions.length === 0
      ? {}
      : conditions.length === 1
        ? (conditions[0] as Filter<RegistrationDoc>)
        : { $and: conditions };
  const docs = await registrations.find(filter).sort({ createdAt: -1 }).limit(100).toArray();
  const credentials = await collection<MeetingCredentialDoc>(COLLECTIONS.meetingCredentials);
  const active = await credentials.find({ revoked: false }).toArray();
  const qrIds = new Set(active.map((c) => c.registrationId.toHexString()));
  return docs.map((doc) => ({
    ...toAdminRegistration(doc),
    hasQr: qrIds.has(doc._id.toHexString()),
  }));
}

export type WorkflowAuditEntry = {
  id: string;
  action: RegistrationAuditDoc["action"];
  actorName: string | null;
  actorRole: Role | null;
  reason: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
};

export async function listAuditHistory(
  actor: WorkflowActor,
  registrationId: ObjectId,
): Promise<WorkflowAuditEntry[]> {
  assertRole(actor, "audit_history");
  await findRegistration(registrationId);
  const audit = await collection<RegistrationAuditDoc>(COLLECTIONS.registrationAudit);
  const docs = await audit
    .find({ registrationId })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
  return docs.map((doc) => ({
    id: doc._id.toHexString(),
    action: doc.action,
    actorName: doc.actorName,
    actorRole: doc.actorRole,
    reason: doc.reason ?? null,
    details: doc.details ?? null,
    createdAt: doc.createdAt.toISOString(),
  }));
}

/** Registration office confirms an office-bearer number was actually reached. */
export async function verifyPhone(
  id: ObjectId,
  actor: WorkflowActor,
  now = new Date(),
): Promise<{ alreadyVerified: boolean }> {
  assertRole(actor, "phone_verify");
  await findRegistration(id);
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const updated = await registrations.findOneAndUpdate(
    {
      _id: id,
      $or: [{ phoneVerifiedAt: null }, { phoneVerifiedAt: { $exists: false } }],
    },
    {
      $set: {
        phoneVerifiedAt: now,
        phoneVerifiedById: actor.id,
        phoneVerifiedByName: actor.name,
        updatedAt: now,
      },
    },
    { returnDocument: "after" },
  );
  if (!updated) return { alreadyVerified: true };
  await logRegistrationAudit(id, "phone_verified", actor, { now });
  return { alreadyVerified: false };
}

/**
 * Reception (or the registration office) checks a delegation in. Idempotent:
 * the conditional update means a second tap cannot rewrite who checked them
 * in or when. A fresh check-in also clears any earlier arrival review, whose
 * decision belonged to the previous claim of arrival.
 */
export async function verifyArrival(
  id: ObjectId,
  actor: WorkflowActor,
  now = new Date(),
): Promise<{ alreadyVerified: boolean }> {
  assertRole(actor, "arrival_verify");
  await findRegistration(id);
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const updated = await registrations.findOneAndUpdate(
    {
      _id: id,
      $or: [{ arrivalVerifiedAt: null }, { arrivalVerifiedAt: { $exists: false } }],
    },
    {
      $set: {
        arrivalVerifiedAt: now,
        arrivalVerifiedById: actor.id,
        arrivalVerifiedByName: actor.name,
        arrivalReviewedAt: null,
        arrivalReviewedById: null,
        arrivalReviewedByName: null,
        arrivalReviewDecision: null,
        updatedAt: now,
      },
    },
    { returnDocument: "after" },
  );
  if (!updated) return { alreadyVerified: true };
  await logRegistrationAudit(id, "arrival_verified", actor, { now });
  return { alreadyVerified: false };
}

/** The registration office reviews a reception check-in claim. */
export async function reviewArrival(
  id: ObjectId,
  actor: WorkflowActor,
  decision: "accepted" | "rejected",
  reason: string | null,
  now = new Date(),
): Promise<{ reviewed: boolean }> {
  assertRole(actor, "arrival_review");
  const doc = await findRegistration(id);
  if (!doc.arrivalVerifiedAt) {
    throw new ApiError(
      409,
      "arrival_not_verified",
      "This delegation has no arrival check-in to review yet.",
    );
  }
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  await registrations.updateOne(
    { _id: id },
    {
      $set: {
        arrivalReviewedAt: now,
        arrivalReviewedById: actor.id,
        arrivalReviewedByName: actor.name,
        arrivalReviewDecision: decision,
        updatedAt: now,
      },
    },
  );
  await logRegistrationAudit(id, "arrival_reviewed", actor, {
    reason,
    details: { decision },
    now,
  });
  return { reviewed: true };
}

export type DelegationDetail = {
  registration: WorkflowRegistration;
  entitlements: {
    mealSession: MealEntitlementDoc["mealSession"];
    entitledCount: number;
    redeemedCount: number;
  }[];
  audit: WorkflowAuditEntry[];
};

/** One delegation with its per-session counters and full desk history. */
export async function getDelegationDetail(
  actor: WorkflowActor,
  id: ObjectId,
): Promise<DelegationDetail> {
  assertRole(actor, "view_detail");
  const doc = await findRegistration(id);
  const entitlementsCol = await collection<MealEntitlementDoc>(COLLECTIONS.mealEntitlements);
  const ents = await entitlementsCol.find({ registrationId: id }).toArray();
  const [audit, hasQr] = await Promise.all([listAuditHistory(actor, id), hasActiveQr(id)]);
  return {
    registration: { ...toAdminRegistration(doc), hasQr },
    entitlements: ents.map((ent) => ({
      mealSession: ent.mealSession,
      entitledCount: ent.entitledCount,
      redeemedCount: ent.redeemedCount,
    })),
    audit,
  };
}

export type RegistrationDetailsPatch = {
  orgType?: RegistrationDoc["orgType"];
  orgName?: string;
  delegateName?: string;
  presidentPhone?: string;
  gsPhone?: string;
  accommodation?: "yes" | "no";
};

/**
 * Registration-office editing of the descriptive record. The delegate count
 * is deliberately absent: it changes only through `correctDelegateCount`,
 * which carries a reason and respects redemptions already made.
 */
export async function editRegistrationDetails(
  id: ObjectId,
  actor: WorkflowActor,
  patch: RegistrationDetailsPatch,
  reason: string | null,
  now = new Date(),
): Promise<{ editedFields: string[] }> {
  assertRole(actor, "edit");
  const doc = await findRegistration(id);
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);

  const presidentPhone =
    patch.presidentPhone === undefined
      ? doc.presidentPhone
      : patch.presidentPhone.trim()
        ? (normalizePhone(patch.presidentPhone) ?? "")
        : "";
  const gsPhone =
    patch.gsPhone === undefined
      ? doc.gsPhone
      : patch.gsPhone.trim()
        ? (normalizePhone(patch.gsPhone) ?? "")
        : "";
  if (
    (patch.presidentPhone?.trim() && !presidentPhone) ||
    (patch.gsPhone?.trim() && !gsPhone)
  ) {
    throw new ApiError(
      400,
      "validation_failed",
      "Give each entered number as a 10-digit Indian mobile number.",
    );
  }
  const phoneParts = {
    presidentPhone,
    gsPhone,
  };
  const phones = normalizedPhones(phoneParts);
  if (phones.length === 0) {
    throw new ApiError(
      400,
      "validation_failed",
      "Give at least one office-bearer's mobile number.",
    );
  }

  const changes: Partial<RegistrationDoc> = { updatedAt: now };
  const editedFields: string[] = [];
  const maybeSet = <K extends keyof RegistrationDoc>(
    field: K,
    value: RegistrationDoc[K] | undefined,
  ) => {
    if (value !== undefined && value !== doc[field]) {
      changes[field] = value;
      editedFields.push(field);
    }
  };
  maybeSet("orgType", patch.orgType);
  const orgName = patch.orgName?.trim();
  if (orgName) {
    maybeSet("orgName", orgName);
    if (orgName !== doc.orgName) changes.searchName = searchNameOf(orgName);
  }
  maybeSet("delegateName", patch.delegateName?.trim() || undefined);
  maybeSet("presidentPhone", presidentPhone);
  maybeSet("gsPhone", gsPhone);
  maybeSet("accommodation", patch.accommodation);
  if (phones.join(",") !== doc.phones.join(",")) {
    changes.phones = phones;
    if (!editedFields.includes("phones")) editedFields.push("phones");
  }

  if (editedFields.length === 0) return { editedFields };
  try {
    await registrations.updateOne({ _id: id }, { $set: changes });
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      const pattern = error.keyPattern as Record<string, unknown> | undefined;
      throw new ApiError(
        409,
        pattern?.searchName ? "duplicate_name" : "duplicate_phone",
        pattern?.searchName
          ? "A delegation group with this name is already registered."
          : "One of the provided phone numbers is already registered.",
      );
    }
    throw error;
  }
  await logRegistrationAudit(id, "details_edited", actor, {
    reason,
    details: { fields: editedFields },
    now,
  });
  return { editedFields };
}

/**
 * The one sanctioned way to change the delegate count after registration.
 * Entitlement documents are lowered/raised first, each under an atomic
 * `redeemedCount <= newCount` guard, and the registration itself is updated
 * last; any guard failure rolls the entitlement changes back. That ordering
 * is what makes the count safe to change while scanners are redeeming: a
 * redemption either lands before the guard (and the correction is refused if
 * it would strand it) or after it (and the redemption's own revalidation
 * against the fresh count refuses the excess). No multi-document transaction
 * is used — see the Phase 1 report — the invariants come from the guards.
 */
export async function correctDelegateCount(
  id: ObjectId,
  actor: WorkflowActor,
  newCount: number,
  reason: string,
  now = new Date(),
): Promise<{
  corrected: boolean;
  previousMemberCount: number;
  memberCount: number;
}> {
  assertRole(actor, "correct_count");
  if (!Number.isInteger(newCount) || newCount < 1 || newCount > 500) {
    throw new ApiError(400, "invalid_count", "Delegate count must be a whole number from 1 to 500.");
  }
  const trimmedReason = reason.trim();
  if (trimmedReason.length < 3) {
    throw new ApiError(400, "missing_reason", "Give a reason for correcting the delegate count.");
  }
  const doc = await findRegistration(id);
  const previousMemberCount = doc.memberCount;
  if (newCount === previousMemberCount) {
    return { corrected: false, previousMemberCount, memberCount: newCount };
  }

  const entitlements = await collection<MealEntitlementDoc>(COLLECTIONS.mealEntitlements);
  const existing = await entitlements.find({ registrationId: id }).toArray();
  const lowered: { mealSession: MealEntitlementDoc["mealSession"]; entitledCount: number }[] = [];

  for (const ent of existing) {
    const updated = await entitlements.findOneAndUpdate(
      {
        registrationId: id,
        mealSession: ent.mealSession,
        redeemedCount: { $lte: newCount },
      },
      { $set: { entitledCount: newCount, updatedAt: now } },
      { returnDocument: "after" },
    );
    if (!updated) {
      for (const prior of lowered) {
        await entitlements
          .updateOne(
            { registrationId: id, mealSession: prior.mealSession },
            { $set: { entitledCount: prior.entitledCount, updatedAt: now } },
          )
          .catch(() => undefined);
      }
      throw new ApiError(
        409,
        "delegate_count_below_redeemed",
        `Cannot set the delegate count to ${newCount}: ${ent.redeemedCount} meals were already collected in the ${ent.mealSession.replace("_", " ")} session.`,
      );
    }
    lowered.push({ mealSession: ent.mealSession, entitledCount: ent.entitledCount });
  }

  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const result = await registrations.updateOne(
    { _id: id },
    { $set: { memberCount: newCount, updatedAt: now } },
  );
  if (result.matchedCount === 0) {
    for (const prior of lowered) {
      await entitlements
        .updateOne(
          { registrationId: id, mealSession: prior.mealSession },
          { $set: { entitledCount: prior.entitledCount, updatedAt: now } },
        )
        .catch(() => undefined);
    }
    throw new ApiError(404, "not_found", "No such delegation registration.");
  }

  await logRegistrationAudit(id, "delegate_count_corrected", actor, {
    reason: trimmedReason,
    details: { from: previousMemberCount, to: newCount },
    now,
  });
  return { corrected: true, previousMemberCount, memberCount: newCount };
}

/**
 * A receptionist who spots a wrong count cannot change it — they file this
 * report for the registration office, and it lands in the audit history where
 * the office reviews it. The count itself is untouched.
 */
export async function reportCorrection(
  id: ObjectId,
  actor: WorkflowActor,
  proposedMemberCount: number | null,
  note: string,
  now = new Date(),
): Promise<{ reported: boolean }> {
  assertRole(actor, "report_correction");
  const trimmedNote = note.trim();
  if (trimmedNote.length < 3) {
    throw new ApiError(400, "missing_note", "Describe the correction needed.");
  }
  if (
    proposedMemberCount !== null &&
    (!Number.isInteger(proposedMemberCount) || proposedMemberCount < 1 || proposedMemberCount > 500)
  ) {
    throw new ApiError(400, "invalid_count", "Proposed delegate count must be from 1 to 500.");
  }
  const doc = await findRegistration(id);
  await logRegistrationAudit(id, "correction_reported", actor, {
    reason: trimmedNote,
    details: {
      proposedMemberCount,
      currentMemberCount: doc.memberCount,
    },
    now,
  });
  return { reported: true };
}

function assertConfirmed(doc: RegistrationDoc): void {
  const status = doc.status ?? "pending";
  if (status !== "confirmed") {
    throw new ApiError(
      409,
      "qr_not_approved",
      "The shared QR is issued only after the registration office confirms the delegation.",
    );
  }
}

/**
 * Desk QR assistance. The credential of record is its SHA-256 hash; the
 * token is also stored AES-256-GCM encrypted when configured, so retrieval
 * returns the decrypted token for the same active credential (reprint)
 * and creates one only when none exists. `regenerateQr` is the desk path
 * when the delegation's copy was lost. Both are confirmed-delegations-only
 * and audited.
 */
export async function retrieveQr(
  id: ObjectId,
  actor: WorkflowActor,
  now = new Date(),
): Promise<{ credentialId: string; token: string | null; issued: boolean }> {
  assertRole(actor, "qr_retrieve");
  const doc = await findRegistration(id);
  assertConfirmed(doc);
  const { credentialId, token, created } = await getOrCreateActiveCredential(id, now);
  await logRegistrationAudit(id, created ? "qr_issued" : "qr_retrieved", actor, {
    details: { credentialId: credentialId.toHexString() },
    now,
  });
  return { credentialId: credentialId.toHexString(), token: token ?? null, issued: Boolean(token) };
}

export async function regenerateQr(
  id: ObjectId,
  actor: WorkflowActor,
  now = new Date(),
): Promise<{ credentialId: string; token: string }> {
  assertRole(actor, "qr_regenerate");
  const doc = await findRegistration(id);
  assertConfirmed(doc);
  const { credentialId, token } = await revokeAndRegenerateCredential(id, actor.id, now);
  await logRegistrationAudit(id, "qr_regenerated", actor, {
    details: { credentialId: credentialId.toHexString() },
    now,
  });
  return { credentialId: credentialId.toHexString(), token };
}

/**
 * Status changes from the desk. Editor/treasurer keep their existing freedom;
 * the registration office may confirm only a delegation whose phone has been
 * verified, so approval cannot outrun the phone-verification step.
 */
export async function setWorkflowStatus(
  id: ObjectId,
  actor: WorkflowActor,
  status: RegistrationStatus,
  now = new Date(),
): Promise<{ result: "written" | "not_found" }> {
  assertRole(actor, "set_status");
  const doc = await findRegistration(id);
  if (status === "confirmed" && actor.role === "registration_office" && !doc.phoneVerifiedAt) {
    throw new ApiError(
      409,
      "phone_not_verified",
      "Verify an office-bearer phone number before confirming this delegation.",
    );
  }
  return setRegistrationStatus(id, status, actor.id, now, actor);
}
