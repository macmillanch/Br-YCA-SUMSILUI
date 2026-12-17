import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Phase 2 delegate endpoints (mapping M1/M2/M6): a signed-in delegate must be
 * able to see their own linked group's meal counts, retrieve/reissue their
 * group's QR pass, and toggle their own notification preference — and nothing
 * else. Scope always comes from the delegate account's `registrationId`,
 * never from the request, so one group can never read or rotate another
 * group's data. Real route handlers and services run against in-memory fake
 * collections; only `@/lib/db` and the delegate-session resolver are faked
 * (the same seams the staff Bearer suite uses).
 */

const REG1 = new ObjectId("111111111111111111111111");
const REG2 = new ObjectId("222222222222222222222222");
const REG3 = new ObjectId("333333333333333333333333");
const DEL1 = new ObjectId("444444444444444444444444");
const DEL2 = new ObjectId("555555555555555555555555");
const DEL3 = new ObjectId("666666666666666666666666");
const STAFF1 = new ObjectId("777777777777777777777777");

const support = vi.hoisted(() => {
  type Doc = Record<string, unknown>;
  const store = new Map<string, Doc[]>();

  const sameValue = (a: unknown, b: unknown): boolean => {
    if (a instanceof ObjectId && b instanceof ObjectId) return a.equals(b);
    if (a instanceof ObjectId && typeof b === "string") return a.toHexString() === b;
    if (b instanceof ObjectId && typeof a === "string") return b.toHexString() === a;
    return a === b;
  };
  const matches = (doc: Doc, filter: Doc): boolean =>
    Object.entries(filter).every(([key, value]) => {
      if (value && typeof value === "object" && !(value instanceof ObjectId) && !(value instanceof Date)) {
        // Operators ($gt/$in/…) are not exercised by these services; treat
        // unsupported filters as non-matching rather than silently passing.
        return false;
      }
      return sameValue(doc[key], value);
    });
  const cursorFor = (docs: Doc[]) => {
    let rows = [...docs];
    const cursor = {
      sort(spec: Record<string, 1 | -1>) {
        const [field, dir] = Object.entries(spec)[0] ?? [];
        if (field) {
          rows.sort((x, y) => {
            const xv = x[field];
            const yv = y[field];
            const cmp =
              xv instanceof Date && yv instanceof Date
                ? xv.getTime() - yv.getTime()
                : String(xv ?? "").localeCompare(String(yv ?? ""));
            return dir === -1 ? -cmp : cmp;
          });
        }
        return cursor;
      },
      limit(limit: number) {
        rows = rows.slice(0, limit);
        return cursor;
      },
      skip(n: number) {
        rows = rows.slice(n);
        return cursor;
      },
      toArray: async () => rows,
    };
    return cursor;
  };
  const applySet = (doc: Doc, update: Doc) => {
    Object.assign(doc, (update.$set as Doc) ?? {});
  };
  const makeCollection = (name: string) => {
    const docs = () => {
      if (!store.has(name)) store.set(name, []);
      return store.get(name) as Doc[];
    };
    return {
      findOne: async (filter: Doc = {}) => docs().find((d) => matches(d, filter)) ?? null,
      find: (filter: Doc = {}) => cursorFor(docs().filter((d) => matches(d, filter))),
      insertOne: async (doc: Doc) => {
        docs().push(doc);
        return { acknowledged: true, insertedId: doc._id };
      },
      updateOne: async (filter: Doc, update: Doc) => {
        const doc = docs().find((d) => matches(d, filter));
        if (!doc) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
        applySet(doc, update);
        return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
      },
      updateMany: async (filter: Doc, update: Doc) => {
        let matched = 0;
        for (const doc of docs()) {
          if (matches(doc, filter)) {
            applySet(doc, update);
            matched += 1;
          }
        }
        return { acknowledged: true, matchedCount: matched, modifiedCount: matched };
      },
      countDocuments: async (filter: Doc = {}) => docs().filter((d) => matches(d, filter)).length,
    };
  };

  const now = new Date("2027-02-01T00:00:00Z");
  const registration = (id: ObjectId, status: string, memberCount: number): Doc => ({
    _id: id,
    orgType: "branch",
    orgName: `Group ${id.toHexString().slice(0, 4)}`,
    searchName: `group ${id.toHexString().slice(0, 4)}`,
    delegateName: "Group Leader",
    memberCount,
    phones: [],
    accommodation: "yes",
    status,
    mealAllowance: { lunch: 0, dinner: 0 },
    mealCollected: { lunch: [], dinner: [] },
    createdAt: now,
    updatedAt: now,
    createdById: null,
  });
  const delegate = (id: ObjectId, registrationId: ObjectId | null, classification: string): Doc => ({
    _id: id,
    registrationId,
    delegateName: "Delegate Person",
    classification,
    zone: undefined,
    branch: "Sumsilui",
    specialDesignation: undefined,
    specialReason: undefined,
    specialOrganization: undefined,
    username: `delegate-${id.toHexString().slice(0, 4)}`,
    passwordHash: "unused",
    status: "active",
    firstLogin: false,
    lastLoginAt: null,
    notificationEnabled: true,
    createdAt: now,
    updatedAt: now,
  });
  const collectionDoc = (
    registrationId: ObjectId,
    mealSession: string,
    peopleCount: number,
    actualCount: number,
    collectedAt: string,
  ): Doc => ({
    _id: new ObjectId(),
    registrationId,
    credentialId: new ObjectId(),
    mealSession,
    mealDate: mealSession.startsWith("18") ? "2027-02-18" : "2027-02-19",
    mealType: mealSession.includes("lunch") ? "lunch" : "dinner",
    peopleCount,
    actualCount,
    permittedCount: peopleCount,
    excessCount: actualCount - peopleCount,
    remainingCount: 10 - peopleCount,
    collectedAt: new Date(collectedAt),
    collectedById: STAFF1,
    idempotencyKey: `idem-${registrationId.toHexString().slice(0, 4)}-${mealSession}`,
    countSource: "scanner_redemption",
    recordStatus: "recorded",
  });

  const seed = () => {
    store.clear();
    const put = (name: string, doc: Doc) => {
      if (!store.has(name)) store.set(name, []);
      (store.get(name) as Doc[]).push(doc);
    };
    put("registrations", registration(REG1, "confirmed", 10));
    put("registrations", registration(REG2, "pending", 4));
    put("registrations", registration(REG3, "confirmed", 7));
    put("delegateAccounts", delegate(DEL1, REG1, "branch"));
    put("delegateAccounts", delegate(DEL2, null, "special"));
    put("delegateAccounts", delegate(DEL3, REG2, "branch"));
    put("mealEntitlements", {
      _id: new ObjectId(), registrationId: REG1, mealSession: "18_lunch",
      entitledCount: 10, redeemedCount: 3, updatedAt: now,
    });
    put("mealEntitlements", {
      _id: new ObjectId(), registrationId: REG1, mealSession: "19_dinner",
      entitledCount: 10, redeemedCount: 10, updatedAt: now,
    });
    // Another group's entitlement must never leak into REG1's summary.
    put("mealEntitlements", {
      _id: new ObjectId(), registrationId: REG3, mealSession: "18_lunch",
      entitledCount: 7, redeemedCount: 7, updatedAt: now,
    });
    put("mealCollections", collectionDoc(REG1, "18_lunch", 3, 4, "2027-02-18T07:00:00Z"));
    put("mealCollections", collectionDoc(REG3, "18_lunch", 7, 7, "2027-02-18T07:30:00Z"));
    const cancelled = collectionDoc(REG1, "18_dinner", 2, 2, "2027-02-18T13:00:00Z");
    cancelled.recordStatus = "cancelled";
    put("mealCollections", cancelled);
  };

  const byToken = new Map<string, Doc>();
  const delegateForToken = (token: string): Doc | null => byToken.get(token) ?? null;

  return {
    store,
    seed,
    delegateForToken,
    registerToken(token: string, delegateId: ObjectId) {
      const doc = (store.get("delegateAccounts") ?? []).find((d) =>
        (d._id as ObjectId).equals(delegateId),
      );
      if (doc) byToken.set(token, doc);
    },
    collection: async (name: string) => makeCollection(name),
    docs(name: string): Doc[] {
      return store.get(name) ?? [];
    },
    pushDoc(name: string, doc: Doc) {
      if (!store.has(name)) store.set(name, []);
      (store.get(name) as Doc[]).push(doc);
    },
  };
});

