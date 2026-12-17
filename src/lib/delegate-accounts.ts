import { MongoServerError, ObjectId, type Filter } from "mongodb";
import bcrypt from "bcryptjs";

import { ApiError } from "@/lib/api-response";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import type {
  DelegateAccountDoc,
  DelegateAccountStatus,
  DelegateClassification,
  RegistrationDoc,
  DelegateNotificationCategory,
  DelegateNotificationDoc,
  DelegateNotificationSubDoc,
  DelegateSessionDoc,
  NotificationDeliveryAttemptDoc,
} from "@/lib/types";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { hashToken } from "@/lib/auth/session";
import { randomBytes } from "node:crypto";

export type DelegateAccountInput = {
  registrationId: ObjectId | null;
  delegateName: string;
  classification: DelegateClassification;
  zone?: string;
  branch?: string;
  specialDesignation?: string;
  specialReason?: string;
  specialOrganization?: string;
  username?: string;
  password?: string;
};

export type DelegateAccountWrite =
  | { result: "written"; id: ObjectId }
  | { result: "duplicate_username" };

export async function delegateAccountExists(username: string): Promise<boolean> {
  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  const doc = await accounts.findOne({ username });
  return doc !== null;
}

export async function createDelegateAccount(input: DelegateAccountInput): Promise<DelegateAccountWrite> {
  const trimmedName = input.delegateName.trim();
  if (!trimmedName) {
    throw new ApiError(400, "validation_failed", "Delegate name is required.");
  }

  const trimmedZone = input.zone?.trim();
  const trimmedBranch = input.branch?.trim();
  const trimmedSpecialDesignation = input.specialDesignation?.trim();
  const trimmedSpecialReason = input.specialReason?.trim();
  const trimmedSpecialOrganization = input.specialOrganization?.trim();

  // Classification validation
  if (input.classification === "special") {
    if (!trimmedSpecialDesignation) {
      throw new ApiError(
        400,
        "validation_failed",
        "Special Delegate requires a designation or position.",
      );
    }
    if (!trimmedSpecialReason) {
      throw new ApiError(
        400,
        "validation_failed",
        "Special Delegate requires a reason or invitation reference.",
      );
    }
    if (trimmedZone || trimmedBranch) {
      throw new ApiError(
        400,
        "validation_failed",
        "Special Delegates do not require a Zone or Branch.",
      );
    }
  } else if (input.classification === "zone") {
    if (!trimmedZone) {
      throw new ApiError(
        400,
        "validation_failed",
        "Zone Delegate requires a valid Zone.",
      );
    }
  } else if (input.classification === "branch") {
    if (!trimmedBranch) {
      throw new ApiError(
        400,
        "validation_failed",
        "Branch Delegate requires a valid Branch.",
      );
    }
    if (trimmedZone) {
      // Zone is optional for Branch delegates
    }
  }

  // Username generation or validation
  let username = input.username?.trim();
  if (!username) {
    // Generate a safe username from the delegate name
    const base = trimmedName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const suffix = randomBytes(4).toString("hex");
    username = base ? `${base}_${suffix}` : `delegate_${suffix}`;
  }

  // Check username availability
  if (await delegateAccountExists(username)) {
    return { result: "duplicate_username" };
  }

  // Generate password if not provided
  const password = input.password ?? generateTemporaryPassword();

  // Validate password strength (for generated passwords, always valid)
  if (input.password && password.length < 10) {
    throw new ApiError(400, "validation_failed", "Password must be at least 10 characters.");
  }

  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  const doc: DelegateAccountDoc = {
    _id: new ObjectId(),
    registrationId: input.registrationId,
    delegateName: trimmedName,
    classification: input.classification,
    zone: trimmedZone,
    branch: trimmedBranch,
    specialDesignation: trimmedSpecialDesignation,
    specialReason: trimmedSpecialReason,
    specialOrganization: trimmedSpecialOrganization,
    username,
    passwordHash: await hashPassword(password),
    status: "active",
    firstLogin: true,
    notificationEnabled: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  try {
    await accounts.insertOne(doc);
    return { result: "written", id: doc._id };
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      return { result: "duplicate_username" };
    }
    throw error;
  }
}

export async function getDelegateAccountById(id: ObjectId): Promise<DelegateAccountDoc | null> {
  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  return accounts.findOne({ _id: id });
}

