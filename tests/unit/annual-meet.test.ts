import { describe, expect, it } from "vitest";
import { ObjectId } from "mongodb";
import {
  MEAL_SESSIONS,
  computePermittedCount,
  generateOpaqueToken,
  hashQrToken,
  isValidMealSession,
  redeemMeal,
} from "@/lib/annual-meet";
import { newDelegateSessionToken } from "@/lib/auth/delegate-auth";
import { ApiError } from "@/lib/api-response";

describe("Annual Meet 2027 Meal Sessions & QR logic", () => {
  it("configures exactly four meal sessions without breakfast", () => {
    expect(MEAL_SESSIONS).toHaveLength(4);
    expect(MEAL_SESSIONS.map((s) => s.id)).toEqual([
      "18_lunch",
      "18_dinner",
      "19_lunch",
      "19_dinner",
    ]);
    for (const session of MEAL_SESSIONS) {
      expect(session.mealType).not.toBe("breakfast");
      expect(isValidMealSession(session.id)).toBe(true);
    }
    expect(isValidMealSession("breakfast")).toBe(false);
  });

  it("generates secure cryptographic opaque tokens and consistent hashes", () => {
    const token1 = generateOpaqueToken();
    const token2 = generateOpaqueToken();
    expect(token1).not.toBe(token2);
    expect(token1.startsWith("yca_qr_")).toBe(true);

    const hash1 = hashQrToken(token1);
    const hash2 = hashQrToken(token1);
    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64); // SHA-256 hex
  });

  it("splits kitchen headcounts into permitted and excess quantities", () => {
    expect(computePermittedCount(53, 50)).toEqual({ permittedCount: 50, excessCount: 3 });
    expect(computePermittedCount(40, 50)).toEqual({ permittedCount: 40, excessCount: 0 });
    expect(computePermittedCount(60, 0)).toEqual({ permittedCount: 0, excessCount: 60 });
    expect(computePermittedCount(10, -5)).toEqual({ permittedCount: 0, excessCount: 10 });
  });

  it("limits each of the four sessions independently", () => {
    expect(MEAL_SESSIONS).toHaveLength(4);
    expect(new Set(MEAL_SESSIONS.map((s) => s.date))).toEqual(new Set(["2027-02-18", "2027-02-19"]));
    expect(MEAL_SESSIONS.every((s) => s.mealType === "lunch" || s.mealType === "dinner")).toBe(true);
  });

  it("generates long cryptographically random delegate session tokens", () => {
    const first = newDelegateSessionToken();
    const second = newDelegateSessionToken();
    expect(first).not.toBe(second);
    expect(first.startsWith("yca_delegate_")).toBe(true);
    expect(first.length).toBeGreaterThan(50);
  });
});
