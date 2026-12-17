import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Staff authentication transport: the browser cookie session must keep working
 * exactly as before, non-browser staff clients (Flutter) must be able to use
 * the same session token as a Bearer credential, and role allowlists must be
 * enforced identically on both transports — including the Registration Office
 * creating assisted group registrations while reception/food-staff cannot
 * create or modify registrations at all.
 *
 * Sessions and users are faked at the module seams the existing suite already
 * uses (`vi.mock` of `@/lib/db`, `@/lib/auth/session`, `@/lib/users`); the
 * real `requireRole`, route handlers, Zod schemas and registration service
 * run for real against the fake collections.
 */

type FakeUser = {
  _id: { toHexString: () => string };
  email: string;
  name: string;
  role: string;
  active: boolean;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
};

const support = vi.hoisted(() => {
  const fakeId = () => ({ toHexString: () => "0123456789abcdef01234567" });
  const roleByToken = new Map<string, string>([
    ["tok-super", "super_admin"],
    ["tok-editor", "editor"],
    ["tok-treasurer", "treasurer"],
    ["tok-office", "registration_office"],
    ["tok-reception", "receptionist"],
    ["tok-food", "food_staff"],
  ]);
  const makeUser = (role: string): FakeUser => ({
    _id: fakeId(),
    email: `${role}@ycatest.local`,
    name: `${role} user`,
    role,
    active: true,
    passwordHash: "unused",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    lastLoginAt: null,
  });

  const inserted: unknown[] = [];
  const cursor = {
    sort() {
      return this;
    },
    limit() {
      return this;
    },
    skip() {
      return this;
    },
    toArray: async () => [],
  };
  const genericCollection = {
    findOne: async () => null,
    find: () => cursor,
    insertOne: async () => ({ acknowledged: true, insertedId: fakeId() }),
    updateOne: async () => ({ acknowledged: true, matchedCount: 0, modifiedCount: 0 }),
    countDocuments: async () => 0,
  };
  const registrationsCollection = {
    // No pre-existing delegation: the duplicate pre-check finds nothing and
    // the real insert path runs against this fake.
    findOne: async () => null,
    insertOne: async (doc: unknown) => {
      inserted.push(doc);
      return { acknowledged: true, insertedId: (doc as { _id: unknown })._id };
    },
    find: () => cursor,
    updateOne: genericCollection.updateOne,
    countDocuments: async () => 0,
  };

  return {
    fakeId,
    makeUser,
    inserted,
    editorUser: null as unknown as FakeUser,
    userForToken(token: string): FakeUser | null {
      const role = roleByToken.get(token);
      return role ? makeUser(role) : null;
    },
    collection: async (name: string) =>
      name === "registrations" ? registrationsCollection : genericCollection,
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
      const user = support.userForToken(token);
      return user ? { user, sessionId: support.fakeId() } : null;
    },
    createSession: async () => ({
      token: "login-token-for-test",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    }),
  };
});

vi.mock("@/lib/users", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/users")>();
  return {
    ...actual,
    findUserByEmail: async (email: string) =>
      email === "editor@ycatest.local" ? support.editorUser : null,
    touchLastLogin: async () => undefined,
  };
});

vi.mock("@/lib/auth/login-attempts", () => ({
  attemptKey: () => "test-key",
  checkLocked: async () => ({ allowed: true }),
  clearAttempts: async () => undefined,
  recordFailure: async () => undefined,
}));

const { requireRole, staffTokenFromRequest } =
  await import("@/lib/auth/require-role");
const { POST: createDelegation } =
  await import("@/app/api/admin/annual-meet/delegates/route");
const { PATCH: patchDelegation } =
  await import("@/app/api/admin/annual-meet/delegates/[id]/route");
const { POST: staffLogin } = await import("@/app/api/auth/login/route");
const { GET: authMe } = await import("@/app/api/auth/me/route");
const { hashPassword } = await import("@/lib/auth/password");

const HOST = "ycasumsilui.vercel.app";

