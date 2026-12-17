import type { Document } from "mongodb";

export const COLLECTIONS = {
  users: "users",
  sessions: "sessions",
  members: "members",
  notices: "notices",
  financialYears: "financialYears",
  transactions: "transactions",
  donations: "donations",
  projects: "projects",
  projectUpdates: "projectUpdates",
  galleryItems: "galleryItems",
  settings: "settings",
  loginAttempts: "loginAttempts",
  registrationAttempts: "registrationAttempts",
  registrations: "registrations",
  delegateAccounts: "delegateAccounts",
  delegateSessions: "delegateSessions",
  delegateNotifications: "delegateNotifications",
  delegateNotificationSubs: "delegateNotificationSubs",
  notificationDeliveryAttempts: "notificationDeliveryAttempts",
  // Annual Meet 2027 management
  annualMeetDelegates: "annualMeetDelegates",
  meetingCredentials: "meetingCredentials",
  mealCollections: "mealCollections",
  mealEntitlements: "mealEntitlements",
  registrationAudit: "registrationAudit",
  programmeSessions: "programmeSessions",
  lateArrivalRequests: "lateArrivalRequests",
  eventAnnouncements: "eventAnnouncements",
  eventDocuments: "eventDocuments",
  eventInfoPages: "eventInfoPages",
} as const;

export type CollectionName = keyof typeof COLLECTIONS;

export type IndexSpec = {
  key: Document;
  unique?: boolean;
  /** With 0, MongoDB deletes each row once the indexed date has passed. */
  expireAfterSeconds?: number;
  /**
   * A unique index over a field that older rows may not have. Without it, every
   * document missing the field would collide on the same null.
   */
  sparse?: boolean;
  /** Restrict a unique index to matching documents (partial unique index). */
  partialFilterExpression?: Document;
};

/**
 * The one definition of what is indexed. The seed script and the running app
 * both read this, so they cannot drift apart.
 */
export const INDEX_SPECS: Record<CollectionName, IndexSpec[]> = {
  users: [{ key: { email: 1 }, unique: true }],
  sessions: [
    { key: { tokenHash: 1 }, unique: true },
    { key: { userId: 1 } },
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ],
  members: [{ key: { memberType: 1, current: 1, order: 1 } }, { key: { name: 1 } }],
  notices: [
    { key: { slug: 1 }, unique: true },
    { key: { status: 1, publishedAt: -1 } },
    { key: { kind: 1, status: 1, publishedAt: -1 } },
  ],
  financialYears: [{ key: { label: 1 }, unique: true }],
  transactions: [
    { key: { yearId: 1, date: -1 } },
    { key: { yearId: 1, type: 1, category: 1 } },
    { key: { projectId: 1 } },
    { key: { voucherNo: 1 } },
  ],
  donations: [
    { key: { date: -1 } },
    { key: { acknowledgePublicly: 1, date: -1 } },
    // One voucher to one donation, both ways: the acknowledgement list and the
    // accounts are the same entry seen twice.
    { key: { transactionId: 1 }, unique: true },
  ],
  projects: [{ key: { slug: 1 }, unique: true }, { key: { status: 1, order: 1 } }],
  projectUpdates: [{ key: { projectId: 1, date: -1 } }],
  galleryItems: [{ key: { album: 1, order: 1 } }, { key: { eventId: 1 } }],
  settings: [{ key: { key: 1 }, unique: true }],
  loginAttempts: [
    { key: { key: 1 }, unique: true },
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ],
  registrationAttempts: [
    { key: { key: 1 }, unique: true },
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ],
  registrations: [
    // One delegation registers once, and one mobile number belongs to one
    // delegation. Both are enforced by the index rather than a read-then-write,
    // so two submissions arriving together cannot both pass a duplicate check.
    { key: { searchName: 1 }, unique: true },
    { key: { phones: 1 }, unique: true, sparse: true },
    { key: { status: 1, createdAt: -1 } },
    { key: { createdAt: -1 } },
  ],
  delegateAccounts: [
    { key: { username: 1 }, unique: true },
    { key: { registrationId: 1, classification: 1 } },
    { key: { status: 1, createdAt: -1 } },
    { key: { createdAt: -1 } },
  ],
  delegateSessions: [
    { key: { tokenHash: 1 }, unique: true },
    { key: { delegateId: 1 } },
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ],
  delegateNotifications: [
    { key: { delegateId: 1, createdAt: -1 } },
    { key: { delegateId: 1, read: 1, createdAt: -1 } },
    { key: { category: 1, createdAt: -1 } },
  ],
  delegateNotificationSubs: [
    { key: { delegateId: 1, active: 1 } },
    { key: { endpoint: 1 }, unique: true },
  ],
  notificationDeliveryAttempts: [
    { key: { notificationId: 1, delegateId: 1 } },
    { key: { delegateId: 1, createdAt: -1 } },
    { key: { method: 1, status: 1 } },
  ],
  // Annual Meet 2027 management
  annualMeetDelegates: [
    { key: { registrationId: 1 }, unique: true },
    { key: { delegationId: 1, name: 1 } },
    { key: { mealStatus: 1, mealDate: 1 } },
  ],
  meetingCredentials: [
    { key: { tokenHash: 1 }, unique: true },
    // Exactly one ACTIVE credential per group, enforced by the database
    // (Phase 4B-4 Step 3; applied via scripts/qr-active-credential-index.ts).
    { key: { registrationId: 1 }, unique: true, partialFilterExpression: { revoked: false } },
  ],
  mealCollections: [
    { key: { idempotencyKey: 1 }, unique: true },
    { key: { registrationId: 1, mealSession: 1 } },
    { key: { collectedById: 1, collectedAt: -1 } },
    { key: { mealSession: 1, collectedAt: -1 } },
  ],
  mealEntitlements: [
    { key: { registrationId: 1, mealSession: 1 }, unique: true },
  ],
  registrationAudit: [
    { key: { registrationId: 1, createdAt: -1 } },
    { key: { actorId: 1, createdAt: -1 } },
  ],
  programmeSessions: [
    { key: { day: 1, order: 1 } },
    { key: { day: 1, start: 1 } },
    { key: { published: 1, day: 1, order: 1 } },
  ],
  lateArrivalRequests: [
    { key: { registrationId: 1, createdAt: -1 } },
    { key: { status: 1, createdAt: -1 } },
    { key: { requestedById: 1, createdAt: -1 } },
  ],
  eventAnnouncements: [
    { key: { status: 1, publishedAt: -1 } },
    { key: { status: 1, createdAt: -1 } },
  ],
  eventDocuments: [
    { key: { status: 1, publishedAt: -1 } },
    { key: { status: 1, createdAt: -1 } },
  ],
  eventInfoPages: [
    { key: { key: 1 }, unique: true },
    { key: { status: 1, publishedAt: -1 } },
  ],
};
