import { ObjectId } from "mongodb";

import { ApiError } from "@/lib/api-response";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import type {
  DelegateAccountDoc,
  LateArrivalRequestDoc,
  LateArrivalStatus,
  RegistrationAuditDoc,
  RegistrationDoc,
  Role,
} from "@/lib/types";
import { createDelegateNotification } from "@/lib/delegate-accounts";
import type { RegistrationActor } from "@/lib/registrations";

/**
 * Late-arrival notices for food planning (Master Backend §10). A decision
 * here records whether the kitchen should plan for the extra delegates; it
 * never changes a group's registered delegate count or meal entitlement,
 * and it is never general event attendance or admission approval (§11).
 */

export function canDecideLateArrival(role: Role): boolean {
  return role === "super_admin" || role === "registration_office" || role === "editor";
}

export type LateArrivalRecord = {
  id: string;
  registrationId: string;
  requestedCount: number;
  delegateNames: string[];
  expectedArrivalAt: string | null;
  reason: string;
  explanation: string | null;
  status: LateArrivalStatus;
  remarks: string | null;
  requestedByType: "delegate" | "staff";
  requestedById: string | null;
  requestedByName: string | null;
  decidedById: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export function toLateArrivalRecord(doc: LateArrivalRequestDoc): LateArrivalRecord {
  return {
    id: doc._id.toHexString(),
    registrationId: doc.registrationId.toHexString(),
    requestedCount: doc.requestedCount,
    delegateNames: doc.delegateNames ?? [],
    expectedArrivalAt: doc.expectedArrivalAt ? doc.expectedArrivalAt.toISOString() : null,
    reason: doc.reason,
    explanation: doc.explanation ?? null,
    status: doc.status,
    remarks: doc.remarks ?? null,
    requestedByType: doc.requestedByType,
    requestedById: doc.requestedById?.toHexString() ?? null,
    requestedByName: doc.requestedByName ?? null,
    decidedById: doc.decidedById?.toHexString() ?? null,
    decidedByName: doc.decidedByName ?? null,
    decidedAt: doc.decidedAt ? doc.decidedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function insertLateArrivalAudit(
  registrationId: ObjectId,
  action: RegistrationAuditDoc["action"],
  actorId: ObjectId | null,
  actorRole: Role | null,
  actorName: string | null,
  reason: string | null,
  details: Record<string, unknown>,
  now: Date,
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
    // The request/decide row itself is the record; see insertMealAudit.
  }
}

export type SubmitLateArrivalInput = {
  registrationId: ObjectId;
  requestedCount: number;
  delegateNames?: string[];
  expectedArrivalAt?: string | Date | null;
  reason: string;
  explanation?: string;
  requestedByType: "delegate" | "staff";
  requestedById: ObjectId | null;
  requestedByName: string | null;
  requestedByRole?: Role | null;
};

export async function submitLateArrivalRequest(
  input: SubmitLateArrivalInput,
  now = new Date(),
): Promise<LateArrivalRecord> {
  if (!Number.isInteger(input.requestedCount) || input.requestedCount < 1 || input.requestedCount > 500) {
    throw new ApiError(400, "invalid_count", "Expected late-arriving delegates must be a whole number from 1 to 500.");
  }
  const reason = input.reason.trim();
  if (reason.length < 3) {
    throw new ApiError(400, "missing_reason", "Give a reason for the late arrival.");
  }
  const delegateNames = (input.delegateNames ?? [])
    .map((n) => n.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 500);

  let expectedArrivalAt: Date | null = null;
  if (input.expectedArrivalAt) {
    const parsed = input.expectedArrivalAt instanceof Date ? input.expectedArrivalAt : new Date(input.expectedArrivalAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new ApiError(400, "invalid_expected_at", "Expected arrival date/time is invalid.");
    }
    expectedArrivalAt = parsed;
  }

  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const reg = await registrations.findOne({ _id: input.registrationId });
  if (!reg) throw new ApiError(404, "group_not_found", "Delegation group not found.");

  const doc: LateArrivalRequestDoc = {
    _id: new ObjectId(),
    registrationId: input.registrationId,
    requestedCount: input.requestedCount,
    delegateNames,
    expectedArrivalAt,
    reason,
    explanation: input.explanation?.trim().slice(0, 1000) || undefined,
    status: "pending",
    remarks: null,
    requestedByType: input.requestedByType,
    requestedById: input.requestedById,
    requestedByName: input.requestedByName,
    decidedById: null,
    decidedByName: null,
    decidedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const requests = await collection<LateArrivalRequestDoc>(COLLECTIONS.lateArrivalRequests);
  await requests.insertOne(doc);

  await insertLateArrivalAudit(
    input.registrationId,
    "late_arrival_requested",
    input.requestedById,
    input.requestedByType === "staff" ? (input.requestedByRole ?? null) : null,
    input.requestedByName,
    reason,
    { requestId: doc._id.toHexString(), requestedCount: input.requestedCount, status: "pending" },
    now,
  );

  return toLateArrivalRecord(doc);
}

export async function decideLateArrival(
  idHex: string,
  actor: RegistrationActor,
  decision: "approved" | "rejected",
  remarks?: string | null,
  now = new Date(),
): Promise<LateArrivalRecord> {
  if (!canDecideLateArrival(actor.role)) {
    throw new ApiError(403, "forbidden", "Your role does not allow deciding late-arrival requests.");
  }
  if (!ObjectId.isValid(idHex)) {
    throw new ApiError(404, "late_arrival_not_found", "No such late-arrival request.");
  }
  const id = new ObjectId(idHex);
  const requests = await collection<LateArrivalRequestDoc>(COLLECTIONS.lateArrivalRequests);
  const doc = await requests.findOne({ _id: id });
  if (!doc) throw new ApiError(404, "late_arrival_not_found", "No such late-arrival request.");
  if (doc.status !== "pending") {
    throw new ApiError(409, "already_decided", "This late-arrival request has already been decided.");
  }

  const result = await requests.updateOne(
    { _id: id, status: "pending" },
    {
      $set: {
        status: decision,
        remarks: remarks?.trim().slice(0, 1000) || null,
        decidedById: actor.id,
        decidedByName: actor.name,
        decidedAt: now,
        updatedAt: now,
      },
    },
  );
  if (result.matchedCount === 0) {
    throw new ApiError(409, "already_decided", "This late-arrival request has already been decided.");
  }

  await insertLateArrivalAudit(doc.registrationId, "late_arrival_decided", actor.id, actor.role, actor.name, remarks?.trim() || null, {
    requestId: id.toHexString(),
    decision,
    requestedCount: doc.requestedCount,
  }, now);

  try {
    const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
    const linked = await accounts.find({ registrationId: doc.registrationId, status: "active" }).toArray();
    const suffix = remarks?.trim() ? ` Remarks: ${remarks.trim().slice(0, 300)}` : "";
    for (const account of linked) {
      await createDelegateNotification(
        account._id,
        "account_update",
        decision === "approved" ? "Late-arrival food request approved" : "Late-arrival food request rejected",
        `Your group's late-arrival request for ${doc.requestedCount} delegate(s) was ${decision}.${suffix}`,
      ).catch(() => undefined);
    }
  } catch {
    // Notification delivery is best-effort; the decision and audit record stand.
  }

  const updated = await requests.findOne({ _id: id });
  return toLateArrivalRecord(updated ?? { ...doc, status: decision });
}

export async function listLateArrivals(input: {
  status?: string;
  registrationId?: ObjectId;
  page?: number;
  limit?: number;
}): Promise<{ items: LateArrivalRecord[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(input.limit ?? 20)));
  const filter: Record<string, unknown> = {};
  if (input.status) {
    if (!["pending", "approved", "rejected"].includes(input.status)) {
      throw new ApiError(400, "invalid_status", "Status must be pending, approved, or rejected.");
    }
    filter.status = input.status;
  }
  if (input.registrationId) filter.registrationId = input.registrationId;

  const requests = await collection<LateArrivalRequestDoc>(COLLECTIONS.lateArrivalRequests);
  const total = await requests.countDocuments(filter as never);
  const docs = await requests.find(filter as never).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray();
  return { items: docs.map(toLateArrivalRecord), total, page, limit };
}

export async function getLateArrivalById(idHex: string): Promise<LateArrivalRecord | null> {
  if (!ObjectId.isValid(idHex)) return null;
  const requests = await collection<LateArrivalRequestDoc>(COLLECTIONS.lateArrivalRequests);
  const doc = await requests.findOne({ _id: new ObjectId(idHex) });
  return doc ? toLateArrivalRecord(doc) : null;
}

export type AdminLateArrivalRecord = LateArrivalRecord & {
  group: { id: string; orgType: string; orgName: string; delegateName: string } | null;
};

export async function listLateArrivalsForAdmin(input: {
  status?: string;
  registrationId?: ObjectId;
  page?: number;
  limit?: number;
}): Promise<{ items: AdminLateArrivalRecord[]; total: number; page: number; limit: number }> {
  const result = await listLateArrivals(input);
  const ids = [...new Set(result.items.map((item) => item.registrationId))];
  if (ids.length === 0) return { ...result, items: [] };
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const docs = await registrations
    .find({ _id: { $in: ids.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id)) } })
    .toArray();
  const byId = new Map(docs.map((reg) => [reg._id.toHexString(), reg]));
  return {
    ...result,
    items: result.items.map((item) => {
      const reg = byId.get(item.registrationId);
      return {
        ...item,
        group: reg
          ? {
              id: reg._id.toHexString(),
              orgType: reg.orgType,
              orgName: reg.orgName,
              delegateName: reg.delegateName,
            }
          : null,
      };
    }),
  };
}
