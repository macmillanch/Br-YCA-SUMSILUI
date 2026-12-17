import { MongoServerError, ObjectId, type Filter } from "mongodb";

import { computeLock, WINDOW_MS } from "@/lib/auth/login-attempts";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import {
  REGISTRATION_STATUSES,
  type LoginAttemptDoc,
  type RegistrationAuditAction,
  type RegistrationAuditDoc,
  type RegistrationDoc,
  type RegistrationStatus,
  type Role,
} from "@/lib/types";
import {
  normalizePhone,
  normalizedPhones,
  searchNameOf,
  type RegistrationInput,
} from "@/lib/validation/registrations";

/**
 * The office's side of Annual Meet registration: one delegated branch or zone,
 * one record, one status.
 *
 * Two facts are unique — the delegation's name and each office-bearer's mobile
 * number — and both are enforced by indexes. A read-then-insert check is only a
 * courtesy that produces a friendly sentence; two submissions arriving together
 * must still leave exactly one record behind.
 */

/**
 * A public form asks for more attempts than a login does: a delegation may try
 * a mistyped number twice, and a whole office can share one address.
 */
export const REGISTRATION_MAX_ATTEMPTS = 10;

function throttleKey(ip: string): string {
  return `registration|${ip || "unknown"}`;
}

export async function checkRegistrationThrottle(
  ip: string,
  now = new Date(),
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const attempts = await collection<LoginAttemptDoc>(COLLECTIONS.registrationAttempts);
  const doc = await attempts.findOne({ key: throttleKey(ip), expiresAt: { $gt: now } });
  if (!doc) return { allowed: true, retryAfterSec: 0 };
  return computeLock(
    { count: doc.count, firstAt: doc.firstAt.getTime() },
    now.getTime(),
    REGISTRATION_MAX_ATTEMPTS,
  );
}

/**
 * Every attempt that reaches the server is counted, valid or not: a form that
 * only counts successes is a form a script can hammer with rubbish.
 */
export async function recordRegistrationAttempt(ip: string, now = new Date()): Promise<void> {
  const attempts = await collection<LoginAttemptDoc>(COLLECTIONS.registrationAttempts);
  const key = throttleKey(ip);
  const existing = await attempts.findOne({ key, expiresAt: { $gt: now } });
  if (existing) {
    await attempts.updateOne({ key }, { $inc: { count: 1 } });
    return;
  }
  await attempts.updateOne(
    { key },
    { $set: { key, count: 1, firstAt: now, expiresAt: new Date(now.getTime() + WINDOW_MS) } },
    { upsert: true },
  );
}

export type RegistrationRefusal = "duplicate_name" | "duplicate_phone";

function refusalFor(existing: RegistrationDoc, searchName: string): RegistrationRefusal {
  return existing.searchName === searchName ? "duplicate_name" : "duplicate_phone";
}

async function findDuplicate(
  searchName: string,
  phones: readonly string[],
): Promise<RegistrationRefusal | null> {
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const existing = await registrations.findOne({
    $or: [{ searchName }, { phones: { $in: [...phones] } }],
  });
  return existing ? refusalFor(existing, searchName) : null;
}

export type RegistrationActor = {
  id: ObjectId | null;
  role: Role;
  name: string;
};

/**
 * One immutable desk-history entry. Written alongside the change it describes;
 * the register itself carries only the latest verification stamps, so this is
 * where "who changed the delegate count, why, and from what" stays provable.
 */
export async function logRegistrationAudit(
  registrationId: ObjectId,
  action: RegistrationAuditAction,
  actor: RegistrationActor,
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
    details: options.details ?? null,
    createdAt: options.now ?? new Date(),
  });
}

export type RegistrationWrite =
  | { result: "written"; id: ObjectId }
  | { result: RegistrationRefusal };

/**
 * Normalizes the submission and writes it. The unique indexes are the real
 * lock; when one refuses the insert, its key says which fact was already taken
 * so the person is told the useful sentence rather than "something went wrong".
 */
