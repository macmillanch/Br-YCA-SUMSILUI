import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Phase 4A P1 (members API): `dateOfBirth` is an office record. Member
 * reads and writes stay behind `MANAGE_MEMBERS` (editor/treasurer, plus
 * super-admin implicitly), unauthorized roles cannot create or mutate
 * records, and the API payloads never carry the date of birth — it reaches
 * only the gated admin edit form (`toFormValues`).
 */

const MEMBER = new ObjectId("111111111111111111111111");
const DOB = "5/11/1983";

const support = vi.hoisted(() => {
  type Doc = Record<string, unknown>;
  const docs: Doc[] = [];
  const roleByToken = new Map<string, string>([
    ["tok-super", "super_admin"],
    ["tok-editor", "editor"],
    ["tok-treasurer", "treasurer"],
    ["tok-food", "food_staff"],
    ["tok-reception", "receptionist"],
  ]);
  const same = (a: unknown, b: unknown): boolean =>
    a instanceof ObjectId && b instanceof ObjectId
      ? a.equals(b)
      : typeof a === "string" && b instanceof ObjectId
        ? a === b.toHexString()
        : b instanceof ObjectId && typeof a === "string"
          ? a === b.toHexString()
          : a === b;
  const matches = (doc: Doc, filter: Doc): boolean =>
    Object.entries(filter).every(([key, value]) => same(doc[key], value));

  const collection = {
    find: (filter: Doc = {}) => {
      let rows = docs.filter((d) => matches(d, filter));
      const cursor = {
        sort() {
          return cursor;
        },
        limit(n: number) {
          rows = rows.slice(0, n);
          return cursor;
        },
        skip(n: number) {
          rows = rows.slice(n);
          return cursor;
        },
        toArray: async () => rows,
      };
      return cursor;
    },
    findOne: async (filter: Doc = {}) => docs.find((d) => matches(d, filter)) ?? null,
    insertOne: async (doc: Doc) => {
      docs.push(doc);
      return { acknowledged: true, insertedId: doc._id };
    },
    replaceOne: async (filter: Doc, doc: Doc) => {
      const index = docs.findIndex((d) => matches(d, filter));
      if (index === -1) return { matchedCount: 0 };
      docs[index] = doc;
      return { matchedCount: 1 };
    },
    deleteOne: async () => ({ deletedCount: 0 }),
    countDocuments: async () => docs.length,
  };

  return {
    roleByToken,
    docs,
    collection: async () => collection,
    seed() {
      docs.length = 0;
      docs.push({
        _id: MEMBER,
        name: "Shyamlal Kanti Chakma",
        memberType: "office_bearer",
        position: "President",
        term: "2026-2028",
        qualification: "M.A.",
        dateOfBirth: DOB,
        phone: "8731718141",
        email: "president@zca.local",
        order: 1,
        current: true,
        showContactPublicly: true,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
      });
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
          _id: new ObjectId("222222222222222222222222"),
          email: `${role}@ycatest.local`,
          name: `${role} user`,
          role,
          active: true,
          passwordHash: "unused",
          createdAt: new Date("2026-01-01T00:00:00Z"),
          lastLoginAt: null,
        },
        sessionId: new ObjectId("333333333333333333333333"),
      };
    },
  };
});

const { GET: listMembersRoute, POST: createMemberRoute } = await import("@/app/api/members/route");
const { GET: getMemberRoute, PATCH: patchMemberRoute } = await import("@/app/api/members/[id]/route");

const HOST = "ycasumsilui.vercel.app";

function fakeRequest(
  init: { method?: string; cookie?: string; bearer?: string; body?: unknown; path?: string } = {},
) {
  const headers = new Headers();
  if (init.bearer) headers.set("authorization", `Bearer ${init.bearer}`);
  return {
    method: init.method ?? "GET",
    headers,
    cookies: {
      get: (name: string) =>
        name === "yca_session" && init.cookie ? { name, value: init.cookie } : undefined,
    },
    nextUrl: new URL(`https://${HOST}${init.path ?? "/api/members"}`),
    json: async () => init.body ?? {},
  } as never;
}

const memberContext = { params: Promise.resolve({ id: MEMBER.toHexString() }) };

const validBody = {
  name: "New Member",
  memberType: "community_member",
  position: "",
  fatherName: "",
  term: "",
  qualification: "",
  dateOfBirth: "1/2/1990",
  order: 9,
  current: true,
  showContactPublicly: false,
  phone: "",
  email: "",
  address: "",
  ward: "",
  photoUrl: "",
};

beforeEach(() => {
  support.seed();
});

describe("members API authorization", () => {
  it("refuses unauthenticated and unauthorized reads", async () => {
    expect((await listMembersRoute(fakeRequest())).status).toBe(401);
    expect((await listMembersRoute(fakeRequest({ cookie: "tok-food" }))).status).toBe(403);
    expect(
      (await getMemberRoute(fakeRequest({ cookie: "tok-reception" }), memberContext)).status,
    ).toBe(403);
  });

  it("serves the editor list without any date of birth in the payload", async () => {
    const res = await listMembersRoute(fakeRequest({ cookie: "tok-editor" }));
    expect(res.status).toBe(200);
    const body = await res.clone().text();
    expect(body).toContain("Shyamlal Kanti Chakma");
    expect(body).not.toContain(DOB);
  });

  it("serves one member to the treasurer without a date of birth in the payload", async () => {
    const res = await getMemberRoute(fakeRequest({ bearer: "tok-treasurer" }), memberContext);
    expect(res.status).toBe(200);
    expect(await res.clone().text()).not.toContain(DOB);
  });

  it("refuses an unauthorized write and stores nothing", async () => {
    const res = await createMemberRoute(
      fakeRequest({ method: "POST", cookie: "tok-food", body: validBody }),
    );
    expect(res.status).toBe(403);
    expect(support.docs).toHaveLength(1);
  });

  it("stores a date of birth from an authorized editor without echoing it back", async () => {
    const res = await createMemberRoute(
      fakeRequest({ method: "POST", cookie: "tok-editor", body: validBody }),
    );
    expect(res.status).toBe(200);
    expect(await res.clone().text()).not.toContain("1/2/1990");
    expect(support.docs).toHaveLength(2);
    expect(support.docs[1]?.dateOfBirth).toBe("1/2/1990");
  });

  it("lets an authorized treasurer update the stored date of birth", async () => {
    const res = await patchMemberRoute(
      fakeRequest({
        method: "PATCH",
        cookie: "tok-treasurer",
        body: { ...validBody, name: "Shyamlal Kanti Chakma", dateOfBirth: "6/11/1983" },
      }),
      memberContext,
    );
    expect(res.status).toBe(200);
    expect(support.docs[0]?.dateOfBirth).toBe("6/11/1983");
  });

  it("refuses an unauthorized patch and changes nothing", async () => {
    const res = await patchMemberRoute(
      fakeRequest({
        method: "PATCH",
        cookie: "tok-reception",
        body: { ...validBody, dateOfBirth: "9/9/1999" },
      }),
      memberContext,
    );
    expect(res.status).toBe(403);
    expect(support.docs[0]?.dateOfBirth).toBe(DOB);
  });
});