vi.mock("@/lib/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db")>()),
  collection: support.collection,
}));

vi.mock("@/lib/auth/delegate-auth", () => ({
  requireDelegate: async (request: { headers: Headers; cookies: { get: (n: string) => { value: string } | undefined } }, handler: (delegate: never, sessionId: ObjectId) => Promise<Response>) => {
    const auth = request.headers.get("authorization") ?? "";
    const token = auth.startsWith("Bearer ")
      ? auth.slice(7).trim()
      : request.cookies.get("yca_delegate_session")?.value;
    const delegate = token ? support.delegateForToken(token) : null;
    if (!delegate) {
      return new Response(
        JSON.stringify({ error: { code: "unauthenticated", message: "Please sign in as a delegate." } }),
        { status: 401, headers: { "content-type": "application/json" } },
      );
    }
    return handler(delegate as never, new ObjectId());
  },
}));

const { GET: meals } = await import("@/app/api/delegate/meals/route");
const { GET: pass } = await import("@/app/api/delegate/pass/route");
const { POST: passRegeneratePost } = await import("@/app/api/delegate/pass/regenerate/route");
const { PATCH: preferences } = await import("@/app/api/delegate/me/preferences/route");

function fakeRequest(
  init: { bearer?: string; cookie?: string; body?: unknown; path?: string; method?: string } = {},
) {
  const headers = new Headers();
  if (init.bearer) headers.set("authorization", `Bearer ${init.bearer}`);
  return {
    method: init.method ?? "GET",
    headers,
    cookies: {
      get: (name: string) =>
        name === "yca_delegate_session" && init.cookie ? { name, value: init.cookie } : undefined,
    },
    nextUrl: new URL(`https://ycasumsilui.vercel.app${init.path ?? "/api/delegate/meals"}`),
    json: async () => init.body ?? {},
  } as never;
}