function fakeRequest(
  init: {
    method?: string;
    cookie?: string;
    bearer?: string;
    authorization?: string;
    origin?: string;
    body?: unknown;
    path?: string;
  } = {},
) {
  const headers = new Headers();
  if (init.origin) headers.set("origin", init.origin);
  if (init.bearer) headers.set("authorization", `Bearer ${init.bearer}`);
  if (init.authorization) headers.set("authorization", init.authorization);
  return {
    method: init.method ?? "GET",
    headers,
    cookies: {
      get: (name: string) =>
        name === "yca_session" && init.cookie
          ? { name, value: init.cookie }
          : undefined,
    },
    nextUrl: new URL(`https://${HOST}${init.path ?? "/api/admin/annual-meet/delegates"}`),
    json: async () => init.body ?? {},
  } as never;
}

const probe = async (ctx: { user: { role: string } }) =>
  new Response(JSON.stringify({ role: ctx.user.role }), { status: 200 });

const validRegistration = {
  orgType: "branch",
  orgName: "Sumsilui Branch",
  delegateName: "Anup Chakma",
  memberCount: 5,
  presidentPhone: "+91 98765 43210",
  gsPhone: "",
  accommodation: "yes",
};

beforeAll(async () => {
  support.editorUser = {
    ...support.makeUser("editor"),
    passwordHash: await hashPassword("correct-test-password"),
  };
});

beforeEach(() => {
  support.inserted.length = 0;
});

describe("staffTokenFromRequest", () => {
  it("reads the cookie first, preserving web sessions", () => {
    expect(
      staffTokenFromRequest(fakeRequest({ cookie: "tok-editor", bearer: "tok-food" })),
    ).toEqual({ token: "tok-editor", source: "cookie" });
  });

  it("reads a Bearer token when no cookie is present", () => {
    expect(staffTokenFromRequest(fakeRequest({ bearer: "tok-office" }))).toEqual({
      token: "tok-office",
      source: "bearer",
    });
  });

  it("refuses malformed or empty credentials", () => {
    expect(staffTokenFromRequest(fakeRequest({ authorization: "Token tok-editor" }))).toBeNull();
    expect(staffTokenFromRequest(fakeRequest({ authorization: "Bearer " }))).toBeNull();
    expect(staffTokenFromRequest(fakeRequest())).toBeNull();
  });
});

