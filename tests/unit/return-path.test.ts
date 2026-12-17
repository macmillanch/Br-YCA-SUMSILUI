import { describe, expect, it, test } from "vitest";

import { safeReturnPath, signInAgainUrl } from "@/lib/auth/return-path";

/**
 * The login screen is the one page that sends a browser somewhere on request, so
 * the address it was given is a promise it has to keep: it returns to a screen
 * in the office area, and to nowhere else. Everything it cannot vouch for falls
 * back to the dashboard, which is always a safe place to be.
 */
describe("safeReturnPath", () => {
  test("an office screen is a place to return to", () => {
    expect(safeReturnPath("/admin/notices/new")).toBe("/admin/notices/new");
    expect(safeReturnPath("/admin/finance/2026-27")).toBe("/admin/finance/2026-27");
    expect(safeReturnPath("/admin/members/649f2c/edit")).toBe("/admin/members/649f2c/edit");
    expect(safeReturnPath("/admin")).toBe("/admin");
  });

  test("an address the query string carries twice is not one we can honour", () => {
    expect(safeReturnPath(["/admin/notices", "/admin"])).toBeNull();
  });

  test("no address is no destination", () => {
    expect(safeReturnPath(undefined)).toBeNull();
    expect(safeReturnPath("")).toBeNull();
  });

  it("refuses to hand a signed-in office-bearer to another site", () => {
    expect(safeReturnPath("https://example.com/admin")).toBeNull();
    expect(safeReturnPath("//example.com/admin")).toBeNull();
    expect(safeReturnPath("/\\example.com/admin")).toBeNull();
    expect(safeReturnPath("javascript:alert(1)")).toBeNull();
  });

  it("keeps a signed-in office-bearer inside the office area", () => {
    expect(safeReturnPath("/notices")).toBeNull();
    expect(safeReturnPath("/admin/../secret")).toBeNull();
    expect(safeReturnPath("/administrator")).toBeNull();
    expect(safeReturnPath("/admin?token=abc")).toBeNull();
  });

  it("carries a path in the office area's own characters, and nothing that needs decoding", () => {
    expect(safeReturnPath("/admin/notices%2Fnew")).toBeNull();
    expect(safeReturnPath("/admin/notices/নোটিশ")).toBeNull();
  });
});

describe("signInAgainUrl", () => {
  test("the screen left behind is the screen come back to", () => {
    expect(signInAgainUrl("/admin/notices/new")).toBe("/login?next=%2Fadmin%2Fnotices%2Fnew");
  });

  test("a screen nobody may return to sends the browser to the plain login page", () => {
    expect(signInAgainUrl("https://example.com")).toBe("/login");
    expect(signInAgainUrl("/notices")).toBe("/login");
  });
});
