import { describe, expect, it } from "vitest";
import { COLLECTIONS, INDEX_SPECS } from "@/lib/index-specs";
import { buildIndexPlan, summarizePlan } from "../../scripts/bootstrap-indexes";

/**
 * The index bootstrap end state, pinned without touching any database: the
 * plan printed by `npm run indexes:bootstrap` is derived from these specs, so
 * a spec deleted or weakened here fails loudly instead of drifting silently
 * in a database nobody re-seeds.
 */
describe("index bootstrap plan", () => {
  const plan = buildIndexPlan();
  const byCollection = new Map(plan.map((row) => [row.collection, row]));

  it("covers every collection in exactly the specs' shape", () => {
    expect(plan.map((row) => row.collection)).toEqual(Object.values(COLLECTIONS));
    for (const row of plan) {
      expect(row.indexes).toHaveLength(
        INDEX_SPECS[row.collection as keyof typeof INDEX_SPECS].length,
      );
    }
  });

  it("totals 29 collections / 70 indexes / 20 unique / 4 TTL", () => {
    expect(summarizePlan(plan)).toEqual({
      collections: 29,
      indexes: 70,
      uniqueIndexes: 20,
      ttlIndexes: 4,
    });
  });

  it("includes the four collections missing from the drifted local database", () => {
    expect(byCollection.get("lateArrivalRequests")?.indexes).toEqual([
      "registrationId_1_createdAt_-1",
      "status_1_createdAt_-1",
      "requestedById_1_createdAt_-1",
    ]);
    expect(byCollection.get("eventAnnouncements")?.indexes).toEqual([
      "status_1_publishedAt_-1",
      "status_1_createdAt_-1",
    ]);
    expect(byCollection.get("eventDocuments")?.indexes).toEqual([
      "status_1_publishedAt_-1",
      "status_1_createdAt_-1",
    ]);
    expect(byCollection.get("eventInfoPages")?.indexes).toEqual([
      "key_1",
      "status_1_publishedAt_-1",
    ]);
    expect(byCollection.get("eventInfoPages")?.uniqueIndexes).toEqual(["key_1"]);
  });

  it("includes the two indexes missing from drifted existing collections", () => {
    expect(byCollection.get("programmeSessions")?.indexes).toContain("published_1_day_1_order_1");
    expect(byCollection.get("mealCollections")?.indexes).toContain("mealSession_1_collectedAt_-1");
  });

  it("keeps the Annual Meet uniqueness guards the workflows depend on", () => {
    expect(INDEX_SPECS.registrations).toContainEqual({ key: { searchName: 1 }, unique: true });
    expect(INDEX_SPECS.registrations).toContainEqual(
      expect.objectContaining({ key: { phones: 1 }, unique: true, sparse: true }),
    );
    expect(INDEX_SPECS.delegateAccounts).toContainEqual({ key: { username: 1 }, unique: true });
    expect(INDEX_SPECS.mealCollections).toContainEqual({
      key: { idempotencyKey: 1 },
      unique: true,
    });
    expect(INDEX_SPECS.mealEntitlements).toContainEqual({
      key: { registrationId: 1, mealSession: 1 },
      unique: true,
    });
    expect(INDEX_SPECS.meetingCredentials).toContainEqual({
      key: { tokenHash: 1 },
      unique: true,
    });
  });
});
