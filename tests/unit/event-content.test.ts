import { describe, expect, it } from "vitest";
import { ObjectId } from "mongodb";
import {
  canManageEventContent,
  formatMinutesFromMidnight,
  toEventAnnouncementRecord,
  toEventDocumentRecord,
  toEventInfoPageRecord,
  toProgrammeSessionRecord,
  validateEventDocumentUrl,
} from "@/lib/event-content";
import { canDecideLateArrival } from "@/lib/late-arrivals";
import { COLLECTIONS, INDEX_SPECS } from "@/lib/index-specs";

const now = new Date("2026-12-11T10:00:00.000Z");

describe("Annual Meet event-content CMS", () => {
  it("formats programme minutes from midnight", () => {
    expect(formatMinutesFromMidnight(0)).toBe("00:00");
    expect(formatMinutesFromMidnight(570)).toBe("09:30");
    expect(formatMinutesFromMidnight(1440)).toBe("24:00");
    expect(formatMinutesFromMidnight(9999)).toBe("24:00");
  });

  it("only editor-class roles can manage event content", () => {
    expect(canManageEventContent("super_admin")).toBe(true);
    expect(canManageEventContent("editor")).toBe(true);
    expect(canManageEventContent("treasurer")).toBe(false);
    expect(canManageEventContent("food_staff")).toBe(false);
    expect(canManageEventContent("registration_office")).toBe(false);
  });

  it("accepts https and site-relative document URLs but rejects unsafe schemes", () => {
    expect(validateEventDocumentUrl("https://example.com/programme.pdf")).toBe("https://example.com/programme.pdf");
    expect(validateEventDocumentUrl("/uploads/programme.pdf")).toBe("/uploads/programme.pdf");
    expect(() => validateEventDocumentUrl("http://example.com/programme.pdf")).toThrow();
    expect(() => validateEventDocumentUrl("javascript:alert(1)")).toThrow();
    expect(() => validateEventDocumentUrl("//evil.example/programme.pdf")).toThrow();
    expect(() => validateEventDocumentUrl("https://user:pass@example.com/programme.pdf")).toThrow();
  });

  it("maps records without inventing published timestamps for drafts", () => {
    const id = new ObjectId();
    expect(
      toProgrammeSessionRecord({
        _id: id,
        day: 1,
        title: "Opening",
        description: "",
        start: 540,
        end: 600,
        venue: "",
        zone: "",
        type: "ceremony",
        order: 0,
        published: false,
        createdAt: now,
        updatedAt: now,
      }),
    ).toMatchObject({ id: id.toHexString(), startLabel: "09:00", endLabel: "10:00", published: false });

    expect(
      toEventAnnouncementRecord({
        _id: id,
        title: "Draft notice",
        body: "Not public yet",
        status: "draft",
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
        createdById: null,
        updatedById: null,
      }).publishedAt,
    ).toBeNull();

    expect(
      toEventDocumentRecord({
        _id: id,
        title: "Programme",
        description: "PDF",
        url: "https://example.com/programme.pdf",
        fileName: "programme.pdf",
        mimeType: "application/pdf",
        sizeBytes: 123,
        status: "published",
        publishedAt: now,
        createdAt: now,
        updatedAt: now,
        createdById: null,
        updatedById: null,
      }),
    ).toMatchObject({ fileName: "programme.pdf", status: "published", publishedAt: now.toISOString() });

    expect(
      toEventInfoPageRecord({
        _id: id,
        key: "travel",
        title: "Travel",
        body: "To be announced",
        status: "draft",
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
        createdById: null,
        updatedById: null,
      }).key,
    ).toBe("travel");
  });

  it("registers collections and query indexes for the CMS-owned tables", () => {
    expect(COLLECTIONS.eventAnnouncements).toBe("eventAnnouncements");
    expect(COLLECTIONS.eventDocuments).toBe("eventDocuments");
    expect(COLLECTIONS.eventInfoPages).toBe("eventInfoPages");
    expect(INDEX_SPECS.eventInfoPages).toContainEqual({ key: { key: 1 }, unique: true });
    expect(INDEX_SPECS.programmeSessions).toContainEqual({ key: { published: 1, day: 1, order: 1 } });
    expect(INDEX_SPECS.lateArrivalRequests).toContainEqual({ key: { status: 1, createdAt: -1 } });
  });

  it("keeps late-arrival decisions separate from food/kitchen roles", () => {
    expect(canDecideLateArrival("super_admin")).toBe(true);
    expect(canDecideLateArrival("editor")).toBe(true);
    expect(canDecideLateArrival("registration_office")).toBe(true);
    expect(canDecideLateArrival("food_staff")).toBe(false);
    expect(canDecideLateArrival("receptionist")).toBe(false);
    expect(canDecideLateArrival("treasurer")).toBe(false);
  });
});