export async function registerDelegation(input: RegistrationInput): Promise<RegistrationWrite> {
  const searchName = searchNameOf(input.orgName);
  const phones = normalizedPhones(input);

  const duplicate = await findDuplicate(searchName, phones);
  if (duplicate) return { result: duplicate };

  const now = new Date();
  const doc: RegistrationDoc = {
    _id: new ObjectId(),
    orgType: input.orgType,
    orgName: input.orgName,
    searchName,
    delegateName: input.delegateName,
    memberCount: input.memberCount,
    presidentPhone: input.presidentPhone ? (normalizePhone(input.presidentPhone) ?? "") : "",
    gsPhone: input.gsPhone ? (normalizePhone(input.gsPhone) ?? "") : "",
    phones,
    accommodation: input.accommodation,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  try {
    const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
    const inserted = await registrations.insertOne(doc);
    return { result: "written", id: inserted.insertedId };
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      const pattern = error.keyPattern as Record<string, unknown> | undefined;
      return { result: pattern?.searchName ? "duplicate_name" : "duplicate_phone" };
    }
    throw error;
  }
}

export type AdminRegistration = {
  id: string;
  orgType: RegistrationDoc["orgType"];
  orgName: string;
  delegateName: string;
  memberCount: number;
  presidentPhone: string;
  gsPhone: string;
  accommodation: "yes" | "no";
  status: RegistrationStatus;
  createdAt: string;
  updatedAt: string;
  phoneVerifiedAt?: string | null;
  phoneVerifiedByName?: string | null;
  arrivalVerifiedAt?: string | null;
  arrivalVerifiedByName?: string | null;
  arrivalReviewedAt?: string | null;
  arrivalReviewedByName?: string | null;
  arrivalReviewDecision?: "accepted" | "rejected" | null;
};

/**
 * Records written before the register was hardened carry no `status` or
 * `updatedAt`. They read as pending; a missing field must not turn the whole
 * page into "temporarily unavailable".
 */
function statusOf(doc: RegistrationDoc): RegistrationStatus {
  return isRegistrationStatus(doc.status) ? doc.status : "pending";
}

function isoDate(value: unknown): string {
  return value instanceof Date ? value.toISOString() : "";
}

export function toAdminRegistration(doc: RegistrationDoc): AdminRegistration {
  return {
    id: doc._id.toHexString(),
    orgType: doc.orgType,
    orgName: doc.orgName,
    delegateName: doc.delegateName,
    memberCount: doc.memberCount,
    presidentPhone: doc.presidentPhone,
    gsPhone: doc.gsPhone,
    accommodation: doc.accommodation,
    status: statusOf(doc),
    createdAt: isoDate(doc.createdAt),
    updatedAt: isoDate(doc.updatedAt ?? doc.createdAt),
    phoneVerifiedAt: doc.phoneVerifiedAt ? isoDate(doc.phoneVerifiedAt) : null,
    phoneVerifiedByName: doc.phoneVerifiedByName ?? null,
    arrivalVerifiedAt: doc.arrivalVerifiedAt ? isoDate(doc.arrivalVerifiedAt) : null,
    arrivalVerifiedByName: doc.arrivalVerifiedByName ?? null,
    arrivalReviewedAt: doc.arrivalReviewedAt ? isoDate(doc.arrivalReviewedAt) : null,
    arrivalReviewedByName: doc.arrivalReviewedByName ?? null,
    arrivalReviewDecision: doc.arrivalReviewDecision ?? null,
  };
}

export type RegistrationCounts = Record<RegistrationStatus, number>;

export type RegistrationsPage =
  | {
      state: "ok";
      items: AdminRegistration[];
      counts: RegistrationCounts;
      total: number;
    }
  | { state: "unavailable" };

const EMPTY_COUNTS: RegistrationCounts = {
  pending: 0,
  confirmed: 0,
  waitlisted: 0,
  declined: 0,
};

/**
 * The register as a spreadsheet leaves the site, phones included, so only
 * the roles that ring the branches may take it out. Super-admin passes
 * implicitly like every allowlist.
 */
export const EXPORT_REGISTRATIONS: readonly Role[] = ["editor", "treasurer"];

/** The most rows one export request may return; the rest is paged with `offset`. */
export const REGISTRATIONS_EXPORT_MAX_ROWS = 1000;

function registrationFilter(status?: RegistrationStatus): Filter<RegistrationDoc> {
  return status === undefined
    ? {}
    : status === "pending"
      ? { $or: [{ status: "pending" }, { status: { $exists: false } }] }
      : { status };
}

/**
 * The admin list, optionally narrowed to one status. Counts always describe the
 * whole register, so the filter chips do not change meaning when one is chosen.
 */
