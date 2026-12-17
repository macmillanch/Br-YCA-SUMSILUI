import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Phase 4A P1 (registrations CSV export): the download carries president and
 * general-secretary phone numbers, so it must be limited to the explicitly
 * authorized roles, bounded to a validated page of rows, and audited on
 * success only — with the actor, filters and scope recorded, and no exported
 * personal data in the audit entry.
 */

const support = vi.hoisted(() => {
  type Doc = Record<string, unknown>;
  const store = new Map<string, Doc[]>();
  const roleByToken = new Map<string, string>([
    ["tok-super", "super_admin"],
    ["tok-editor", "editor"],
    ["tok-treasurer", "treasurer"],
    ["tok-office", "registration_office"],
    ["tok-reception", "receptionist"],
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
    Object.entries(filter).every(([key, value]) => {
      if (key === "$or" && Array.isArray(value)) {
        return value.some((clause) => matches(doc, clause as Doc));
      }
      if (value && typeof value === "object" && !(value instanceof ObjectId) && !(value instanceof Date)) {
        const cond = value as Doc;
        if (cond.$exists === false) return doc[key] === undefined;
        if (cond.$exists === true) return doc[key] !== undefined;
        return false;
      }
      return same(doc[key], value);
    });

  const makeCollection = (name: string) => {
    if (!store.has(name)) store.set(name, []);
    const docs = store.get(name) as Doc[];
    return {
      find: (filter: Doc = {}) => {
        let rows = docs.filter((d) => matches(d, filter));
        const cursor = {
          sort(spec: Record<string, 1 | -1>) {
            const [field, dir] = Object.entries(spec)[0] ?? [];
            if (!field) return cursor;
            rows = [...rows].sort((x, y) => {
              const xv = x[field];
              const yv = y[field];
              const cmp =
                xv instanceof Date && yv instanceof Date
                  ? xv.getTime() - yv.getTime()
                  : String(xv ?? "").localeCompare(String(yv ?? ""));
              return dir === -1 ? -cmp : cmp;
            });
            return cursor;
          },
          skip(n: number) {
            rows = rows.slice(n);
            return cursor;
          },
          limit(n: number) {
            rows = rows.slice(0, n);
            return cursor;
          },
          toArray: async () => rows,
        };
        return cursor;
      },
      findOne: async (filter: Doc = {}) => docs.find((d) => matches(d, filter)) ?? null,
      insertOne: async (doc: Doc) => {
        if (name === "registrationAudit" && support.failAudit) {
          throw new Error("audit write failed");
        }
        docs.push(doc);
        return { acknowledged: true, insertedId: doc._id };
      },
      countDocuments: async (filter: Doc = {}) =>
        docs.filter((d) => matches(d, filter)).length,
      updateOne: async () => ({ acknowledged: true, matchedCount: 0, modifiedCount: 0 }),
      deleteOne: async () => ({ acknowledged: true, deletedCount: 0 }),
    };
  };

  const reg = (hex: string, status: string, createdAt: string, phone: string): Doc => ({
    _id: new ObjectId(hex),
    orgType: "branch",
    orgName: `Branch ${hex.slice(0, 4)}`,
    searchName: `branch ${hex.slice(0, 4)}`,
    delegateName: "Anup Chakma",
    memberCount: 5,
    presidentPhone: phone,
    gsPhone: "",
    phones: phone ? [phone] : [],
    accommodation: "yes",
    status,
    createdAt: new Date(createdAt),
    updatedAt: new Date(createdAt),
  });

  return {
    roleByToken,
    failAudit: false,
    docsOf(name: string): Doc[] {
      return store.get(name) ?? [];
    },
    collection: async (name: string) => makeCollection(name),
    seed() {
      store.clear();
      this.failAudit = false;
      store.set("registrations", [
        reg("111111111111111111111111", "confirmed", "2026-10-10T10:00:00Z", "9876543210"),
        reg("222222222222222222222222", "confirmed", "2026-10-11T10:00:00Z", "8765432109"),
        reg("333333333333333333333333", "pending", "2026-10-12T10:00:00Z", "7654321098"),
      ]);
      store.set("registrationAudit", []);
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

const { GET } = await import("@/app/api/registrations/export/route");
const { REGISTRATIONS_EXPORT_MAX_ROWS } = await import("@/lib/registrations");

const HOST = "ycasumsilui.vercel.app";

function fakeRequest(init: { cookie?: string; bearer?: string; query?: string } = {}) {
  const headers = new Headers();
  if (init.bearer) headers.set("authorization", `Bearer ${init.bearer}`);
  return {
    method: "GET",
    headers,
    cookies: {
      get: (name: string) =>
        name === "yca_session" && init.cookie ? { name, value: init.cookie } : undefined,
    },
    nextUrl: new URL(`https://${HOST}/api/registrations/export${init.query ?? ""}`),
    json: async () => ({}),
  } as never;
}

beforeEach(() => {
  support.seed();
});

describe("registrations CSV export", () => {
  it("caps one request at the documented maximum", () => {
    expect(REGISTRATIONS_EXPORT_MAX_ROWS).toBe(1000);
  });

  it("refuses unauthenticated access and writes no audit entry", async () => {
    expect((await GET(fakeRequest())).status).toBe(401);
    expect(support.docsOf("registrationAudit")).toHaveLength(0);
  });

  it.each(["tok-food", "tok-reception", "tok-office"])(
    "refuses unauthorized role %s without leaking rows or auditing a success",
    async (token) => {
      const res = await GET(fakeRequest({ cookie: token }));
      expect(res.status).toBe(403);
      expect(await res.clone().text()).not.toContain("98765");
      expect(support.docsOf("registrationAudit")).toHaveLength(0);
    },
  );

  it("exports for an editor with phones and writes one scoped audit entry", async () => {
    const res = await GET(fakeRequest({ cookie: "tok-editor" }));
    expect(res.status).toBe(200);
    const csv = await res.clone().text();
    expect(csv).toContain("Branch 1111");
    expect(csv).toContain("98765 43210");
    expect(res.headers.get("x-export-total-count")).toBe("3");
    expect(res.headers.get("x-export-row-count")).toBe("3");

    const audits = support.docsOf("registrationAudit");
    expect(audits).toHaveLength(1);
    const audit = audits[0] as Record<string, unknown>;
    expect(audit.action).toBe("registrations_exported");
    expect(audit.registrationId).toBeNull();
    expect(audit.actorRole).toBe("editor");
    expect(audit.actorName).toBe("editor user");
    expect((audit.actorId as ObjectId).toHexString()).toBe("444444444444444444444444");
    expect(audit.details).toEqual({
      status: "all",
      limit: 1000,
      offset: 0,
      rows: 3,
      total: 3,
      phonesIncluded: true,
    });
    expect(JSON.stringify(audit.details)).not.toContain("98765");
    expect(JSON.stringify(audit.details)).not.toContain("9876543210");
  });

  it("exports for the treasurer and super-admin too", async () => {
    expect((await GET(fakeRequest({ bearer: "tok-treasurer" }))).status).toBe(200);
    expect((await GET(fakeRequest({ bearer: "tok-super" }))).status).toBe(200);
    expect(support.docsOf("registrationAudit")).toHaveLength(2);
  });

  it("filters by a validated status", async () => {
    const res = await GET(fakeRequest({ cookie: "tok-editor", query: "?status=confirmed" }));
    expect(res.status).toBe(200);
    const csv = await res.clone().text();
    expect(csv).toContain("Branch 1111");
    expect(csv).not.toContain("Branch 3333");
    const audit = support.docsOf("registrationAudit")[0] as Record<string, unknown>;
    expect((audit.details as Record<string, unknown>).status).toBe("confirmed");
    expect((audit.details as Record<string, unknown>).total).toBe(2);
  });

  it("rejects an unknown status instead of silently exporting everything", async () => {
    const res = await GET(fakeRequest({ cookie: "tok-editor", query: "?status=cancelled" }));
    expect(res.status).toBe(400);
    expect(support.docsOf("registrationAudit")).toHaveLength(0);
  });

  it("pages with limit and offset, newest first", async () => {
    const res = await GET(
      fakeRequest({ cookie: "tok-editor", query: "?limit=2&offset=1" }),
    );
    expect(res.status).toBe(200);
    const csv = await res.clone().text();
    expect(csv).toContain("Branch 2222");
    expect(csv).toContain("Branch 1111");
    expect(csv).not.toContain("Branch 3333");
    expect(res.headers.get("x-export-total-count")).toBe("3");
    expect(res.headers.get("x-export-row-count")).toBe("2");
    expect(res.headers.get("x-export-limit")).toBe("2");
    expect(res.headers.get("x-export-offset")).toBe("1");
    const audit = support.docsOf("registrationAudit")[0] as Record<string, unknown>;
    expect(audit.details).toMatchObject({ limit: 2, offset: 1, rows: 2, total: 3 });
  });

  it.each(["?limit=0", "?limit=1001", "?limit=abc", "?limit=1.5", "?offset=-1", "?offset=abc", "?offset=2.5"])(
    "rejects invalid pagination %s without an audit entry",
    async (query) => {
      const res = await GET(fakeRequest({ cookie: "tok-editor", query }));
      expect(res.status).toBe(400);
      expect(support.docsOf("registrationAudit")).toHaveLength(0);
    },
  );

  it("downloads nothing when the audit write fails", async () => {
    support.failAudit = true;
    const res = await GET(fakeRequest({ cookie: "tok-editor" }));
    expect(res.status).toBe(503);
    expect(await res.clone().text()).not.toContain("98765");
    expect(support.docsOf("registrationAudit")).toHaveLength(0);
  });
});
