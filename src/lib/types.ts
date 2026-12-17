import type { ObjectId } from "mongodb";

/**
 * Document shapes are type aliases, never interfaces. The driver constrains its
 * schema generic to `Document`, an index-signature type, and TypeScript only
 * gives an implicit index signature to object-literal types — an interface
 * fails that constraint and forces a cast at every call site.
 */

export const ROLES = [
  "super_admin",
  "editor",
  "treasurer",
  "food_staff",
  "receptionist",
  "registration_office",
  "group_leader",
] as const;
export type Role = (typeof ROLES)[number];

export type UserDoc = {
  _id: ObjectId;
  email: string;
  passwordHash: string;
  name: string;
  phone?: string;
  role: Role;
  active: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  /** For group_leader role: links this leader to their delegation. */
  registrationId?: ObjectId | null;
};

export type SessionDoc = {
  _id: ObjectId;
  tokenHash: string;
  userId: ObjectId;
  expiresAt: Date;
  createdAt: Date;
  userAgent?: string;
};

export type LoginAttemptDoc = {
  _id: ObjectId;
  key: string;
  count: number;
  firstAt: Date;
  expiresAt: Date;
};

/* ------------------------------------------------------------ registration */

export const REGISTRATION_ORG_TYPES = ["branch", "zonal"] as const;
export type RegistrationOrgType = (typeof REGISTRATION_ORG_TYPES)[number];

export const REGISTRATION_STATUSES = [
  "pending",
  "confirmed",
  "waitlisted",
  "declined",
] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const REGISTRATION_STATUS_LABEL: Record<RegistrationStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  waitlisted: "Waitlisted",
  declined: "Declined",
};

/**
 * One delegation's registration for the Annual Meet.
 *
 * `searchName` is the branch or zone name folded to a comparable form, and
 * `phones` holds the contact numbers reduced to ten digits — both exist so the
 * database, not a find-then-insert, is what refuses a second registration of
 * the same delegation or the same office-bearer's number.
 */
export type RegistrationDoc = {
  _id: ObjectId;
  orgType: RegistrationOrgType;
  orgName: string;
  searchName: string;
  delegateName: string;
  memberCount: number;
  presidentPhone: string;
  gsPhone: string;
  /** The non-empty numbers above, normalized and de-duplicated. */
  phones: string[];
  accommodation: "yes" | "no";
  status: RegistrationStatus;
  createdAt: Date;
  updatedAt: Date;
  statusChangedAt?: Date;
  statusChangedById?: ObjectId | null;
  /* Annual Meet desk workflow: verification stamps are who/when evidence, the
     audit collection below is the full history. Names are snapshotted so the
     desk screens never need a second lookup to say who verified a delegation. */
  phoneVerifiedAt?: Date | null;
  phoneVerifiedById?: ObjectId | null;
  phoneVerifiedByName?: string | null;
  arrivalVerifiedAt?: Date | null;
  arrivalVerifiedById?: ObjectId | null;
  arrivalVerifiedByName?: string | null;
  arrivalReviewedAt?: Date | null;
  arrivalReviewedById?: ObjectId | null;
  arrivalReviewedByName?: string | null;
  arrivalReviewDecision?: "accepted" | "rejected" | null;
};

export type RegistrationAuditAction =
  | "status_changed"
  | "phone_verified"
  | "arrival_verified"
  | "arrival_reviewed"
  | "details_edited"
  | "delegate_count_corrected"
  | "correction_reported"
  | "qr_issued"
  | "qr_regenerated"
  | "qr_retrieved"
  | "qr_card_downloaded"
  | "meal_count_recorded"
  | "meal_count_corrected"
  | "late_arrival_requested"
  | "late_arrival_decided"
  | "registrations_exported";

/** One immutable entry in a delegation's desk history. Never updated or deleted. */
export type RegistrationAuditDoc = {
  _id: ObjectId;
  registrationId: ObjectId | null;
  action: RegistrationAuditAction;
  actorId: ObjectId | null;
  actorRole: Role | null;
  actorName: string | null;
  reason?: string | null;
  details?: Record<string, unknown> | null;
  createdAt: Date;
};

export type SettingsDoc = {
  _id: ObjectId;
  key: "site";
  branchName: string;
  registrationNo: string;
  branchFoundedYear: number | null;
  addressLine: string;
  district: string;
  state: string;
  phone: string;
  email: string;
  facebookUrl: string;
  whatsappNumber: string;
  aboutText: string;
  missionText: string;
  bankName: string;
  bankBranch: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
  footerNote: string;
  updatedAt: Date;
  updatedById: ObjectId | null;
};

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  lastLoginAt: string | null;
};

export const DELEGATE_CLASSIFICATIONS = ["zone", "branch", "special"] as const;
export type DelegateClassification = (typeof DELEGATE_CLASSIFICATIONS)[number];

