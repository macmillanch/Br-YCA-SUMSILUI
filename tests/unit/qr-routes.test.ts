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

const { GET: getQr } = await import("@/app/api/admin/annual-meet/qr/[id]/route");
const { POST: revokeQr } = await import("@/app/api/admin/annual-meet/qr/[id]/revoke/route");
const { GET: getQrImage } = await import("@/app/api/admin/annual-meet/qr/[id]/image/route");
const { GET: getDelegatePassRoute } = await import("@/app/api/delegate/pass/route");
const { GET: getDelegatePassImage } = await import("@/app/api/delegate/pass/image/route");
const { POST: postDelegateRegenerate } = await import("@/app/api/delegate/pass/regenerate/route");
const { hashToken } = await import("@/lib/auth/session");
const { hashDelegateToken } = await import("@/lib/auth/delegate-auth");
const { verifyQrToken } = await import("@/lib/annual-meet");

let mongod: MongoMemoryServer;
let client: MongoClient;

function fakeRequest(init: { method?: string; bearer?: string; cookie?: string; delegateCookie?: string } = {}) {
  const headers = new Headers();
  if (init.bearer) headers.set("authorization", `Bearer ${init.bearer}`);
  return {
    method: init.method ?? "GET",
    headers,
    cookies: {
      get: (name: string) => {
        if (name === "yca_session" && init.cookie) return { name, value: init.cookie };
        if (name === "yca_delegate_session" && init.delegateCookie) return { name, value: init.delegateCookie };
        return undefined;
      },
    },
    nextUrl: new URL("https://ycasumsilui.vercel.app/api/test"),
    json: async () => ({}),
  } as never;
}