describe("requireRole transports", () => {
  const allowed = ["editor", "registration_office"] as const;

  it("admits a cookie session exactly as before", async () => {
    const res = await requireRole(fakeRequest({ cookie: "tok-editor" }), allowed, probe);
    expect(res.status).toBe(200);
  });

  it("admits the same session presented as Bearer", async () => {
    const res = await requireRole(fakeRequest({ bearer: "tok-office" }), allowed, probe);
    expect(res.status).toBe(200);
    await expect(res.clone().json()).resolves.toEqual({ role: "registration_office" });
  });

  it("refuses an unlisted role on both transports", async () => {
    for (const init of [{ cookie: "tok-reception" }, { bearer: "tok-reception" }]) {
      const res = await requireRole(fakeRequest(init), allowed, probe);
      expect(res.status).toBe(403);
    }
  });

  it("refuses missing and unknown credentials", async () => {
    expect((await requireRole(fakeRequest(), allowed, probe)).status).toBe(401);
    expect((await requireRole(fakeRequest({ bearer: "nope" }), allowed, probe)).status).toBe(401);
  });

  it("keeps the CSRF origin check for cookie mutations", async () => {
    const res = await requireRole(
      fakeRequest({
        method: "POST",
        cookie: "tok-editor",
        origin: "https://evil.example",
        body: {},
      }),
      allowed,
      probe,
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("csrf");
  });

  it("does not origin-check Bearer mutations (non-ambient credential)", async () => {
    const res = await requireRole(
      fakeRequest({
        method: "POST",
        bearer: "tok-editor",
        origin: "https://evil.example",
        body: {},
      }),
      allowed,
      probe,
    );
    expect(res.status).toBe(200);
  });

  it("does not origin-check reads on either transport", async () => {
    const res = await requireRole(
      fakeRequest({ cookie: "tok-editor", origin: "https://evil.example" }),
      allowed,
      probe,
    );
    expect(res.status).toBe(200);
  });
});

describe("assisted group creation roles", () => {
  it("lets registration_office create a delegation with Bearer", async () => {
    const res = await createDelegation(
      fakeRequest({ method: "POST", bearer: "tok-office", body: validRegistration }),
    );
    expect(res.status).toBe(201);
    expect(support.inserted).toHaveLength(1);
  });

  it("lets registration_office create a delegation with the web cookie", async () => {
    const res = await createDelegation(
      fakeRequest({ method: "POST", cookie: "tok-office", body: validRegistration }),
    );
    expect(res.status).toBe(201);
    expect(support.inserted).toHaveLength(1);
  });

  it("keeps editor creation working over the cookie", async () => {
    const res = await createDelegation(
      fakeRequest({ method: "POST", cookie: "tok-editor", body: validRegistration }),
    );
    expect(res.status).toBe(201);
    expect(support.inserted).toHaveLength(1);
  });

  it("refuses receptionist and food_staff creation on both transports", async () => {
    for (const init of [
      { bearer: "tok-reception" },
      { cookie: "tok-reception" },
      { bearer: "tok-food" },
      { cookie: "tok-food" },
    ]) {
      const res = await createDelegation(
        fakeRequest({ method: "POST", body: validRegistration, ...init }),
      );
      expect(res.status).toBe(403);
    }
    expect(support.inserted).toHaveLength(0);
  });

  it("refuses unauthenticated creation", async () => {
    const res = await createDelegation(
      fakeRequest({ method: "POST", body: validRegistration }),
    );
    expect(res.status).toBe(401);
    expect(support.inserted).toHaveLength(0);
  });
});

describe("registration modification roles", () => {
  const params = { params: Promise.resolve({ id: "0123456789abcdef01234567" }) };

  it("refuses registration_office, receptionist and food_staff on the direct PATCH route", async () => {
    for (const init of [
      { bearer: "tok-office" },
      { cookie: "tok-office" },
      { bearer: "tok-reception" },
      { bearer: "tok-food" },
    ]) {
      const res = await patchDelegation(
        fakeRequest({ method: "PATCH", body: { status: "confirmed" }, ...init }),
        params as never,
      );
      expect(res.status).toBe(403);
    }
  });

  it("refuses unauthenticated modification", async () => {
    const res = await patchDelegation(
      fakeRequest({ method: "PATCH", body: { status: "confirmed" } }),
      params as never,
    );
    expect(res.status).toBe(401);
  });
});

describe("staff login and session identity", () => {
  it("returns the session token for Bearer clients and still sets the web cookie", async () => {
    const res = await staffLogin(
      fakeRequest({
        method: "POST",
        path: "/api/auth/login",
        body: { email: "editor@ycatest.local", password: "correct-test-password" },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.token).toBe("login-token-for-test");
    expect(body.data.user.role).toBe("editor");
    expect(res.headers.get("set-cookie") ?? "").toContain("yca_session=");
  });

  it("never returns a token for a wrong password", async () => {
    const res = await staffLogin(
      fakeRequest({
        method: "POST",
        path: "/api/auth/login",
        body: { email: "editor@ycatest.local", password: "wrong-password" },
      }),
    );
    expect(res.status).toBe(401);
  });

  it("answers who-am-I for a Bearer credential", async () => {
    const res = await authMe(fakeRequest({ bearer: "tok-office", path: "/api/auth/me" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.user.role).toBe("registration_office");
  });

  it("refuses who-am-I without any credential", async () => {
    const res = await authMe(fakeRequest({ path: "/api/auth/me" }));
    expect(res.status).toBe(401);
  });
});
