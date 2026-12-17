import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Phase 4A P0 (route level): deleting a donation must refuse a closed
 * financial year with both records left standing, must refuse roles outside
 * `MANAGE_FINANCE`, and must still remove the pair in an open year for the
 * treasurer. Real route, service and finance guards run against in-memory
 * fake collections.
 */

const YEAR = new ObjectId("111111111111111111111111");
const TX = new ObjectId("222222222222222222222222");
const DON = new ObjectId("333333333333333333333333");
const TREASURER = new ObjectId("444444444444444444444444");

const support = vi.hoisted(() => {
  type Doc = Record<string, unknown>;
  const store = new Map<string, Doc[]>();
  const roleByToken = new Map<string, string>([
    ["tok-super", "super_admin"],
    ["tok-treasurer", "treasurer"],
    ["tok-editor", "editor"],
    ["tok-food", "food_staff"],
  ]);

  const same = (a: unknown, b: unknown): boolean =>
    a instanceof ObjectId && b instanceof ObjectId
      ? a.equals(b)
      : a instanceof ObjectId && typeof b === "string"
        ? a.toHexString() === b
        : b instanceof ObjectId && typeof a === "string"
          ? b.toHexString() === a
          : a === b;
  const matches = (doc: Doc, filter: Doc): boolean =>
    Object.entries(filter).every(([key, value]) => same(doc[key], value));

  const makeCollection = (name: string) => {
    if (!store.has(name)) store.set(name, []);
    const docs = store.get(name) as Doc[];
    return {
      findOne: async (filter: Doc = {}) => docs.find((d) => matches(d, filter)) ?? null,
      insertOne: async (doc: Doc) => {
        docs.push(doc);
        return { acknowledged: true, insertedId: doc._id };
      },
      deleteOne: async (filter: Doc = {}) => {
        const index = docs.findIndex((d) => matches(d, filter));
        if (index === -1) return { acknowledged: true, deletedCount: 0 };
        docs.splice(index, 1);
        return { acknowledged: true, deletedCount: 1 };
      },
    };
  };

  return {
    roleByToken,
    collection: async (name: string) => makeCollection(name),
    seed(locked: boolean) {
      store.clear();
      const put = (name: string, doc: Doc) => {
        if (!store.has(name)) store.set(name, []);
        (store.get(name) as Doc[]).push(doc);
      };
      put("financialYears", {
        _id: YEAR,
        label: "2026-27",
        startDate: "2026-04-01",
        endDate: "2027-03-31",
        openingBalancePaise: 0,
        locked,
        lockedAt: locked ? new Date("2027-04-05T00:00:00Z") : undefined,
        lockedById: locked ? TREASURER : undefined,
        createdAt: new Date("2026-04-01T00:00:00Z"),
        updatedAt: new Date("2026-04-01T00:00:00Z"),
      });
      put("transactions", {
        _id: TX,
        yearId: YEAR,
        date: "2026-04-12",
        type: "income",
        category: "donation",
        description: "Towards the annual cultural meet",
        amountPaise: 50000000,
        voucherNo: "DON-001",
        party: "Sri Chakma Welfare Board",
        entryById: TREASURER,
        revisions: [],
        createdAt: new Date("2026-04-12T00:00:00Z"),
        updatedAt: new Date("2026-04-12T00:00:00Z"),
      });
      put("donations", {
        _id: DON,
        donorName: "Sri Chakma Welfare Board",
        amountPaise: 50000000,
        date: "2026-04-12",
        purpose: "Towards the annual cultural meet",
        acknowledgePublicly: true,
        transactionId: TX,
        recordedById: TREASURER,
        createdAt: new Date("2026-04-12T00:00:00Z"),
        updatedAt: new Date("2026-04-12T00:00:00Z"),
      });
      put("users", {
        _id: TREASURER,
        email: "treasurer@ycatest.local",
        name: "Treasurer User",
        role: "treasurer",
        active: true,
        passwordHash: "unused",
        createdAt: new Date("2026-01-01T00:00:00Z"),
      });
    },
    has(name: string): boolean {
      return (store.get(name) ?? []).length > 0;
    },
  };
});

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

vi.mock("@/lib/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db")>()),
  collection: support.collection,
}));

vi.mock("@/lib/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/session")>();
  return {
    ...actual,
    resolveSession: async (token: string) => {
      const role = support.roleByToken.get(token);
      if (!role) return null;
      return {
        user: {
          _id: TREASURER,
          email: `${role}@ycatest.local`,
          name: `${role} user`,
          role,
          active: true,
          passwordHash: "unused",
          createdAt: new Date("2026-01-01T00:00:00Z"),
          lastLoginAt: null,
        },
        sessionId: new ObjectId("555555555555555555555555"),
      };
    },
  };
});

const { DELETE } = await import("@/app/api/donations/[id]/route");

const HOST = "ycasumsilui.vercel.app";

function fakeRequest(init: { cookie?: string; bearer?: string } = {}) {
  const headers = new Headers();
  if (init.bearer) headers.set("authorization", `Bearer ${init.bearer}`);
  return {
    method: "DELETE",
    headers,
    cookies: {
      get: (name: string) =>
        name === "yca_session" && init.cookie ? { name, value: init.cookie } : undefined,
    },
    nextUrl: new URL(`https://${HOST}/api/donations/${DON.toHexString()}`),
    json: async () => ({}),
  } as never;
}

const context = { params: Promise.resolve({ id: DON.toHexString() }) };

beforeEach(() => {
  support.seed(false);
});

describe("donation deletion authorization", () => {
  it("refuses an unauthenticated request and deletes nothing", async () => {
    expect((await DELETE(fakeRequest(), context)).status).toBe(401);
    expect(support.has("donations")).toBe(true);
    expect(support.has("transactions")).toBe(true);
  });

  it.each(["tok-editor", "tok-food"])(
    "refuses role token %s and deletes nothing",
    async (token) => {
      const res = await DELETE(fakeRequest({ cookie: token }), context);
      expect(res.status).toBe(403);
      expect(support.has("donations")).toBe(true);
      expect(support.has("transactions")).toBe(true);
    },
  );

  it("removes both records for the treasurer in an open year", async () => {
    const res = await DELETE(fakeRequest({ cookie: "tok-treasurer" }), context);
    expect(res.status).toBe(200);
    expect(support.has("donations")).toBe(false);
    expect(support.has("transactions")).toBe(false);
  });

  it("refuses a locked year's donation with 409 and leaves both records standing", async () => {
    support.seed(true);
    const res = await DELETE(fakeRequest({ cookie: "tok-treasurer" }), context);
    expect(res.status).toBe(409);
    const body = (await res.clone().json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("year_locked");
    expect(support.has("donations")).toBe(true);
    expect(support.has("transactions")).toBe(true);
  });

  it("answers 404 for a missing donation and deletes no voucher", async () => {
    support.seed(false);
    const missing = {
      params: Promise.resolve({ id: "999999999999999999999999" }),
    };
    const res = await DELETE(fakeRequest({ cookie: "tok-treasurer" }), missing);
    expect(res.status).toBe(404);
    expect(support.has("transactions")).toBe(true);
  });
});