async function seedStaff(role: string, token: string): Promise<ObjectId> {
  const userId = new ObjectId();
  await support.db.collection(COLLECTIONS.users).insertOne({
    _id: userId,
    email: `${role}-${randomBytes(3).toString("hex")}@test.local`,
    name: `${role} user`,
    role,
    passwordHash: "unused",
    active: true,
  });
  await support.db.collection(COLLECTIONS.sessions).insertOne({
    _id: new ObjectId(),
    tokenHash: hashToken(token),
    userId,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  return userId;
}

async function seedRegistration(status = "confirmed"): Promise<ObjectId> {
  const _id = new ObjectId();
  const orgName = `Branch ${randomBytes(3).toString("hex")}`;
  const phone = `+91${randomBytes(5).toString("hex")}`;
  await support.db.collection(COLLECTIONS.registrations).insertOne({
    _id,
    orgType: "branch",
    orgName,
    searchName: orgName.toLowerCase(),
    delegateName: "Delegate Person",
    memberCount: 10,
    presidentPhone: phone,
    gsPhone: phone,
    phones: [phone],
    accommodation: "yes",
    status,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return _id;
}

async function seedDelegate(registrationId: ObjectId, token: string): Promise<ObjectId> {
  const delegateId = new ObjectId();
  await support.db.collection(COLLECTIONS.delegateAccounts).insertOne({
    _id: delegateId,
    delegateName: "Group Rep",
    username: `rep_${randomBytes(3).toString("hex")}`,
    passwordHash: "unused",
    registrationId,
    active: true,
    status: "active",
  });
  await support.db.collection(COLLECTIONS.delegateSessions).insertOne({
    _id: new ObjectId(),
    tokenHash: hashDelegateToken(token),
    delegateId,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  return delegateId;
}

async function auditActions(registrationId: ObjectId): Promise<string[]> {
  const rows = await support.db
    .collection(COLLECTIONS.registrationAudit)
    .find({ registrationId })
    .toArray();
  return rows.map((r) => String(r.action));
}

async function credentialCount(registrationId: ObjectId, activeOnly = false): Promise<number> {
  const filter: Record<string, unknown> = { registrationId };
  if (activeOnly) filter.revoked = false;
  return support.db.collection(COLLECTIONS.meetingCredentials).countDocuments(filter);
}

const paramsFor = (id: ObjectId) => ({ params: Promise.resolve({ id: id.toHexString() }) });

beforeAll(async () => {
  process.env.QR_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  mongod = await MongoMemoryServer.create();
  client = await MongoClient.connect(mongod.getUri());
  support.db = client.db("yca_qr_routes_test");
  for (const [logicalName, specs] of Object.entries(INDEX_SPECS)) {
    const physical = COLLECTIONS[logicalName as keyof typeof COLLECTIONS];
    for (const spec of specs) {
      const options: Record<string, unknown> = {};
      if (spec.unique) options.unique = true;
      if (spec.sparse) options.sparse = true;
      if (spec.expireAfterSeconds !== undefined) options.expireAfterSeconds = spec.expireAfterSeconds;
      if (spec.partialFilterExpression) options.partialFilterExpression = spec.partialFilterExpression;
      await support.db.collection(physical).createIndex(spec.key, options);
    }
  }
});

beforeEach(async () => {
  for (const physical of Object.values(COLLECTIONS)) {
    await support.db.collection(physical).deleteMany({});
  }
});

afterAll(async () => {
  await client.close();
  await mongod.stop();
  delete process.env.QR_TOKEN_ENCRYPTION_KEY;
});

describe("admin QR REST authorization (Phase 4B-4 Step 3)", () => {
  it("editor can issue for a confirmed group; issuance is audited", async () => {
    await seedStaff("editor", "tok-editor");
    const regId = await seedRegistration("confirmed");

    const res = await getQr(fakeRequest({ bearer: "tok-editor" }), paramsFor(regId));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data?: { token?: string } };
    expect(body.data?.token).toMatch(/^yca_qr_/);
    expect(await auditActions(regId)).toContain("qr_issued");
  });

  it("treasurer cannot issue, revoke, or download QR images", async () => {
    await seedStaff("treasurer", "tok-treasurer");
    const regId = await seedRegistration("confirmed");

    expect((await getQr(fakeRequest({ bearer: "tok-treasurer" }), paramsFor(regId))).status).toBe(403);
    expect((await revokeQr(fakeRequest({ method: "POST", bearer: "tok-treasurer" }), paramsFor(regId))).status).toBe(403);
    expect((await getQrImage(fakeRequest({ bearer: "tok-treasurer" }), paramsFor(regId))).status).toBe(403);
    expect(await credentialCount(regId)).toBe(0);
  });

  it("unconfirmed groups cannot receive credentials via REST", async () => {
    await seedStaff("editor", "tok-editor");
    const regId = await seedRegistration("pending");

    const res = await getQr(fakeRequest({ bearer: "tok-editor" }), paramsFor(regId));
    expect(res.status).toBe(409);
    expect(await credentialCount(regId)).toBe(0);
  });

  it("unauthenticated requests are rejected", async () => {
    const regId = await seedRegistration("confirmed");
    expect((await getQr(fakeRequest(), paramsFor(regId))).status).toBe(401);
    expect((await getQrImage(fakeRequest(), paramsFor(regId))).status).toBe(401);
  });

  it("revoke reissues, kills the old token, and is audited", async () => {
    await seedStaff("editor", "tok-editor");
    const regId = await seedRegistration("confirmed");

    const first = (await (await getQr(fakeRequest({ bearer: "tok-editor" }), paramsFor(regId))).json()) as {
      data: { token: string };
    };

    const res = await revokeQr(fakeRequest({ method: "POST", bearer: "tok-editor" }), paramsFor(regId));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { token: string } };
    expect(body.data.token).not.toBe(first.data.token);

    await expect(verifyQrToken(first.data.token, "18_lunch")).rejects.toThrow(/invalid or has been revoked/);
    await expect(verifyQrToken(body.data.token, "18_lunch")).resolves.toMatchObject({ memberCount: 10 });
    expect(await auditActions(regId)).toContain("qr_regenerated");
    expect(await credentialCount(regId, true)).toBe(1);
  });

  it("admin QR image downloads a real PNG and is audited; reprint reuses the credential", async () => {
    await seedStaff("editor", "tok-editor");
    const regId = await seedRegistration("confirmed");
    await getQr(fakeRequest({ bearer: "tok-editor" }), paramsFor(regId));

    const res = await getQrImage(fakeRequest({ bearer: "tok-editor" }), paramsFor(regId));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/png");
    expect(res.headers.get("cache-control")).toContain("no-store");
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes.subarray(0, 4)).toEqual(Buffer.from([137, 80, 78, 71]));
    expect(await auditActions(regId)).toContain("qr_card_downloaded");
    expect(await credentialCount(regId, true)).toBe(1);
  });

  it("image endpoint refuses unconfirmed groups", async () => {
    await seedStaff("editor", "tok-editor");
    const regId = await seedRegistration("waitlisted");
    expect((await getQrImage(fakeRequest({ bearer: "tok-editor" }), paramsFor(regId))).status).toBe(409);
  });
});

describe("delegate QR access (retrieve/reprint only)", () => {
  it("delegate pass before office issuance creates nothing (no bypass)", async () => {
    await seedStaff("editor", "tok-editor");
    const regId = await seedRegistration("confirmed");
    await seedDelegate(regId, "tok-delegate");

    const res = await getDelegatePassRoute(fakeRequest({ delegateCookie: "tok-delegate" }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { hasQr: boolean; token: string | null } };
    expect(body.data.hasQr).toBe(false);
    expect(body.data.token).toBeNull();
    expect(await credentialCount(regId)).toBe(0);
  });

  it("delegate can retrieve and download the issued QR image; cannot regenerate", async () => {
    await seedStaff("editor", "tok-editor");
    const regId = await seedRegistration("confirmed");
    await seedDelegate(regId, "tok-delegate");
    await getQr(fakeRequest({ bearer: "tok-editor" }), paramsFor(regId));

    const passRes = await getDelegatePassRoute(fakeRequest({ delegateCookie: "tok-delegate" }));
    const passBody = (await passRes.json()) as { data: { hasQr: boolean; token: string | null } };
    expect(passBody.data.hasQr).toBe(true);
    expect(passBody.data.token).toMatch(/^yca_qr_/);

    const imageRes = await getDelegatePassImage(fakeRequest({ delegateCookie: "tok-delegate" }));
    expect(imageRes.status).toBe(200);
    const bytes = Buffer.from(await imageRes.arrayBuffer());
    expect(bytes.subarray(0, 4)).toEqual(Buffer.from([137, 80, 78, 71]));
    expect(await auditActions(regId)).toContain("qr_card_downloaded");

    const regenRes = await postDelegateRegenerate(fakeRequest({ method: "POST", delegateCookie: "tok-delegate" }));
    expect(regenRes.status).toBe(403);
    expect(await credentialCount(regId, true)).toBe(1);
  });

  it("a delegate only ever receives their own group's pass", async () => {
    await seedStaff("editor", "tok-editor");
    const regA = await seedRegistration("confirmed");
    const regB = await seedRegistration("confirmed");
    await seedDelegate(regA, "tok-delegate-a");
    await seedDelegate(regB, "tok-delegate-b");
    await getQr(fakeRequest({ bearer: "tok-editor" }), paramsFor(regA));

    const resB = await getDelegatePassRoute(fakeRequest({ delegateCookie: "tok-delegate-b" }));
    const bodyB = (await resB.json()) as { data: { registrationId: string; hasQr: boolean } };
    expect(bodyB.data.registrationId).toBe(regB.toHexString());
    expect(bodyB.data.hasQr).toBe(false); // B has no credential; A's issue did not leak
  });

  it("unauthenticated delegate image requests are rejected", async () => {
    expect((await getDelegatePassImage(fakeRequest())).status).toBe(401);
  });
});