export type DelegateAccountStatus = "active" | "suspended" | "revoked";

export type DelegateAccountDoc = {
  _id: ObjectId;
  registrationId: ObjectId | null;
  delegateName: string;
  classification: DelegateClassification;
  zone?: string;
  branch?: string;
  specialDesignation?: string;
  specialReason?: string;
  specialOrganization?: string;
  username: string;
  passwordHash: string;
  status: DelegateAccountStatus;
  firstLogin: boolean;
  lastLoginAt?: Date;
  notificationEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type DelegateSessionDoc = {
  _id: ObjectId;
  tokenHash: string;
  delegateId: ObjectId;
  expiresAt: Date;
  createdAt: Date;
  userAgent?: string;
};

export type DelegateNotificationCategory = "food_ready" | "session_reminder" | "announcement" | "account_update";

export type DelegateNotificationDoc = {
  _id: ObjectId;
  delegateId: ObjectId;
  category: DelegateNotificationCategory;
  title: string;
  body: string;
  read: boolean;
  createdAt: Date;
};

export type DelegateNotificationSubDoc = {
  _id: ObjectId;
  delegateId: ObjectId;
  endpoint: string;
  p256dh: string;
  auth: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type NotificationDeliveryAttemptDoc = {
  _id: ObjectId;
  notificationId: ObjectId;
  delegateId: ObjectId;
  method: "in_app" | "web_push";
  status: "pending" | "sent" | "failed";
  error?: string;
  createdAt: Date;
};

export type AuthContext = {
  user: UserDoc;
  sessionId: ObjectId;
};

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super admin",
  editor: "Editor",
  treasurer: "Treasurer",
  food_staff: "Food staff",
  receptionist: "Receptionist",
  registration_office: "Registration office",
  group_leader: "Group Leader",
};

/* ------------------------------------------------------------------ content */

/**
 * Dates that a human reads as a calendar day — event dates, start dates — are
 * stored as `YYYY-MM-DD` strings, never as `Date`. A `Date` is an instant, and
 * an instant stored from IST reads back as the previous day in UTC. Timestamps
 * that only the machine compares (`createdAt`) stay `Date`.
 */

export const NOTICE_KINDS = ["notice", "press_release", "announcement"] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];
export type NoticeStatus = "draft" | "published";

export type NoticeAttachment = { name: string; url: string; mimeType: string; size: number };