export async function readRegistrations(
  status?: RegistrationStatus,
): Promise<RegistrationsPage> {
  try {
    const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
    const filter = registrationFilter(status);
    const [docs, statuses] = await Promise.all([
      registrations.find(filter).sort({ createdAt: -1 }).toArray(),
      registrations.find({}, { projection: { status: 1 } }).toArray(),
    ]);

    const counts = { ...EMPTY_COUNTS };
    for (const doc of statuses) {
      counts[statusOf(doc)] += 1;
    }

    return {
      state: "ok",
      items: docs.map(toAdminRegistration),
      counts,
      total: statuses.length,
    };
  } catch (error) {
    console.error("registrations could not be read", error);
    return { state: "unavailable" };
  }
}

export type RegistrationsExportPage =
  | { state: "ok"; items: AdminRegistration[]; total: number }
  | { state: "unavailable" };

/**
 * One bounded page of the register for the CSV download: the matching total
 * is counted, then exactly `limit` rows are read at `offset`. No read here
 * is unbounded, however large the register grows.
 */
export async function readRegistrationsExport(
  status: RegistrationStatus | undefined,
  limit: number,
  offset: number,
): Promise<RegistrationsExportPage> {
  try {
    const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
    const filter = registrationFilter(status);
    const [total, docs] = await Promise.all([
      registrations.countDocuments(filter),
      registrations.find(filter).sort({ createdAt: -1 }).skip(offset).limit(limit).toArray(),
    ]);
    return { state: "ok", items: docs.map(toAdminRegistration), total };
  } catch (error) {
    console.error("registrations could not be exported", error);
    return { state: "unavailable" };
  }
}

/**
 * The download's own audit entry. It belongs to no single delegation, so
 * `registrationId` is null; `details` carries the export's scope (filter,
 * page, row count) and never any exported personal data.
 */
export async function logRegistrationsExportAudit(
  actor: RegistrationActor,
  details: Record<string, unknown>,
  now = new Date(),
): Promise<void> {
  const audit = await collection<RegistrationAuditDoc>(COLLECTIONS.registrationAudit);
  await audit.insertOne({
    _id: new ObjectId(),
    registrationId: null,
    action: "registrations_exported",
    actorId: actor.id,
    actorRole: actor.role,
    actorName: actor.name,
    reason: null,
    details,
    createdAt: now,
  });
}

export type StatusWrite = { result: "written" } | { result: "not_found" };

export async function setRegistrationStatus(
  id: ObjectId,
  status: RegistrationStatus,
  byId: ObjectId | null,
  now = new Date(),
  actor?: RegistrationActor,
): Promise<StatusWrite> {
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const before = actor
    ? await registrations.findOne({ _id: id }, { projection: { status: 1 } })
    : null;
  const updated = await registrations.updateOne(
    { _id: id },
    {
      $set: {
        status,
        updatedAt: now,
        statusChangedAt: now,
        statusChangedById: byId,
      },
    },
  );
  if (updated.matchedCount === 0) return { result: "not_found" };
  if (actor && before) {
    await logRegistrationAudit(id, "status_changed", actor, {
      details: { from: statusOf(before as RegistrationDoc), to: status },
      now,
    });
  }
  return { result: "written" };
}

/* --------------------------------------------------------------------- csv */

const CSV_HEADERS = [
  "Received (IST)",
  "Type",
  "Branch or zone",
  "Lead delegate",
  "Members",
  "President",
  "General secretary",
  "Accommodation",
  "Status",
] as const;

/**
 * A cell is quoted only when it has to be: commas, quotes and line breaks are
 * what a spreadsheet reads as structure, and a branch name is allowed to
 * contain any of them.
 */
export function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function registrationsCsv(items: readonly AdminRegistration[]): string {
  const rows = items.map((item) =>
    [
      istTimestamp(item.createdAt),
      item.orgType,
      item.orgName,
      item.delegateName,
      item.memberCount,
      formatPhone(item.presidentPhone),
      formatPhone(item.gsPhone),
      item.accommodation,
      item.status,
    ]
      .map(csvCell)
      .join(","),
  );
  return [CSV_HEADERS.map(csvCell).join(","), ...rows].join("\r\n");
}

/** The office reads IST; a timestamp stored in UTC is not the day they wrote. */
export function istTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** `98765 43210` reads better than ten digits run together. */
export function formatPhone(value: string): string {
  return /^\d{10}$/.test(value) ? `${value.slice(0, 5)} ${value.slice(5)}` : value;
}

/** The statuses are a fixed list, so a URL or body cannot invent one. */
export function isRegistrationStatus(value: unknown): value is RegistrationStatus {
  return (
    typeof value === "string" &&
    (REGISTRATION_STATUSES as readonly string[]).includes(value)
  );
}
