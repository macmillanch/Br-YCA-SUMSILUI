import { createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Phase 4A P1 CSRF: cookie-authenticated mutations on delegate, scanner and
 * kitchen routes must be same-origin (the staff `requireRole` model), while
 * Bearer-token clients (Flutter) stay exempt because no browser attaches a
 * stolen token cross-site. Non-mutating requests and requests with no Origin
 * (non-browser clients) keep the existing staff behaviour.
 */

const DEL = new ObjectId("111111111111111111111111");
const REG = new ObjectId("222222222222222222222222");
const DEL_TOKEN = "del-token";
const DEL_HASH = createHash("sha256").update(DEL_TOKEN).digest("hex");

const support = vi.hoisted(() => {
  type Doc = Record<string, unknown>;
  const store = new Map<string, Doc[]>();
  const roleByToken = new Map<string, string>([
    ["tok-super", "super_admin"],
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
      updateOne: async (filter: Doc, update: Doc) => {
        const doc = docs.find((d) => matches(d, filter));
        if (!doc) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
        Object.assign(doc, (update.$set as Doc) ?? {});
        return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
      },
      deleteOne: async (filter: Doc = {}) => {
        const index = docs.findIndex((d) => matches(d, filter));
        if (index === -1) return { acknowledged: true, deletedCount: 0 };
        docs.splice(index, 1);
        return { acknowledged: true, deletedCount: 1 };
      },
      find: () => {
        throw new Error("find not faked");
      },
      countDocuments: async () => docs.length,
    };
  };

  return {
    roleByToken,
    docsOf(name: string): Doc[] {
      return store.get(name) ?? [];
    },
    collection: async (name: string) => makeCollection(name),
    seedDelegate() {
      store.clear();
      store.set("delegateSessions", [
        {
          _id: new ObjectId("333333333333333333333333"),
          tokenHash: DEL_HASH,
          delegateId: DEL,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          createdAt: new Date("2027-01-01T00:00:00Z"),
        },
      ]);
      store.set("delegateAccounts", [
        {
          _id: DEL,
          registrationId: REG,
          delegateName: "Delegate Person",
          classification: "group_leader",
          zone: undefined,
          branch: "Sumsilui",
          specialDesignation: undefined,
          specialReason: undefined,
          specialOrganization: undefined,
          username: "delegate-1111",
          passwordHash: "unused",
          status: "active",
          firstLogin: false,
          lastLoginAt: null,
          notificationEnabled: true,
          createdAt: new Date("2027-01-01T00:00:00Z"),
          updatedAt: new Date("2027-01-01T00:00:00Z"),
        },
      ]);
    },
  };
});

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
          _id: new ObjectId("444444444444444444444444"),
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

const { requireDelegate } = await import("@/lib/auth/delegate-auth");
const { requireFoodStaff, requireKitchenStaff } = await import("@/lib/auth/scanner-auth");
const { PATCH: patchPreferences } = await import("@/app/api/delegate/me/preferences/route");
const { POST: delegateLogout } = await import("@/app/api/delegate/auth/logout/route");
const { POST: scannerLogout } = await import("@/app/api/scanner/auth/logout/route");
const { POST: kitchenCounts } = await import("@/app/api/kitchen/counts/route");

const HOST = "ycasumsilui.vercel.app";
const SAME_ORIGIN = `https://${HOST}`;
const EVIL_ORIGIN = "https://evil.example";

function fakeRequest(
  init: {
    method?: string;
    path?: string;
    origin?: string;
    staffCookie?: string;
    delegateCookie?: string;
    bearer?: string;
    body?: unknown;
  } = {},
) {
  const headers = new Headers();
  if (init.origin) headers.set("origin", init.origin);
  if (init.bearer) headers.set("authorization", `Bearer ${init.bearer}`);
  return {
    method: init.method ?? "GET",
    headers,
    cookies: {
      get: (name: string) => {
        if (name === "yca_session" && init.staffCookie) return { name, value: init.staffCookie };
        if (name === "yca_delegate_session" && init.delegateCookie) {
          return { name, value: init.delegateCookie };
        }
        return undefined;
      },
    },
    nextUrl: new URL(`https://${HOST}${init.path ?? "/"}`),
    json: async () => init.body ?? {},
  } as never;
}

let handlerCalls = 0;
const probe = async () => {
  handlerCalls += 1;
  return new Response("ok", { status: 200 });
};

beforeEach(() => {
  support.seedDelegate();
  handlerCalls = 0;
});

describe("requireDelegate CSRF", () => {
  it("blocks a cross-origin cookie mutation before the handler", async () => {
    const res = await requireDelegate(
      fakeRequest({ method: "PATCH", delegateCookie: DEL_TOKEN, origin: EVIL_ORIGIN }),
      probe,
    );
    expect(res.status).toBe(403);
    expect(handlerCalls).toBe(0);
  });

  it("admits a same-origin cookie mutation", async () => {
    const res = await requireDelegate(
      fakeRequest({ method: "PATCH", delegateCookie: DEL_TOKEN, origin: SAME_ORIGIN }),
      probe,
    );
    expect(res.status).toBe(200);
    expect(handlerCalls).toBe(1);
  });

  it("admits a Bearer mutation from any origin (non-browser client)", async () => {
    const res = await requireDelegate(
      fakeRequest({ method: "PATCH", bearer: DEL_TOKEN, origin: EVIL_ORIGIN }),
      probe,
    );
    expect(res.status).toBe(200);
    expect(handlerCalls).toBe(1);
  });

  it("admits a cookie mutation with no Origin, as non-browser clients send none", async () => {
    const res = await requireDelegate(
      fakeRequest({ method: "POST", delegateCookie: DEL_TOKEN }),
      probe,
    );
    expect(res.status).toBe(200);
  });

  it("does not origin-check non-mutating cookie requests", async () => {
    const res = await requireDelegate(
      fakeRequest({ method: "GET", delegateCookie: DEL_TOKEN, origin: EVIL_ORIGIN }),
      probe,
    );
    expect(res.status).toBe(200);
  });

  it("still refuses missing and unknown credentials", async () => {
    expect((await requireDelegate(fakeRequest({ method: "PATCH" }), probe)).status).toBe(401);
    expect(
      (
        await requireDelegate(
          fakeRequest({ method: "PATCH", delegateCookie: "nope", origin: SAME_ORIGIN }),
          probe,
        )
      ).status,
    ).toBe(401);
  });
});

describe("scanner and kitchen CSRF", () => {
  it("blocks a cross-origin food-staff cookie mutation", async () => {
    const res = await requireFoodStaff(
      fakeRequest({ method: "POST", staffCookie: "tok-food", origin: EVIL_ORIGIN }),
      probe,
    );
    expect(res.status).toBe(403);
    expect(handlerCalls).toBe(0);
  });

  it("admits the Flutter Bearer token cross-origin", async () => {
    const res = await requireFoodStaff(
      fakeRequest({ method: "POST", bearer: "tok-food", origin: EVIL_ORIGIN }),
      probe,
    );
    expect(res.status).toBe(200);
    expect(handlerCalls).toBe(1);
  });

  it("keeps role enforcement after the CSRF check", async () => {
    const res = await requireFoodStaff(
      fakeRequest({ method: "POST", bearer: "tok-editor", origin: SAME_ORIGIN }),
      probe,
    );
    expect(res.status).toBe(403);
    expect(handlerCalls).toBe(0);
  });

  it("blocks a cross-origin kitchen cookie mutation and admits a same-origin one", async () => {
    const blocked = await requireKitchenStaff(
      fakeRequest({ method: "POST", staffCookie: "tok-food", origin: EVIL_ORIGIN }),
      probe,
    );
    expect(blocked.status).toBe(403);
    const admitted = await requireKitchenStaff(
      fakeRequest({ method: "POST", staffCookie: "tok-food", origin: SAME_ORIGIN }),
      probe,
    );
    expect(admitted.status).toBe(200);
    expect(handlerCalls).toBe(1);
  });

  it("admits a super-admin Bearer kitchen request cross-origin", async () => {
    const res = await requireKitchenStaff(
      fakeRequest({ method: "POST", bearer: "tok-super", origin: EVIL_ORIGIN }),
      probe,
    );
    expect(res.status).toBe(200);
  });

  it("refuses unauthenticated scanner requests", async () => {
    expect((await requireFoodStaff(fakeRequest({ method: "POST" }), probe)).status).toBe(401);
    expect((await requireKitchenStaff(fakeRequest({ method: "POST" }), probe)).status).toBe(401);
  });
});

describe("route-level CSRF behaviour", () => {
  const preferencesPath = "/api/delegate/me/preferences";

  it("blocks a cross-origin cookie preference change and leaves the account unchanged", async () => {
    const res = await patchPreferences(
      fakeRequest({
        method: "PATCH",
        path: preferencesPath,
        delegateCookie: DEL_TOKEN,
        origin: EVIL_ORIGIN,
        body: { notificationEnabled: false },
      }),
    );
    expect(res.status).toBe(403);
    expect(support.docsOf("delegateAccounts")[0]?.notificationEnabled).toBe(true);
  });

  it("applies a same-origin cookie preference change", async () => {
    const res = await patchPreferences(
      fakeRequest({
        method: "PATCH",
        path: preferencesPath,
        delegateCookie: DEL_TOKEN,
        origin: SAME_ORIGIN,
        body: { notificationEnabled: false },
      }),
    );
    expect(res.status).toBe(200);
    expect(support.docsOf("delegateAccounts")[0]?.notificationEnabled).toBe(false);
  });

  it("applies a Bearer preference change cross-origin", async () => {
    const res = await patchPreferences(
      fakeRequest({
        method: "PATCH",
        path: preferencesPath,
        bearer: DEL_TOKEN,
        origin: EVIL_ORIGIN,
        body: { notificationEnabled: false },
      }),
    );
    expect(res.status).toBe(200);
    expect(support.docsOf("delegateAccounts")[0]?.notificationEnabled).toBe(false);
  });

  it("blocks a cross-origin kitchen count cookie POST before validation", async () => {
    const res = await kitchenCounts(
      fakeRequest({
        method: "POST",
        path: "/api/kitchen/counts",
        staffCookie: "tok-food",
        origin: EVIL_ORIGIN,
        body: { token: "x", mealSession: "18_lunch", actualCount: 5, idempotencyKey: "k1" },
      }),
    );
    expect(res.status).toBe(403);
  });

  it("reaches kitchen validation for a Bearer request cross-origin", async () => {
    const res = await kitchenCounts(
      fakeRequest({
        method: "POST",
        path: "/api/kitchen/counts",
        bearer: "tok-food",
        origin: EVIL_ORIGIN,
        body: {},
      }),
    );
    expect(res.status).toBe(400);
  });

  it("blocks cross-origin cookie logout and keeps the delegate session", async () => {
    const res = await delegateLogout(
      fakeRequest({ method: "POST", delegateCookie: DEL_TOKEN, origin: EVIL_ORIGIN }),
    );
    expect(res.status).toBe(403);
    expect(support.docsOf("delegateSessions")).toHaveLength(1);
  });

  it("admits same-origin cookie logout and destroys the delegate session", async () => {
    const res = await delegateLogout(
      fakeRequest({ method: "POST", delegateCookie: DEL_TOKEN, origin: SAME_ORIGIN }),
    );
    expect(res.status).toBe(200);
    expect(support.docsOf("delegateSessions")).toHaveLength(0);
  });

  it("blocks cross-origin scanner cookie logout", async () => {
    const res = await scannerLogout(
      fakeRequest({ method: "POST", staffCookie: "tok-food", origin: EVIL_ORIGIN }),
    );
    expect(res.status).toBe(403);
  });

  it("admits same-origin scanner cookie logout", async () => {
    const res = await scannerLogout(
      fakeRequest({ method: "POST", staffCookie: "tok-food", origin: SAME_ORIGIN }),
    );
    expect(res.status).toBe(200);
  });
});