export type NoticeDoc = {
  _id: ObjectId;
  slug: string;
  kind: NoticeKind;
  status: NoticeStatus;
  titleEn: string;
  bodyEn: string;
  /**
   * The branch's own dispatch reference for this notice — shown on the gazette
   * detail page only when one has been entered, never invented.
   */
  referenceNumber?: string;
  /**
   * Bengali and Chakma (Chakma script) versions are optional. The public
   * language toggle only offers the languages that actually have text, so a
   * notice never presents an empty panel.
   */
  titleBn?: string;
  bodyBn?: string;
  titleCdp?: string;
  bodyCdp?: string;
  publishedAt: Date | null;
  eventDate?: string;
  venue?: string;
  attachments: NoticeAttachment[];
  authorId: ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * The four bodies the branch keeps a list of. The approval order that created
 * this committee names three of them separately — office-bearers, executive
 * members, and the advisory and auditory board — and the public page shows them
 * as three sections, so the distinction is data rather than a position string
 * someone has to spell the same way every time. `community_member` is the
 * ordinary register, shown on `/members` alone.
 */
export const MEMBER_TYPES = [
  "office_bearer",
  "executive_member",
  "advisory_board",
  "community_member",
] as const;
export type MemberType = (typeof MEMBER_TYPES)[number];

export type MemberDoc = {
  _id: ObjectId;
  name: string;
  memberType: MemberType;
  /** Free text — President, General Secretary, Executive Member… */
  position?: string;
  /**
   * The approval order's "F./NAMES" column. Part of the branch's official
   * record of who holds an office, and kept out of the public payload: it is
   * information about someone who is not themselves a member of the site.
   */
  fatherName?: string;
  /** e.g. `2026-2028`. */
  term?: string;
  /** Highest qualification passed (e.g. M.A., B.A. B.Ed, Cl - X). */
  qualification?: string;
  /** Date of birth as written in the approval order; blank when not recorded. */
  dateOfBirth?: string;
  photoUrl?: string;
  phone?: string;
  email?: string;
  address?: string;
  ward?: string;
  order: number;
  /** False moves the person to "Past office-bearers". */
  current: boolean;
  /**
   * Off by default, and enforced where the payload is built rather than in the
   * UI: a number typed for the office-bearers' own use must not reach the
   * public page because someone forgot a checkbox in a form.
   */
  showContactPublicly: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export const PROJECT_STATUSES = ["proposed", "ongoing", "completed", "deferred"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export type ProjectDoc = {
  _id: ObjectId;
  slug: string;
  title: string;
  description: string;
  status: ProjectStatus;
  startDate?: string;
  targetDate?: string;
  completedDate?: string;
  sanctionedAmountPaise: number;
  beneficiaries: number;
  location?: string;
  coverImageUrl?: string;
  order: number;
  createdAt: Date;
  updatedAt: Date;
};

export type ProjectUpdateDoc = {
  _id: ObjectId;
  projectId: ObjectId;
  date: string;
  text: string;
  photos: string[];
  percentComplete: number;
  createdAt: Date;
};

export type GalleryItemDoc = {
  _id: ObjectId;
  album: string;
  caption: string;
  /** Required: the grid is read aloud, and a photo of a meeting says nothing. */
  alt: string;
  imageUrl: string;
  thumbUrl: string;
  takenAt?: string;
  eventId: ObjectId | null;
  order: number;
  uploadedById: ObjectId | null;
  createdAt: Date;
};

/* ------------------------------------------------------------------ finance */

export const TRANSACTION_TYPES = ["income", "expense"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/**
 * A fixed list, defined beside its labels in `finance-categories.ts`. Both
 * directions are declared here as one union because a transaction stores one
 * `category` whose valid values depend on its `type` — the schema checks the
 * pair, and a chart only stays comparable if nobody invents a head mid-year.
 */
export type TransactionCategory =
  | "subscription"
  | "donation"
  | "event_collection"
  | "grant"
  | "interest"
  | "other_income"
  | "event"
  | "community_welfare"
  | "education"
  | "youth"
  | "administration"
  | "maintenance"
  | "relief"
  | "other_expense";

export type FinancialYearDoc = {
  _id: ObjectId;
  /** `2026-27`. Unique, and the only form a year's name takes. */
  label: string;
  /** Always 1 April of `label`'s first year, and 31 March of its second. */
  startDate: string;
  endDate: string;
  /** The audited figure the year begins with, entered by the Treasurer. */
  openingBalancePaise: number;
  /**
   * Closing a year is the safe direction, so a Treasurer may do it; reopening
   * is not, so only a super-admin may, and the reason is kept (§8).
   */
  locked: boolean;
  lockedAt?: Date;
  lockedById?: ObjectId | null;
  unlockReason?: string;
  auditPdfUrl?: string;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * One edit, recorded rather than overwritten. An NGO ledger that can be
 * silently amended is not a transparent ledger (§6), so `reason` is required by
 * the schema and the trail is shown to the office-bearers. The public page
 * shows the current figures; this is the record behind them.
 */
export type TransactionRevision = {
  at: Date;
  byId: ObjectId | null;
  /** Already rendered for reading: amounts as rupees, categories as labels. */
  changes: { field: string; from: string; to: string }[];
  reason: string;
};

export type TransactionDoc = {
  _id: ObjectId;
  /** Derived from `date` on the server. Never taken from the browser. */
  yearId: ObjectId;
  date: string;
  type: TransactionType;
  category: TransactionCategory;
  description: string;
  /**
   * Always positive. The direction comes from `type`, so an expense of `-5000`
   * cannot quietly add to the balance it was meant to reduce.
   */
  amountPaise: number;
  voucherNo: string;
  /** `receivedFrom` on an income line, `paidTo` on an expense one. */
  party: string;
  projectId?: ObjectId;
  entryById: ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
  revisions: TransactionRevision[];
};

export type DonationDoc = {
  _id: ObjectId;
  donorName: string;
  amountPaise: number;
  date: string;
  purpose: string;
  /** Off unless the donor agrees: a name on this list is a published name. */
  acknowledgePublicly: boolean;
  /**
   * The voucher this created. Unique in both directions, and the reason the
   * donation form is the only way to change the ledger line — the acknowledgement
   * list and the accounts cannot then drift apart (§6).
   */
  transactionId: ObjectId;
  recordedById: ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
};

/* ------------------------------------------------- annual meet 2027 */

export const MEAL_TYPES = ["breakfast", "lunch", "dinner"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const SESSION_TYPES = ["plenary", "session", "meal", "break", "ceremony", "cultural"] as const;
export type SessionType = (typeof SESSION_TYPES)[number];

export type ProgrammeSessionDoc = {
  _id: ObjectId;
  day: number;
  title: string;
  description: string;
  start: number;
  end: number;
  venue: string;
  zone: string;
  type: SessionType;
  order: number;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
  updatedById?: ObjectId | null;
};

export type AnnualMeetDelegateDoc = {
  _id: ObjectId;
  registrationId: ObjectId;
  delegationId: ObjectId;
  orgType: RegistrationOrgType;
  orgName: string;
  searchName: string;
  delegateName: string;
  memberCount: number;
  phones: string[];
  accommodation: "yes" | "no";
  status: RegistrationStatus;
  arrivalStatus: "REGISTERED" | "REPORTED_ARRIVED" | "ARRIVED" | "NOT_ARRIVED";
  mealAllowance: Record<MealType, number>;
  mealCollected: Record<MealType, { date: string; people: number }[]>;
  qrTokenHash: string | null;
  /** JSON-stringified EncryptedQrToken for reprint/download (when encryption configured). */
  qrTokenEnc: string | null;
  qrTokenRevoked: boolean;
  generalMealPermission?: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdById: ObjectId | null;
  updatedById?: ObjectId | null;
};

export type MeetingCredentialDoc = {
  _id: ObjectId;
  registrationId: ObjectId;
  tokenHash: string;
  /**
   * AES-256-GCM encrypted token (Phase 4B-4 Step 3), present only when
   * QR_TOKEN_ENCRYPTION_KEY was configured at issuance. Enables
   * authorized reprint of the same credential; verification always
   * uses tokenHash. Legacy rows may omit it.
   */
  tokenEnc?: { iv: string; tag: string; data: string } | null;
  revoked: boolean;
  issuedAt: Date;
  revokedAt?: Date;
  revokedById?: ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
};

export type MealSessionKey = "18_lunch" | "18_dinner" | "19_lunch" | "19_dinner";

export type MealEntitlementDoc = {
  _id: ObjectId;
  registrationId: ObjectId;
  mealSession: MealSessionKey;
  entitledCount: number;
  redeemedCount: number;
  updatedAt: Date;
};

export type MealCollectionDoc = {
  _id: ObjectId;
  registrationId: ObjectId;
  credentialId: ObjectId;
  mealSession: MealSessionKey;
  mealDate: string;
  mealType: "lunch" | "dinner";
  /** Permitted quantity actually served under entitlement (legacy name). */
  peopleCount: number;
  remainingCount: number;
  collectedAt: Date;
  collectedById: ObjectId | null;
  idempotencyKey: string;
  /**
   * Kitchen-count breakdown (Master Backend §7). Older scanner records may
   * omit these; readers fall back to `peopleCount` as the permitted quantity
   * with zero excess. `actualCount` is the physical headcount presented,
   * `permittedCount` is what the entitlement allowed, and `excessCount` is
   * the difference — recorded, never silently served or hidden.
   */
  actualCount?: number;
  permittedCount?: number;
  excessCount?: number;
  countSource?: "scanner_redemption" | "kitchen_count";
  recordStatus?: "recorded" | "corrected" | "cancelled";
  /** Pre-correction values, retained the first time a count is corrected. */
  originalActualCount?: number;
  originalPermittedCount?: number;
  correctedAt?: Date;
  correctedById?: ObjectId | null;
  correctionReason?: string;
};

export type LateArrivalStatus = "pending" | "approved" | "rejected";

/**
 * A group's late-arrival notice for food planning only (Master Backend §10).
 * A decision here never changes the registered delegate count or any meal
 * entitlement, and is never general event attendance/admission approval.
 */
export type LateArrivalRequestDoc = {
  _id: ObjectId;
  registrationId: ObjectId;
  requestedCount: number;
  delegateNames?: string[];
  expectedArrivalAt?: Date | null;
  reason: string;
  explanation?: string;
  status: LateArrivalStatus;
  remarks?: string | null;
  requestedByType: "delegate" | "staff";
  requestedById: ObjectId | null;
  requestedByName: string | null;
  decidedById?: ObjectId | null;
  decidedByName?: string | null;
  decidedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export const EVENT_CONTENT_STATUSES = ["draft", "published"] as const;
export type EventContentStatus = (typeof EVENT_CONTENT_STATUSES)[number];

export const EVENT_INFO_KEYS = ["overview", "venue", "travel", "guidelines", "contacts", "emergency"] as const;
export type EventInfoKey = (typeof EVENT_INFO_KEYS)[number];

export type EventAnnouncementDoc = {
  _id: ObjectId;
  title: string;
  body: string;
  status: EventContentStatus;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdById: ObjectId | null;
  updatedById: ObjectId | null;
};

export type EventDocumentDoc = {
  _id: ObjectId;
  title: string;
  description: string;
  url: string;
  fileName: string;
  mimeType: string | null;
  sizeBytes: number | null;
  status: EventContentStatus;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdById: ObjectId | null;
  updatedById: ObjectId | null;
};

export type EventInfoPageDoc = {
  _id: ObjectId;
  key: EventInfoKey;
  title: string;
  body: string;
  status: EventContentStatus;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdById: ObjectId | null;
  updatedById: ObjectId | null;
};
