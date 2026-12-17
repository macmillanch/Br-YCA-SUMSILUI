import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import { COLLECTIONS, INDEX_SPECS } from "@/lib/index-specs";

const support = vi.hoisted(() => ({ db: null as unknown as Db }));

vi.mock("@/lib/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db")>();
  return {
    ...actual,
    collection: async (name: string) => support.db.collection(name),
  };
});

const {
  getDelegatePass,
  getDelegatePassImageToken,
  getExistingActiveCredential,
  getOrCreateActiveCredential,
  correctMealCount,
  recordKitchenMealCount,
  redeemMeal,
  revokeAndRegenerateCredential,
  verifyQrToken,
} = await import("@/lib/annual-meet");

const COLLECTION_KEYS = [
  "registrations",
  "meetingCredentials",
  "mealCollections",
  "mealEntitlements",
  "registrationAudit",
] as const;

let mongod: MongoMemoryServer;
let client: MongoClient;

async function createSpecIndexes() {
  for (const key of COLLECTION_KEYS) {
    const physical = COLLECTIONS[key];
    for (const spec of INDEX_SPECS[key] ?? []) {
      const options: Record<string, unknown> = {};
      if (spec.unique) options.unique = true;
      if (spec.sparse) options.sparse = true;
      if (spec.expireAfterSeconds !== undefined) options.expireAfterSeconds = spec.expireAfterSeconds;
      if (spec.partialFilterExpression) options.partialFilterExpression = spec.partialFilterExpression;
      await support.db.collection(physical).createIndex(spec.key, options);
    }
  }
}

async function makeRegistration(overrides: Record<string, unknown> = {}): Promise<ObjectId> {
  const _id = new ObjectId();
  const orgName = (overrides.orgName as string) ?? `Branch ${randomBytes(3).toString("hex")}`;
  await support.db.collection(COLLECTIONS.registrations).insertOne({
    _id,
    orgType: "branch",
    orgName,
    searchName: orgName.toLowerCase(),
    delegateName: "Delegate Person",
    memberCount: 10,
    presidentPhone: "+919876543210",
    gsPhone: "+919123456780",
    phones: ["+919876543210"],
    accommodation: "yes",
    status: "confirmed",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });
  return _id;
}

async function credentialDocs(registrationId: ObjectId) {
  return support.db
    .collection(COLLECTIONS.meetingCredentials)
    .find({ registrationId })
    .toArray();
}

async function auditActions(registrationId: ObjectId): Promise<string[]> {
  const rows = await support.db
    .collection(COLLECTIONS.registrationAudit)
    .find({ registrationId })
    .toArray();
  return rows.map((r) => String(r.action));
}

beforeAll(async () => {
  process.env.QR_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  mongod = await MongoMemoryServer.create();
  client = await MongoClient.connect(mongod.getUri());
  support.db = client.db("yca_qr_test");
  await createSpecIndexes();
});

beforeEach(async () => {
  for (const key of COLLECTION_KEYS) {
    await support.db.collection(COLLECTIONS[key]).deleteMany({});
  }
});

afterAll(async () => {
  await client.close();
  await mongod.stop();
  delete process.env.QR_TOKEN_ENCRYPTION_KEY;
});

