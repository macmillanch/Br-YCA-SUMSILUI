import { describe, expect, it } from "vitest";

import { csvCell, formatPhone, isRegistrationStatus, registrationsCsv } from "@/lib/registrations";
import {
  normalizeOrgName,
  normalizePhone,
  normalizedPhones,
  REGISTRATION_SCHEMA,
  searchNameOf,
} from "@/lib/validation/registrations";

const valid = {
  orgType: "branch",
  orgName: "Sumsilui Branch",
  delegateName: "Anup Chakma",
  memberCount: "5",
  presidentPhone: "+91 98765 43210",
  gsPhone: "",
  accommodation: "yes",
};

describe("normalizeOrgName", () => {
  it("folds case, width and repeated spaces without shortening the name", () => {
    expect(normalizeOrgName("  Sumsilui   Branch ")).toBe("sumsilui branch");
    expect(normalizeOrgName("Ｓｕｍｓｉｌｕｉ Branch")).toBe("sumsilui branch");
    expect(searchNameOf("Sumsilui Branch YCA")).toBe("sumsilui branch yca");
  });
});

describe("normalizePhone", () => {
  it("accepts the forms people type and keeps ten digits", () => {
    expect(normalizePhone("+91 98765 43210")).toBe("9876543210");
    expect(normalizePhone("098765-43210")).toBe("9876543210");
    expect(normalizePhone("9876543210")).toBe("9876543210");
  });

  it("refuses a number that is not an Indian mobile", () => {
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("5876543210")).toBeNull();
    expect(normalizePhone("98765432101")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });

  it("counts the same number entered twice as one", () => {
    expect(
      normalizedPhones({
        presidentPhone: "+91 98765 43210",
        gsPhone: "9876543210",
      }),
    ).toEqual(["9876543210"]);
  });
});

describe("REGISTRATION_SCHEMA", () => {
  it("accepts a delegation with one office-bearer number", () => {
    const parsed = REGISTRATION_SCHEMA.safeParse(valid);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.memberCount).toBe(5);
      expect(parsed.data).not.toHaveProperty("vpPhone");
    }
  });

  it("refuses a registration with no contact number", () => {
    const parsed = REGISTRATION_SCHEMA.safeParse({
      ...valid,
      presidentPhone: "",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.message).toMatch(/at least one/i);
    }
  });

  it("refuses a malformed number and says which field", () => {
    const parsed = REGISTRATION_SCHEMA.safeParse({
      ...valid,
      gsPhone: "12345",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const issue = parsed.error.issues.find((entry) => entry.path[0] === "gsPhone");
      expect(issue?.message).toMatch(/10-digit/i);
    }
  });

  it("refuses the same number for two office-bearers", () => {
    const parsed = REGISTRATION_SCHEMA.safeParse({
      ...valid,
      gsPhone: "098765 43210",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((entry) => /already entered/i.test(entry.message))).toBe(
        true,
      );
    }
  });

  it("refuses a delegation of nobody", () => {
    expect(REGISTRATION_SCHEMA.safeParse({ ...valid, memberCount: "0" }).success).toBe(false);
  });
});

describe("the register's spreadsheet", () => {
  it("quotes only a cell that would otherwise break the row", () => {
    expect(csvCell("Sumsilui Branch")).toBe("Sumsilui Branch");
    expect(csvCell('A "quoted", name')).toBe('"A ""quoted"", name"');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
  });

  it("writes a header and one row per delegation", () => {
    const csv = registrationsCsv([
      {
        id: "649f2c000000000000000001",
        orgType: "branch",
        orgName: "Sumsilui Branch",
        delegateName: "Anup Chakma",
        memberCount: 5,
        presidentPhone: "9876543210",
        gsPhone: "",
        accommodation: "yes",
        status: "pending",
        createdAt: "2026-10-12T10:00:00.000Z",
        updatedAt: "2026-10-12T10:00:00.000Z",
      },
    ]);

    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("Branch or zone");
    expect(lines[1]).toContain("Sumsilui Branch");
    expect(lines[1]).toContain("98765 43210");
    expect(lines[1]).toContain("pending");
  });

  it("reads a phone the way the office writes it", () => {
    expect(formatPhone("9876543210")).toBe("98765 43210");
    expect(formatPhone("")).toBe("");
  });

  it("accepts only the statuses the register knows", () => {
    expect(isRegistrationStatus("confirmed")).toBe(true);
    expect(isRegistrationStatus("pending")).toBe(true);
    expect(isRegistrationStatus("cancelled")).toBe(false);
    expect(isRegistrationStatus(null)).toBe(false);
  });
});
