import { MongoServerError, ObjectId } from "mongodb";

import { ApiError } from "@/lib/api-response";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import {
  EVENT_INFO_KEYS,
  SESSION_TYPES,
  type EventAnnouncementDoc,
  type EventContentStatus,
  type EventDocumentDoc,
  type EventInfoKey,
  type EventInfoPageDoc,
  type ProgrammeSessionDoc,
  type Role,
  type SessionType,
} from "@/lib/types";

export const EVENT_INFO_LABELS: Record<EventInfoKey, string> = {
  overview: "Event overview",
  venue: "Venue",
  travel: "Travel",
  guidelines: "Guidelines",
  contacts: "Contacts",
  emergency: "Emergency information",
};

export type EventContentActor = {
  id: ObjectId | null;
  name: string;
  role: Role;
};

export function canManageEventContent(role: Role): boolean {
  return role === "super_admin" || role === "editor";
}

function assertCanManage(actor: EventContentActor): void {
  if (!canManageEventContent(actor.role)) {
    throw new ApiError(403, "forbidden", "Your role does not allow managing Annual Meet event information.");
  }
}

function cleanRequired(value: string, label: string, min: number, max: number): string {
  const cleaned = value.trim();
  if (cleaned.length < min || cleaned.length > max) {
    throw new ApiError(400, "validation_failed", `${label} must be between ${min} and ${max} characters.`);
  }
  return cleaned;
}

function cleanOptional(value: string | null | undefined, max: number): string {
  return (value ?? "").trim().slice(0, max);
}

function normalizeStatus(value: EventContentStatus | undefined): EventContentStatus {
  return value === "published" ? "published" : "draft";
}

export function formatMinutesFromMidnight(minutes: number): string {
  const safe = Math.max(0, Math.min(1440, Math.floor(minutes)));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function validateEventDocumentUrl(value: string): string {
  const url = value.trim();
  if (!url || url.length > 2048) {
    throw new ApiError(400, "validation_failed", "Document URL is invalid.");
  }
  if (url.startsWith("/")) {
    if (url.startsWith("//")) {
      throw new ApiError(400, "validation_failed", "Document URL is invalid.");
    }
    return url;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ApiError(400, "validation_failed", "Document URL must be an https URL or a site-relative path.");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new ApiError(400, "validation_failed", "Document URL must be an https URL or a site-relative path.");
  }
  return parsed.href;
}

function deriveFileName(url: string, fallback: string): string {
  let candidate = fallback;
  try {
    const parsed = url.startsWith("/") ? new URL(url, "https://local.invalid") : new URL(url);
    candidate = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).at(-1) ?? fallback);
  } catch {
    candidate = fallback;
  }
  const cleaned = candidate.replace(/[/\\]/g, "-").trim();
  return (cleaned || "event-document").slice(0, 255);
}

/* ------------------------------------------------------------------ programme */

export type ProgrammeSessionInput = {
  day: number;
  title: string;
  description?: string | null;
  start: number;
  end: number;
  venue?: string | null;
  zone?: string | null;
  type: SessionType;
  order?: number;
  published?: boolean;
};

export type ProgrammeSessionRecord = {
  id: string;
  day: number;
  title: string;
  description: string;
  start: number;
  end: number;
  startLabel: string;
  endLabel: string;
  venue: string;
  zone: string;
  type: SessionType;
  order: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
};