describe("group credential issuance & lifecycle", () => {
  it("issues a credential that verifies, storing only hash + encrypted token", async () => {
    const regId = await makeRegistration({ memberCount: 7 });

    const issued = await getOrCreateActiveCredential(regId);
    expect(issued.created).toBe(true);
    expect(issued.token).toMatch(/^yca_qr_[A-Za-z0-9_-]{43}$/);

    const info = await verifyQrToken(issued.token!, "18_lunch");
    expect(info.memberCount).toBe(7);
    expect(info.remainingEntitlement).toBe(7);

    const docs = await credentialDocs(regId);
    expect(docs).toHaveLength(1);
    expect(String(docs[0]!.tokenHash)).toHaveLength(64);
    expect(docs[0]!.tokenEnc).toBeTruthy();
    expect(JSON.stringify(docs[0])).not.toContain(issued.token!);
  });

  it("reprinting reuses the same credential and token (no reissue)", async () => {
    const regId = await makeRegistration();
    const first = await getOrCreateActiveCredential(regId);
    const second = await getOrCreateActiveCredential(regId);

    expect(second.created).toBe(false);
    expect(second.credentialId.toHexString()).toBe(first.credentialId.toHexString());
    expect(second.token).toBe(first.token);
    expect((await credentialDocs(regId)).filter((d) => d.revoked === false)).toHaveLength(1);

    const existing = await getExistingActiveCredential(regId);
    expect(existing?.token).toBe(first.token);
  });

  it("revoke+reissue kills the old token everywhere and keeps history", async () => {
    const regId = await makeRegistration();
    const first = await getOrCreateActiveCredential(regId);

    const second = await revokeAndRegenerateCredential(regId, new ObjectId());
    expect(second.token).not.toBe(first.token);

    await expect(verifyQrToken(first.token!, "18_lunch")).rejects.toThrow(/invalid or has been revoked/);
    await expect(verifyQrToken(second.token, "19_dinner")).resolves.toMatchObject({ memberCount: 10 });

    const docs = await credentialDocs(regId);
    expect(docs).toHaveLength(2); // revoked history preserved
    expect(docs.filter((d) => d.revoked === false)).toHaveLength(1);
  });

  it("simultaneous first issuance cannot create two active credentials", async () => {
    const regId = await makeRegistration();

    const results = await Promise.all([
      getOrCreateActiveCredential(regId),
      getOrCreateActiveCredential(regId),
      getOrCreateActiveCredential(regId),
      getOrCreateActiveCredential(regId),
      getOrCreateActiveCredential(regId),
      getOrCreateActiveCredential(regId),
    ]);

    const ids = new Set(results.map((r) => r.credentialId.toHexString()));
    expect(ids.size).toBe(1);
    expect((await credentialDocs(regId)).filter((d) => d.revoked === false)).toHaveLength(1);
  });

  it("getExistingActiveCredential returns null without creating anything", async () => {
    const regId = await makeRegistration();
    expect(await getExistingActiveCredential(regId)).toBeNull();
    expect(await credentialDocs(regId)).toHaveLength(0);
  });
});

describe("delegate pass retrieval (never issuance)", () => {
  it("returns hasQr=false and creates nothing when the office has not issued", async () => {
    const regId = await makeRegistration();
    const pass = await getDelegatePass(regId, { id: new ObjectId(), name: "Rep" });
    expect(pass.hasQr).toBe(false);
    expect(pass.token).toBeNull();
    expect(await credentialDocs(regId)).toHaveLength(0);
  });

  it("returns the office-issued token and audits retrieval", async () => {
    const regId = await makeRegistration();
    const issued = await getOrCreateActiveCredential(regId);

    const pass = await getDelegatePass(regId, { id: new ObjectId(), name: "Rep" });
    expect(pass.hasQr).toBe(true);
    expect(pass.token).toBe(issued.token);
    expect(await auditActions(regId)).toContain("qr_retrieved");
  });

  it("refuses unconfirmed groups entirely (no pass, no image token)", async () => {
    const regId = await makeRegistration({ status: "pending" });
    await expect(
      getDelegatePass(regId, { id: new ObjectId(), name: "Rep" }),
    ).rejects.toThrow(/only after the registration office confirms/);
    await expect(
      getDelegatePassImageToken(regId, { id: new ObjectId(), name: "Rep" }),
    ).rejects.toThrow(/only after the registration office confirms/);
    expect(await credentialDocs(regId)).toHaveLength(0);
  });

  it("image token download is audited as qr_card_downloaded", async () => {
    const regId = await makeRegistration();
    const issued = await getOrCreateActiveCredential(regId);

    const token = await getDelegatePassImageToken(regId, { id: new ObjectId(), name: "Rep" });
    expect(token).toBe(issued.token);
    expect(await auditActions(regId)).toContain("qr_card_downloaded");

    // Audit details must never contain the raw token.
    const audits = await support.db
      .collection(COLLECTIONS.registrationAudit)
      .find({ registrationId: regId })
      .toArray();
    expect(JSON.stringify(audits)).not.toContain(issued.token!);
  });

  it("image token rejects when no credential was issued yet", async () => {
    const regId = await makeRegistration();
    await expect(
      getDelegatePassImageToken(regId, { id: new ObjectId(), name: "Rep" }),
    ).rejects.toThrow(/No QR credential has been issued/);
  });
});

