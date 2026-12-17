import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { React?: unknown }).React = React;

/**
 * Phase 4A P0: the admin settings screen used to serialize the full settings
 * record (bank fields included) into the page for any signed-in user. The
 * screen must now enforce the same server-side allowlist as
 * `GET /api/settings` before `getSettings()` is ever called, so an
 * unauthorized role cannot obtain the values from the page, the read API, or
 * either transport.
 */

const SECRET_ACCOUNT = "SECRET-ACCOUNT-123";

const support = vi.hoisted(() => {
  const roleByToken = new Map<string, string>([
    ["tok-super", "super_admin"],
    ["tok-editor", "editor"],
    ["tok-treasurer", "treasurer"],
    ["tok-office", "registration_office"],
    ["tok-reception", "receptionist"],
    ["tok-food", "food_staff"],
  ]);
  return {
    token: null as string | null,
    settingsCalls: 0,
    userForToken(token: string) {
      const role = roleByToken.get(token);
      if (!role) return null;
      return {
        _id: { toHexString: () => "0123456789abcdef01234567" },
        email: `${role}@ycatest.local`,
        name: `${role} user`,
        role,
        active: true,
        passwordHash: "unused",
        createdAt: new Date("2026-01-01T00:00:00Z"),
        lastLoginAt: null,
      };
    },
  };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "yca_session" && support.token ? { name, value: support.token } : undefined,
  }),
}));

vi.mock("@/lib/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/session")>();
  return {
    ...actual,
    resolveSession: async (token: string) => {
      const user = support.userForToken(token);
      return user ? { user, sessionId: { toHexString: () => "0123456789abcdef01234567" } } : null;
    },
  };
});

vi.mock("@/lib/settings", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/settings")>();
  return {
    ...actual,
    getSettings: async () => {
      support.settingsCalls += 1;
      return { ...actual.DEFAULT_SETTINGS, accountNumber: SECRET_ACCOUNT };
    },
  };
});

const { default: SettingsPage } = await import("@/app/admin/settings/page");
const { GET, PATCH } = await import("@/app/api/settings/route");
const { NotPermitted } = await import("@/components/admin/NotPermitted");
const { SettingsForm } = await import("@/components/admin/SettingsForm");

const HOST = "ycasumsilui.vercel.app";

function fakeRequest(init: { method?: string; cookie?: string; bearer?: string; path?: string } = {}) {
  const headers = new Headers();
  if (init.bearer) headers.set("authorization", `Bearer ${init.bearer}`);
  return {
    method: init.method ?? "GET",
    headers,
    cookies: {
      get: (name: string) =>
        name === "yca_session" && init.cookie ? { name, value: init.cookie } : undefined,
    },
    nextUrl: new URL(`https://${HOST}${init.path ?? "/api/settings"}`),
    json: async () => ({}),
  } as never;
}

type El = { type?: unknown; props?: Record<string, unknown> & { children?: unknown } };

function findByType(node: unknown, type: unknown): El | null {
  if (!node || typeof node !== "object") return null;
  const el = node as El;
  if (el.type === type) return el;
  const children = el.props?.children;
  if (Array.isArray(children)) {
    for (const child of children) {
      const found = findByType(child, type);
      if (found) return found;
    }
    return null;
  }
  return children ? findByType(children, type) : null;
}

beforeEach(() => {
  support.token = null;
  support.settingsCalls = 0;
});

describe("admin settings page authorization", () => {
  it("renders nothing and reads no settings when unauthenticated", async () => {
    support.token = null;
    expect(await SettingsPage()).toBeNull();
    expect(support.settingsCalls).toBe(0);
  });

  it.each(["tok-food", "tok-reception", "tok-office"])(
    "refuses role %s without calling getSettings or leaking bank values",
    async (token) => {
      support.token = token;
      const page = (await SettingsPage()) as El;
      expect(page.type).toBe(NotPermitted);
      expect(JSON.stringify(page.props)).not.toContain(SECRET_ACCOUNT);
      expect(support.settingsCalls).toBe(0);
    },
  );

  it.each(["tok-super", "tok-editor", "tok-treasurer"])(
    "shows the settings form to authorized role token %s",
    async (token) => {
      support.token = token;
      const page = await SettingsPage();
      const form = findByType(page, SettingsForm);
      expect(form).not.toBeNull();
      expect((form?.props?.initial as { accountNumber?: string })?.accountNumber).toBe(
        SECRET_ACCOUNT,
      );
      expect(support.settingsCalls).toBe(1);
    },
  );
});

describe("settings API authorization", () => {
  it("refuses unauthenticated reads", async () => {
    expect((await GET(fakeRequest())).status).toBe(401);
    expect(support.settingsCalls).toBe(0);
  });

  it.each(["tok-food", "tok-reception", "tok-office"])(
    "refuses unauthorized role %s on cookie and Bearer transports",
    async (token) => {
      expect((await GET(fakeRequest({ cookie: token }))).status).toBe(403);
      expect((await GET(fakeRequest({ bearer: token }))).status).toBe(403);
      expect(support.settingsCalls).toBe(0);
    },
  );

  it.each(["tok-super", "tok-editor", "tok-treasurer"])(
    "allows authorized role %s to read settings",
    async (token) => {
      const res = await GET(fakeRequest({ bearer: token }));
      expect(res.status).toBe(200);
      await expect(res.clone().json()).resolves.toMatchObject({
        data: { settings: { accountNumber: SECRET_ACCOUNT } },
      });
    },
  );

  it("keeps writes super-admin only", async () => {
    expect(
      (await PATCH(fakeRequest({ method: "PATCH", cookie: "tok-editor", path: "/api/settings" })))
        .status,
    ).toBe(403);
    expect(
      (await PATCH(fakeRequest({ method: "PATCH", cookie: "tok-treasurer", path: "/api/settings" })))
        .status,
    ).toBe(403);
  });
});