beforeEach(() => {
  support.seed();
  support.registerToken("tok-linked", DEL1);
  support.registerToken("tok-special", DEL2);
  support.registerToken("tok-pending", DEL3);
});

describe("GET /api/delegate/meals (M1)", () => {
  it("returns the four canonical sessions for the delegate's own group only", async () => {
    const res = await meals(fakeRequest({ bearer: "tok-linked" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.registration).toMatchObject({ id: REG1.toHexString(), memberCount: 10, status: "confirmed" });
    const sessions = body.data.sessions;
    expect(sessions.map((s: { id: string }) => s.id)).toEqual(["18_lunch", "18_dinner", "19_lunch", "19_dinner"]);
    const byId = Object.fromEntries(sessions.map((s: { id: string }) => [s.id, s]));
    expect(byId["18_lunch"]).toMatchObject({ entitledCount: 10, collectedCount: 3, remainingCount: 7, actualPresentedCount: 4 });
    // No entitlement document yet: entitlement falls back to the group size.
    expect(byId["18_dinner"]).toMatchObject({ entitledCount: 10, collectedCount: 0, remainingCount: 10, actualPresentedCount: 0 });
    expect(byId["19_dinner"]).toMatchObject({ entitledCount: 10, collectedCount: 10, remainingCount: 0 });
    // The other group's 7 redeemed meals must not appear anywhere.
    expect(sessions.reduce((sum: number, s: { collectedCount: number }) => sum + s.collectedCount, 0)).toBe(13);
  });

  it("lists own collection entries without staff or idempotency internals", async () => {
    const res = await meals(fakeRequest({ cookie: "tok-linked" }));
    expect(res.status).toBe(200);
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain(STAFF1.toHexString());
    expect(text).not.toContain("idem-1111");
    expect(text).not.toContain("collectedById");
    expect(text).not.toContain("idempotencyKey");
  });

  it("refuses an unlinked (special) delegate account", async () => {
    const res = await meals(fakeRequest({ bearer: "tok-special" }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("delegate_not_linked");
  });

  it("refuses unauthenticated calls", async () => {
    expect((await meals(fakeRequest())).status).toBe(401);
    expect((await meals(fakeRequest({ bearer: "nope" }))).status).toBe(401);
  });
});

describe("GET /api/delegate/pass (M2 retrieval)", () => {
  it("creates nothing on retrieval before office issuance (Step 3 retrieval-only)", async () => {
    const res = await pass(fakeRequest({ bearer: "tok-linked", path: "/api/delegate/pass" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.token).toBeNull();
    expect(body.data.issued).toBe(false);
    expect(body.data.hasQr).toBe(false);
    expect(body.data.registrationId).toBe(REG1.toHexString());
    expect(body.data.credentialId).toBeNull();
    expect(support.docs("meetingCredentials")).toHaveLength(0);
    expect(support.docs("registrationAudit")).toHaveLength(0);

    // A second retrieval still creates nothing: delegates never issue.
    const second = await pass(fakeRequest({ bearer: "tok-linked", path: "/api/delegate/pass" }));
    const secondBody = await second.json();
    expect(second.status).toBe(200);
    expect(secondBody.data.token).toBeNull();
    expect(secondBody.data.issued).toBe(false);
    expect(secondBody.data.hasQr).toBe(false);
    expect(secondBody.data.credentialId).toBeNull();
    expect(support.docs("meetingCredentials")).toHaveLength(0);
  });

  it("audits retrieval of an existing credential without issuing a new one", async () => {
    const credId = new ObjectId();
    support.pushDoc("meetingCredentials", {
      _id: credId, registrationId: REG1, tokenHash: "existing-hash",
      revoked: false, issuedAt: new Date(), createdAt: new Date(), updatedAt: new Date(),
    });
    const res = await pass(fakeRequest({ bearer: "tok-linked", path: "/api/delegate/pass" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.hasQr).toBe(true);
    expect(body.data.issued).toBe(false);
    // No QR_TOKEN_ENCRYPTION_KEY in this stub store: the legacy credential
    // has no encrypted token to decrypt, so the token stays null.
    expect(body.data.token).toBeNull();
    expect(body.data.credentialId).toBe(credId.toHexString());
    expect(support.docs("meetingCredentials")).toHaveLength(1);

    const audit = support.docs("registrationAudit");
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: "qr_retrieved",
      actorRole: null,
      actorName: "Delegate Person",
    });
    expect((audit[0]?.actorId as ObjectId).equals(DEL1)).toBe(true);
  });

  it("refuses to issue a pass before the group is confirmed", async () => {
    const res = await pass(fakeRequest({ bearer: "tok-pending", path: "/api/delegate/pass" }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("qr_not_approved");
    expect(support.docs("meetingCredentials")).toHaveLength(0);
  });

  it("refuses an unlinked delegate and never touches another group's credential", async () => {
    expect((await pass(fakeRequest({ bearer: "tok-special", path: "/api/delegate/pass" }))).status).toBe(409);
    // REG3 already has an active credential; REG1's delegate must not see
    // or create a credential of their own via retrieval (Step 3).
    support.pushDoc("meetingCredentials", {
      _id: new ObjectId(), registrationId: REG3, tokenHash: "other-group-hash",
      revoked: false, issuedAt: new Date(), createdAt: new Date(), updatedAt: new Date(),
    });
    const res = await pass(fakeRequest({ bearer: "tok-linked", path: "/api/delegate/pass" }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.data.hasQr).toBe(false);
    expect(body.data.token).toBeNull();
    expect(body.data.credentialId).toBeNull();
    const creds = support.docs("meetingCredentials");
    expect(creds).toHaveLength(1);
    expect((creds[0]?.registrationId as ObjectId).equals(REG3)).toBe(true);
    expect(creds[0]?.revoked).toBe(false);
  });

  it("refuses unauthenticated calls", async () => {
    expect((await pass(fakeRequest({ path: "/api/delegate/pass" }))).status).toBe(401);
  });
});

describe("POST /api/delegate/pass/regenerate (Step 3: delegates never reissue)", () => {
  it("refuses delegate rotation, leaves the credential untouched, records no audit", async () => {
    const oldId = new ObjectId();
    support.pushDoc("meetingCredentials", {
      _id: oldId, registrationId: REG1, tokenHash: "old-hash",
      revoked: false, issuedAt: new Date(), createdAt: new Date(), updatedAt: new Date(),
    });
    const res = await passRegeneratePost(
      fakeRequest({ method: "POST", bearer: "tok-linked", path: "/api/delegate/pass/regenerate" }),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");

    const creds = support.docs("meetingCredentials");
    expect(creds).toHaveLength(1);
    const old = creds.find((d) => (d._id as ObjectId).equals(oldId));
    expect(old?.revoked).toBe(false);
    expect(support.docs("registrationAudit").filter((d) => d.action === "qr_regenerated")).toHaveLength(0);
  });

  it("refuses rotation for a pending group and for unauthenticated calls", async () => {
    const pending = await passRegeneratePost(
      fakeRequest({ method: "POST", bearer: "tok-pending", path: "/api/delegate/pass/regenerate" }),
    );
    expect(pending.status).toBe(403);
    expect(support.docs("meetingCredentials")).toHaveLength(0);
    expect(
      (await passRegeneratePost(fakeRequest({ method: "POST", path: "/api/delegate/pass/regenerate" }))).status,
    ).toBe(401);
  });

});

describe("PATCH /api/delegate/me/preferences (M6)", () => {
  it("toggles the delegate's own notification preference on and off", async () => {
    const off = await preferences(
      fakeRequest({ method: "PATCH", bearer: "tok-linked", body: { notificationEnabled: false }, path: "/api/delegate/me/preferences" }),
    );
    expect(off.status).toBe(200);
    const offBody = await off.json();
    expect(offBody.data.notificationEnabled).toBe(false);
    expect(offBody.data.delegate.notificationEnabled).toBe(false);
    const stored = support.docs("delegateAccounts").find((d) => (d._id as ObjectId).equals(DEL1));
    expect(stored?.notificationEnabled).toBe(false);

    const on = await preferences(
      fakeRequest({ method: "PATCH", cookie: "tok-linked", body: { notificationEnabled: true }, path: "/api/delegate/me/preferences" }),
    );
    expect(on.status).toBe(200);
    expect((await on.json()).data.notificationEnabled).toBe(true);
  });

  it("allows an unlinked delegate to toggle their own account preference", async () => {
    const res = await preferences(
      fakeRequest({ method: "PATCH", bearer: "tok-special", body: { notificationEnabled: false }, path: "/api/delegate/me/preferences" }),
    );
    expect(res.status).toBe(200);
    const stored = support.docs("delegateAccounts").find((d) => (d._id as ObjectId).equals(DEL2));
    expect(stored?.notificationEnabled).toBe(false);
  });

  it("refuses malformed bodies without changing the stored preference", async () => {
    for (const body of [{ notificationEnabled: "yes" }, {}, { enabled: false }]) {
      const res = await preferences(
        fakeRequest({ method: "PATCH", bearer: "tok-linked", body, path: "/api/delegate/me/preferences" }),
      );
      expect(res.status).toBe(400);
    }
    const stored = support.docs("delegateAccounts").find((d) => (d._id as ObjectId).equals(DEL1));
    expect(stored?.notificationEnabled).toBe(true);
  });

  it("refuses unauthenticated calls", async () => {
    const res = await preferences(
      fakeRequest({ method: "PATCH", body: { notificationEnabled: false }, path: "/api/delegate/me/preferences" }),
    );
    expect(res.status).toBe(401);
  });
});