export function toProgrammeSessionRecord(doc: ProgrammeSessionDoc): ProgrammeSessionRecord {
  return {
    id: doc._id.toHexString(),
    day: doc.day,
    title: doc.title,
    description: doc.description ?? "",
    start: doc.start,
    end: doc.end,
    startLabel: formatMinutesFromMidnight(doc.start),
    endLabel: formatMinutesFromMidnight(doc.end),
    venue: doc.venue ?? "",
    zone: doc.zone ?? "",
    type: doc.type,
    order: doc.order,
    published: doc.published,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function validateProgrammeFields(input: ProgrammeSessionInput) {
  if (!Number.isInteger(input.day) || input.day < 1 || input.day > 2) {
    throw new ApiError(400, "validation_failed", "Programme day must be 1 or 2.");
  }
  if (!SESSION_TYPES.includes(input.type)) {
    throw new ApiError(400, "validation_failed", "Programme session type is invalid.");
  }
  if (
    !Number.isInteger(input.start) ||
    !Number.isInteger(input.end) ||
    input.start < 0 ||
    input.end > 1440 ||
    input.end <= input.start
  ) {
    throw new ApiError(400, "validation_failed", "Programme start/end must be minutes from midnight, with end after start.");
  }
  if (input.order !== undefined && (!Number.isInteger(input.order) || input.order < 0)) {
    throw new ApiError(400, "validation_failed", "Programme order must be a non-negative whole number.");
  }
  return {
    day: input.day,
    title: cleanRequired(input.title, "Session title", 2, 200),
    description: cleanOptional(input.description, 2000),
    start: input.start,
    end: input.end,
    venue: cleanOptional(input.venue, 200),
    zone: cleanOptional(input.zone, 120),
    type: input.type,
  };
}

export async function listProgrammeSessions(input: {
  publishedOnly?: boolean;
  day?: number;
} = {}): Promise<ProgrammeSessionRecord[]> {
  const sessions = await collection<ProgrammeSessionDoc>(COLLECTIONS.programmeSessions);
  const filter: Record<string, unknown> = {};
  if (input.publishedOnly) filter.published = true;
  if (input.day !== undefined) filter.day = input.day;
  const docs = await sessions.find(filter as never).sort({ day: 1, order: 1, start: 1 }).toArray();
  return docs.map(toProgrammeSessionRecord);
}

export async function listProgrammeSessionsForAdmin(actor: EventContentActor): Promise<ProgrammeSessionRecord[]> {
  assertCanManage(actor);
  return listProgrammeSessions();
}

export async function createProgrammeSession(
  input: ProgrammeSessionInput,
  actor: EventContentActor,
  now = new Date(),
): Promise<ProgrammeSessionRecord> {
  assertCanManage(actor);
  const fields = validateProgrammeFields(input);
  const sessions = await collection<ProgrammeSessionDoc>(COLLECTIONS.programmeSessions);
  let order = input.order;
  if (order === undefined) {
    const latest = await sessions.find({ day: fields.day }).sort({ order: -1 }).limit(1).toArray();
    order = (latest[0]?.order ?? -1) + 1;
  }
  const doc: ProgrammeSessionDoc = {
    _id: new ObjectId(),
    ...fields,
    order,
    published: input.published ?? false,
    createdAt: now,
    updatedAt: now,
    updatedById: actor.id,
  };
  await sessions.insertOne(doc);
  return toProgrammeSessionRecord(doc);
}

export async function updateProgrammeSession(
  idHex: string,
  input: ProgrammeSessionInput,
  actor: EventContentActor,
  now = new Date(),
): Promise<ProgrammeSessionRecord> {
  assertCanManage(actor);
  if (!ObjectId.isValid(idHex)) throw new ApiError(404, "programme_session_not_found", "No such programme session.");
  const fields = validateProgrammeFields(input);
  const sessions = await collection<ProgrammeSessionDoc>(COLLECTIONS.programmeSessions);
  const updated = await sessions.findOneAndUpdate(
    { _id: new ObjectId(idHex) },
    {
      $set: {
        ...fields,
        ...(input.order === undefined ? {} : { order: input.order }),
        updatedAt: now,
        updatedById: actor.id,
      },
    },
    { returnDocument: "after" },
  );
  if (!updated) throw new ApiError(404, "programme_session_not_found", "No such programme session.");
  return toProgrammeSessionRecord(updated);
}

export async function setProgrammeSessionPublished(
  idHex: string,
  published: boolean,
  actor: EventContentActor,
  now = new Date(),
): Promise<ProgrammeSessionRecord> {
  assertCanManage(actor);
  if (!ObjectId.isValid(idHex)) throw new ApiError(404, "programme_session_not_found", "No such programme session.");
  const sessions = await collection<ProgrammeSessionDoc>(COLLECTIONS.programmeSessions);
  const updated = await sessions.findOneAndUpdate(
    { _id: new ObjectId(idHex) },
    { $set: { published, updatedAt: now, updatedById: actor.id } },
    { returnDocument: "after" },
  );
  if (!updated) throw new ApiError(404, "programme_session_not_found", "No such programme session.");
  return toProgrammeSessionRecord(updated);
}

/* ----------------------------------------------------------------- announcements */

export type EventAnnouncementInput = {
  title: string;
  body: string;
  status?: EventContentStatus;
};

export type EventAnnouncementRecord = {
  id: string;
  title: string;
  body: string;
  status: EventContentStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export function toEventAnnouncementRecord(doc: EventAnnouncementDoc): EventAnnouncementRecord {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    body: doc.body,
    status: doc.status === "published" ? "published" : "draft",
    publishedAt: doc.publishedAt?.toISOString() ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function listEventAnnouncements(input: { publishedOnly?: boolean } = {}): Promise<EventAnnouncementRecord[]> {
  const announcements = await collection<EventAnnouncementDoc>(COLLECTIONS.eventAnnouncements);
  const filter = input.publishedOnly ? { status: "published" as const } : {};
  const docs = await announcements.find(filter).sort({ publishedAt: -1, createdAt: -1 }).toArray();
  return docs.map(toEventAnnouncementRecord);
}

export async function listEventAnnouncementsForAdmin(actor: EventContentActor): Promise<EventAnnouncementRecord[]> {
  assertCanManage(actor);
  return listEventAnnouncements();
}

export async function createEventAnnouncement(
  input: EventAnnouncementInput,
  actor: EventContentActor,
  now = new Date(),
): Promise<EventAnnouncementRecord> {
  assertCanManage(actor);
  const status = normalizeStatus(input.status);
  const announcements = await collection<EventAnnouncementDoc>(COLLECTIONS.eventAnnouncements);
  const doc: EventAnnouncementDoc = {
    _id: new ObjectId(),
    title: cleanRequired(input.title, "Announcement title", 2, 200),
    body: cleanRequired(input.body, "Announcement body", 1, 10000),
    status,
    publishedAt: status === "published" ? now : null,
    createdAt: now,
    updatedAt: now,
    createdById: actor.id,
    updatedById: actor.id,
  };
  await announcements.insertOne(doc);
  return toEventAnnouncementRecord(doc);
}

export async function updateEventAnnouncement(
  idHex: string,
  input: EventAnnouncementInput,
  actor: EventContentActor,
  now = new Date(),
): Promise<EventAnnouncementRecord> {
  assertCanManage(actor);
  if (!ObjectId.isValid(idHex)) throw new ApiError(404, "announcement_not_found", "No such event announcement.");
  const announcements = await collection<EventAnnouncementDoc>(COLLECTIONS.eventAnnouncements);
  const existing = await announcements.findOne({ _id: new ObjectId(idHex) });
  if (!existing) throw new ApiError(404, "announcement_not_found", "No such event announcement.");
  const status = normalizeStatus(input.status);
  const updated = await announcements.findOneAndUpdate(
    { _id: existing._id },
    {
      $set: {
        title: cleanRequired(input.title, "Announcement title", 2, 200),
        body: cleanRequired(input.body, "Announcement body", 1, 10000),
        status,
        publishedAt: status === "published" ? (existing.publishedAt ?? now) : null,
        updatedAt: now,
        updatedById: actor.id,
      },
    },
    { returnDocument: "after" },
  );
  return toEventAnnouncementRecord(updated!);
}

export async function setEventAnnouncementPublished(
  idHex: string,
  published: boolean,
  actor: EventContentActor,
  now = new Date(),
): Promise<EventAnnouncementRecord> {
  assertCanManage(actor);
  if (!ObjectId.isValid(idHex)) throw new ApiError(404, "announcement_not_found", "No such event announcement.");
  const announcements = await collection<EventAnnouncementDoc>(COLLECTIONS.eventAnnouncements);
  const existing = await announcements.findOne({ _id: new ObjectId(idHex) });
  if (!existing) throw new ApiError(404, "announcement_not_found", "No such event announcement.");
  const updated = await announcements.findOneAndUpdate(
    { _id: existing._id },
    {
      $set: {
        status: published ? "published" : "draft",
        publishedAt: published ? (existing.publishedAt ?? now) : null,
        updatedAt: now,
        updatedById: actor.id,
      },
    },
    { returnDocument: "after" },
  );
  return toEventAnnouncementRecord(updated!);
}

/* --------------------------------------------------------------------- documents */

export type EventDocumentInput = {
  title: string;
  description?: string | null;
  url: string;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  status?: EventContentStatus;
};

export type EventDocumentRecord = {
  id: string;
  title: string;
  description: string;
  url: string;
  fileName: string;
  mimeType: string | null;
  sizeBytes: number | null;
  status: EventContentStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export function toEventDocumentRecord(doc: EventDocumentDoc): EventDocumentRecord {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    description: doc.description ?? "",
    url: doc.url,
    fileName: doc.fileName,
    mimeType: doc.mimeType ?? null,
    sizeBytes: doc.sizeBytes ?? null,
    status: doc.status === "published" ? "published" : "draft",
    publishedAt: doc.publishedAt?.toISOString() ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function validateDocumentFields(input: EventDocumentInput) {
  const title = cleanRequired(input.title, "Document title", 2, 200);
  const url = validateEventDocumentUrl(input.url);
  if (input.sizeBytes !== null && input.sizeBytes !== undefined) {
    if (!Number.isInteger(input.sizeBytes) || input.sizeBytes < 0 || input.sizeBytes > 100 * 1024 * 1024) {
      throw new ApiError(400, "validation_failed", "Document size is invalid.");
    }
  }
  return {
    title,
    description: cleanOptional(input.description, 1000),
    url,
    fileName: cleanOptional(input.fileName, 255) || deriveFileName(url, title),
    mimeType: cleanOptional(input.mimeType, 100) || null,
    sizeBytes: input.sizeBytes ?? null,
  };
}

export async function listEventDocuments(input: { publishedOnly?: boolean } = {}): Promise<EventDocumentRecord[]> {
  const documents = await collection<EventDocumentDoc>(COLLECTIONS.eventDocuments);
  const filter = input.publishedOnly ? { status: "published" as const } : {};
  const docs = await documents.find(filter).sort({ publishedAt: -1, createdAt: -1 }).toArray();
  return docs.map(toEventDocumentRecord);
}

export async function listEventDocumentsForAdmin(actor: EventContentActor): Promise<EventDocumentRecord[]> {
  assertCanManage(actor);
  return listEventDocuments();
}

export async function createEventDocument(
  input: EventDocumentInput,
  actor: EventContentActor,
  now = new Date(),
): Promise<EventDocumentRecord> {
  assertCanManage(actor);
  const status = normalizeStatus(input.status);
  const documents = await collection<EventDocumentDoc>(COLLECTIONS.eventDocuments);
  const doc: EventDocumentDoc = {
    _id: new ObjectId(),
    ...validateDocumentFields(input),
    status,
    publishedAt: status === "published" ? now : null,
    createdAt: now,
    updatedAt: now,
    createdById: actor.id,
    updatedById: actor.id,
  };
  await documents.insertOne(doc);
  return toEventDocumentRecord(doc);
}

export async function updateEventDocument(
  idHex: string,
  input: EventDocumentInput,
  actor: EventContentActor,
  now = new Date(),
): Promise<EventDocumentRecord> {
  assertCanManage(actor);
  if (!ObjectId.isValid(idHex)) throw new ApiError(404, "event_document_not_found", "No such event document.");
  const documents = await collection<EventDocumentDoc>(COLLECTIONS.eventDocuments);
  const existing = await documents.findOne({ _id: new ObjectId(idHex) });
  if (!existing) throw new ApiError(404, "event_document_not_found", "No such event document.");
  const status = normalizeStatus(input.status);
  const updated = await documents.findOneAndUpdate(
    { _id: existing._id },
    {
      $set: {
        ...validateDocumentFields(input),
        status,
        publishedAt: status === "published" ? (existing.publishedAt ?? now) : null,
        updatedAt: now,
        updatedById: actor.id,
      },
    },
    { returnDocument: "after" },
  );
  return toEventDocumentRecord(updated!);
}

export async function setEventDocumentPublished(
  idHex: string,
  published: boolean,
  actor: EventContentActor,
  now = new Date(),
): Promise<EventDocumentRecord> {
  assertCanManage(actor);
  if (!ObjectId.isValid(idHex)) throw new ApiError(404, "event_document_not_found", "No such event document.");
  const documents = await collection<EventDocumentDoc>(COLLECTIONS.eventDocuments);
  const existing = await documents.findOne({ _id: new ObjectId(idHex) });
  if (!existing) throw new ApiError(404, "event_document_not_found", "No such event document.");
  const updated = await documents.findOneAndUpdate(
    { _id: existing._id },
    {
      $set: {
        status: published ? "published" : "draft",
        publishedAt: published ? (existing.publishedAt ?? now) : null,
        updatedAt: now,
        updatedById: actor.id,
      },
    },
    { returnDocument: "after" },
  );
  return toEventDocumentRecord(updated!);
}

/* ------------------------------------------------------------------- info pages */

export type EventInfoPageInput = {
  key: EventInfoKey;
  title: string;
  body: string;
  status?: EventContentStatus;
};

export type EventInfoPageRecord = {
  id: string;
  key: EventInfoKey;
  title: string;
  body: string;
  status: EventContentStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export function toEventInfoPageRecord(doc: EventInfoPageDoc): EventInfoPageRecord {
  return {
    id: doc._id.toHexString(),
    key: doc.key,
    title: doc.title,
    body: doc.body,
    status: doc.status === "published" ? "published" : "draft",
    publishedAt: doc.publishedAt?.toISOString() ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function infoKeyOrder(key: string): number {
  const index = EVENT_INFO_KEYS.indexOf(key as EventInfoKey);
  return index === -1 ? EVENT_INFO_KEYS.length : index;
}

export async function listEventInfoPages(input: { publishedOnly?: boolean } = {}): Promise<EventInfoPageRecord[]> {
  const pages = await collection<EventInfoPageDoc>(COLLECTIONS.eventInfoPages);
  const filter = input.publishedOnly ? { status: "published" as const } : {};
  const docs = await pages.find(filter).toArray();
  return docs.map(toEventInfoPageRecord).sort((a, b) => infoKeyOrder(a.key) - infoKeyOrder(b.key));
}

export async function listEventInfoPagesForAdmin(actor: EventContentActor): Promise<EventInfoPageRecord[]> {
  assertCanManage(actor);
  return listEventInfoPages();
}

export async function upsertEventInfoPage(
  input: EventInfoPageInput,
  actor: EventContentActor,
  now = new Date(),
): Promise<EventInfoPageRecord> {
  assertCanManage(actor);
  if (!EVENT_INFO_KEYS.includes(input.key)) {
    throw new ApiError(400, "validation_failed", "Event information section is invalid.");
  }
  const fields = {
    key: input.key,
    title: cleanRequired(input.title, "Section title", 2, 200),
    body: cleanRequired(input.body, "Section body", 1, 10000),
  };
  const status = normalizeStatus(input.status);
  const pages = await collection<EventInfoPageDoc>(COLLECTIONS.eventInfoPages);
  const existing = await pages.findOne({ key: input.key });
  if (existing) {
    const updated = await pages.findOneAndUpdate(
      { _id: existing._id },
      {
        $set: {
          ...fields,
          status,
          publishedAt: status === "published" ? (existing.publishedAt ?? now) : null,
          updatedAt: now,
          updatedById: actor.id,
        },
      },
      { returnDocument: "after" },
    );
    return toEventInfoPageRecord(updated!);
  }
  const doc: EventInfoPageDoc = {
    _id: new ObjectId(),
    ...fields,
    status,
    publishedAt: status === "published" ? now : null,
    createdAt: now,
    updatedAt: now,
    createdById: actor.id,
    updatedById: actor.id,
  };
  try {
    await pages.insertOne(doc);
    return toEventInfoPageRecord(doc);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      return upsertEventInfoPage(input, actor, now);
    }
    throw error;
  }
}

export async function setEventInfoPagePublished(
  key: string,
  published: boolean,
  actor: EventContentActor,
  now = new Date(),
): Promise<EventInfoPageRecord> {
  assertCanManage(actor);
  if (!EVENT_INFO_KEYS.includes(key as EventInfoKey)) {
    throw new ApiError(400, "validation_failed", "Event information section is invalid.");
  }
  const pages = await collection<EventInfoPageDoc>(COLLECTIONS.eventInfoPages);
  const existing = await pages.findOne({ key: key as EventInfoKey });
  if (!existing) throw new ApiError(404, "event_info_not_found", "No such event information section.");
  const updated = await pages.findOneAndUpdate(
    { _id: existing._id },
    {
      $set: {
        status: published ? "published" : "draft",
        publishedAt: published ? (existing.publishedAt ?? now) : null,
        updatedAt: now,
        updatedById: actor.id,
      },
    },
    { returnDocument: "after" },
  );
  return toEventInfoPageRecord(updated!);
}

/* --------------------------------------------------------------------- public API */

export type PublicEventInfo = {
  generatedAt: string;
  programme: ProgrammeSessionRecord[];
  announcements: EventAnnouncementRecord[];
  documents: EventDocumentRecord[];
  infoPages: EventInfoPageRecord[];
};

export async function getPublicEventInfo(now = new Date()): Promise<PublicEventInfo> {
  const [programme, announcements, documents, infoPages] = await Promise.all([
    listProgrammeSessions({ publishedOnly: true }),
    listEventAnnouncements({ publishedOnly: true }),
    listEventDocuments({ publishedOnly: true }),
    listEventInfoPages({ publishedOnly: true }),
  ]);
  return {
    generatedAt: now.toISOString(),
    programme,
    announcements,
    documents,
    infoPages,
  };
}