export type PublicDelegateAccount = {
  id: string;
  registrationId: string | null;
  delegateName: string;
  classification: DelegateClassification;
  zone: string | null;
  branch: string | null;
  specialDesignation: string | null;
  specialReason: string | null;
  specialOrganization: string | null;
  username: string;
  status: DelegateAccountStatus;
  firstLogin: boolean;
  lastLoginAt: string | null;
  notificationEnabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export function toPublicDelegateAccount(doc: DelegateAccountDoc): PublicDelegateAccount {
  return {
    id: doc._id.toHexString(),
    registrationId: doc.registrationId?.toHexString() ?? null,
    delegateName: doc.delegateName,
    classification: doc.classification,
    zone: doc.zone ?? null,
    branch: doc.branch ?? null,
    specialDesignation: doc.specialDesignation ?? null,
    specialReason: doc.specialReason ?? null,
    specialOrganization: doc.specialOrganization ?? null,
    username: doc.username,
    status: doc.status,
    firstLogin: doc.firstLogin,
    lastLoginAt: doc.lastLoginAt?.toISOString() ?? null,
    notificationEnabled: doc.notificationEnabled,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export type DelegateLinkedRegistration = {
  id: string;
  orgType: RegistrationDoc["orgType"];
  orgName: string;
  delegateName: string;
  memberCount: number;
  accommodation: RegistrationDoc["accommodation"];
  status: RegistrationDoc["status"];
};

export async function getRegistrationForDelegateAccount(
  account: DelegateAccountDoc,
): Promise<DelegateLinkedRegistration | null> {
  if (!account.registrationId) return null;
  const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
  const reg = await registrations.findOne({ _id: account.registrationId });
  if (!reg) return null;
  return {
    id: reg._id.toHexString(),
    orgType: reg.orgType,
    orgName: reg.orgName,
    delegateName: reg.delegateName,
    memberCount: reg.memberCount,
    accommodation: reg.accommodation,
    status: reg.status,
  };
}

export async function getDelegateAccountByUsername(username: string): Promise<DelegateAccountDoc | null> {
  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  return accounts.findOne({ username });
}

export type AdminDelegateAccountRecord = PublicDelegateAccount & {
  registration: {
    id: string;
    orgType: RegistrationDoc["orgType"];
    orgName: string;
    memberCount: number;
    status: RegistrationDoc["status"];
  } | null;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listDelegateAccounts(input: {
  search?: string;
  status?: string;
  classification?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: AdminDelegateAccountRecord[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(input.limit ?? 20)));
  const filter: Filter<DelegateAccountDoc> = {};
  if (input.status) {
    if (!["active", "suspended", "revoked"].includes(input.status)) {
      throw new ApiError(400, "validation_failed", "Delegate account status is invalid.");
    }
    filter.status = input.status as DelegateAccountStatus;
  }
  if (input.classification) {
    if (!["zone", "branch", "special"].includes(input.classification)) {
      throw new ApiError(400, "validation_failed", "Delegate classification is invalid.");
    }
    filter.classification = input.classification as DelegateClassification;
  }
  const search = input.search?.trim();
  if (search) {
    const pattern = escapeRegExp(search);
    filter.$or = [
      { delegateName: { $regex: pattern, $options: "i" } },
      { username: { $regex: pattern, $options: "i" } },
      { zone: { $regex: pattern, $options: "i" } },
      { branch: { $regex: pattern, $options: "i" } },
    ];
  }

  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  const total = await accounts.countDocuments(filter);
  const docs = await accounts.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray();
  const registrationIds = [...new Set(docs.flatMap((doc) => (doc.registrationId ? [doc.registrationId] : [])))];
  const registrations = registrationIds.length
    ? await (await collection<RegistrationDoc>(COLLECTIONS.registrations))
        .find({ _id: { $in: registrationIds } })
        .toArray()
    : [];
  const byId = new Map(registrations.map((reg) => [reg._id.toHexString(), reg]));

  return {
    total,
    page,
    limit,
    items: docs.map((doc) => {
      const reg = doc.registrationId ? byId.get(doc.registrationId.toHexString()) : undefined;
      return {
        ...toPublicDelegateAccount(doc),
        registration: reg
          ? {
              id: reg._id.toHexString(),
              orgType: reg.orgType,
              orgName: reg.orgName,
              memberCount: reg.memberCount,
              status: reg.status,
            }
          : null,
      };
    }),
  };
}

async function destroyDelegateSessions(delegateId: ObjectId): Promise<void> {
  const sessions = await collection<DelegateSessionDoc>(COLLECTIONS.delegateSessions);
  await sessions.deleteMany({ delegateId }).catch(() => undefined);
}

export async function updateDelegateAccountStatus(
  id: ObjectId,
  status: DelegateAccountStatus,
): Promise<void> {
  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  const updated = await accounts.updateOne({ _id: id }, { $set: { status, updatedAt: new Date() } });
  if (updated.matchedCount === 0) {
    throw new ApiError(404, "not_found", "No such delegate account.");
  }
  if (status !== "active") await destroyDelegateSessions(id);
}

export async function resetDelegatePassword(id: ObjectId, password: string): Promise<void> {
  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  const updated = await accounts.updateOne(
    { _id: id },
    {
      $set: {
        passwordHash: await hashPassword(password),
        firstLogin: true,
        updatedAt: new Date(),
      },
    },
  );
  if (updated.matchedCount === 0) {
    throw new ApiError(404, "not_found", "No such delegate account.");
  }
  await destroyDelegateSessions(id);
}

export async function markFirstLoginComplete(id: ObjectId): Promise<void> {
  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  const updated = await accounts.updateOne(
    { _id: id },
    { $set: { firstLogin: false, updatedAt: new Date() } },
  );
  if (updated.matchedCount === 0) {
    throw new ApiError(404, "not_found", "No such delegate account.");
  }
}

export async function touchDelegateLastLogin(id: ObjectId): Promise<void> {
  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  await accounts.updateOne({ _id: id }, { $set: { lastLoginAt: new Date(), updatedAt: new Date() } });
}

export async function toggleNotificationPreference(
  id: ObjectId,
  enabled: boolean,
): Promise<void> {
  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  const updated = await accounts.updateOne(
    { _id: id },
    { $set: { notificationEnabled: enabled, updatedAt: new Date() } },
  );
  if (updated.matchedCount === 0) {
    throw new ApiError(404, "not_found", "No such delegate account.");
  }
}

export async function verifyDelegatePassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return verifyPassword(password, hash);
}

export async function verifyDelegateCredentials(
  username: string,
  password: string,
): Promise<{ account: DelegateAccountDoc } | null> {
  const accounts = await collection<DelegateAccountDoc>(COLLECTIONS.delegateAccounts);
  const account = await accounts.findOne({ username });
  if (!account) return null;

  const matches = await verifyDelegatePassword(password, account.passwordHash);
  if (!matches) return null;

  if (account.status !== "active") return null;

  return { account };
}

export async function getDelegateNotifications(
  delegateId: ObjectId,
  limit: number = 50,
): Promise<DelegateNotificationDoc[]> {
  const notifications = await collection<DelegateNotificationDoc>(COLLECTIONS.delegateNotifications);
  return notifications
    .find({ delegateId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
}

export async function getUnreadNotificationCount(delegateId: ObjectId): Promise<number> {
  const notifications = await collection<DelegateNotificationDoc>(COLLECTIONS.delegateNotifications);
  return notifications.countDocuments({ delegateId, read: false });
}

export async function markNotificationRead(id: ObjectId): Promise<void> {
  const notifications = await collection<DelegateNotificationDoc>(COLLECTIONS.delegateNotifications);
  const updated = await notifications.updateOne(
    { _id: id },
    { $set: { read: true } },
  );
  if (updated.matchedCount === 0) {
    throw new ApiError(404, "not_found", "No such notification.");
  }
}

/**
 * Ownership-scoped read marking for delegate-facing routes: the update only
 * matches a notification belonging to the signed-in delegate, so one delegate
 * cannot mark another delegate's notification as read (IDOR guard).
 */
export async function markNotificationReadForDelegate(id: ObjectId, delegateId: ObjectId): Promise<void> {
  const notifications = await collection<DelegateNotificationDoc>(COLLECTIONS.delegateNotifications);
  const updated = await notifications.updateOne(
    { _id: id, delegateId },
    { $set: { read: true } },
  );
  if (updated.matchedCount === 0) {
    throw new ApiError(404, "not_found", "No such notification.");
  }
}

export async function createDelegateNotification(
  delegateId: ObjectId,
  category: DelegateNotificationCategory,
  title: string,
  body: string,
): Promise<ObjectId> {
  const notifications = await collection<DelegateNotificationDoc>(COLLECTIONS.delegateNotifications);
  const doc = {
    _id: new ObjectId(),
    delegateId,
    category,
    title,
    body,
    read: false,
    createdAt: new Date(),
  };
  await notifications.insertOne(doc);
  return doc._id;
}

export async function createDelegateNotificationSub(
  delegateId: ObjectId,
  endpoint: string,
  p256dh: string,
  auth: string,
): Promise<ObjectId> {
  const subs = await collection<DelegateNotificationSubDoc>(COLLECTIONS.delegateNotificationSubs);
  const doc = {
    _id: new ObjectId(),
    delegateId,
    endpoint,
    p256dh,
    auth,
    active: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  try {
    await subs.insertOne(doc);
    return doc._id;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      const existing = await subs.findOne({ endpoint });
      if (existing) {
        const updated = await subs.updateOne(
          { endpoint },
          {
            $set: {
              p256dh,
              auth,
              active: true,
              updatedAt: new Date(),
            },
          },
        );
        if (updated.matchedCount === 0) {
          throw new ApiError(500, "server_error", "Failed to update notification subscription.");
        }
        return existing._id;
      }
      throw new ApiError(500, "server_error", "Failed to create notification subscription.");
    }
    throw error;
  }
}

export async function removeDelegateNotificationSub(endpoint: string): Promise<void> {
  const subs = await collection<DelegateNotificationSubDoc>(COLLECTIONS.delegateNotificationSubs);
  const deleted = await subs.updateOne(
    { endpoint },
    { $set: { active: false, updatedAt: new Date() } },
  );
  if (deleted.matchedCount === 0) {
    throw new ApiError(404, "not_found", "No such notification subscription.");
  }
}

export async function recordDeliveryAttempt(
  notificationId: ObjectId,
  delegateId: ObjectId,
  method: "in_app" | "web_push",
  status: "pending" | "sent" | "failed",
  error?: string,
): Promise<void> {
  const attempts = await collection<NotificationDeliveryAttemptDoc>(COLLECTIONS.notificationDeliveryAttempts);
  await attempts.insertOne({
    _id: new ObjectId(),
    notificationId,
    delegateId,
    method,
    status,
    error,
    createdAt: new Date(),
  });
}

export function generateTemporaryPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomBytes(16);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}