describe("redemption regression (same QR, four sessions)", () => {
  it("redeems independently in all four meal sessions", async () => {
    const regId = await makeRegistration({ memberCount: 5 });
    const { token } = await getOrCreateActiveCredential(regId);
    const staffId = new ObjectId();

    for (const mealSession of ["18_lunch", "18_dinner", "19_lunch", "19_dinner"]) {
      const result = await redeemMeal({
        token: token!,
        mealSession,
        quantity: 5,
        staffId,
        idempotencyKey: randomBytes(8).toString("hex"),
      });
      expect(result.success).toBe(true);
      expect(result.remainingEntitlement).toBe(0);
    }
  });

  it("duplicate idempotency key replays the stored result without double-counting", async () => {
    const regId = await makeRegistration({ memberCount: 10 });
    const { token } = await getOrCreateActiveCredential(regId);
    const staffId = new ObjectId();
    const key = "dup-key-1";

    const first = await redeemMeal({ token: token!, mealSession: "18_lunch", quantity: 4, staffId, idempotencyKey: key });
    const replay = await redeemMeal({ token: token!, mealSession: "18_lunch", quantity: 4, staffId, idempotencyKey: key });

    expect(replay.transactionId).toBe(first.transactionId);
    expect(replay.totalCollected).toBe(4);
    const ledger = await support.db.collection(COLLECTIONS.mealCollections).find({ registrationId: regId }).toArray();
    expect(ledger).toHaveLength(1);
    expect(JSON.stringify(ledger)).not.toContain(token!);
  });

  it("rejects quantities above entitlement", async () => {
    const regId = await makeRegistration({ memberCount: 3 });
    const { token } = await getOrCreateActiveCredential(regId);
    await expect(
      redeemMeal({
        token: token!,
        mealSession: "18_dinner",
        quantity: 4,
        staffId: new ObjectId(),
        idempotencyKey: "too-many-1",
      }),
    ).rejects.toThrow(/exceeds remaining entitlement/);
  });

  it("concurrent redemptions can never exceed the group entitlement", async () => {
    const regId = await makeRegistration({ memberCount: 10 });
    const { token } = await getOrCreateActiveCredential(regId);
    const staffId = new ObjectId();

    const attempts = await Promise.allSettled(
      Array.from({ length: 5 }, (_, i) =>
        redeemMeal({
          token: token!,
          mealSession: "19_lunch",
          quantity: 4,
          staffId,
          idempotencyKey: `concurrent-${i}`,
        }),
      ),
    );

    const successes = attempts
      .filter((a): a is PromiseFulfilledResult<Awaited<ReturnType<typeof redeemMeal>>> => a.status === "fulfilled")
      .map((a) => a.value.redeemed);
    expect(successes.reduce((sum, n) => sum + n, 0)).toBeLessThanOrEqual(10);

    const ent = await support.db
      .collection(COLLECTIONS.mealEntitlements)
      .findOne({ registrationId: regId, mealSession: "19_lunch" });
    expect(ent?.redeemedCount).toBe(successes.reduce((sum, n) => sum + n, 0));

    const ledger = await support.db.collection(COLLECTIONS.mealCollections).find({ registrationId: regId }).toArray();
    expect(ledger.reduce((sum, d) => sum + Number(d.peopleCount), 0)).toBe(ent?.redeemedCount);
  });

  it("kitchen counts split permitted/excess and corrections stay audited", async () => {
    const regId = await makeRegistration({ memberCount: 10 });
    const { token } = await getOrCreateActiveCredential(regId);
    const staffId = new ObjectId();

    const counted = await recordKitchenMealCount({
      token: token!,
      mealSession: "18_lunch",
      actualCount: 15,
      staffId,
      idempotencyKey: "kitchen-1",
    });
    expect(counted.permittedCount).toBe(10);
    expect(counted.excessCount).toBe(5);
    expect(await auditActions(regId)).toContain("meal_count_recorded");

    await expect(
      correctMealCount({
        transactionId: counted.transactionId,
        actualCount: 8,
        reason: "ab",
        actorId: staffId,
        actorRole: "registration_office",
        actorName: "Office",
      }),
    ).rejects.toThrow(/reason/i);

    const corrected = await correctMealCount({
      transactionId: counted.transactionId,
      actualCount: 8,
      reason: "Miscounted at counter, verified with group leader",
      actorId: staffId,
      actorRole: "registration_office",
      actorName: "Office",
    });
    expect(corrected.actualCount).toBe(8);
    expect(corrected.permittedCount).toBe(8);
    expect(await auditActions(regId)).toContain("meal_count_corrected");
  });
});
