import { describe, expect, it } from "vitest";
import { buildQrCardShareText } from "@/lib/qr-share";

describe("WhatsApp QR share text (Phase 4B-4 Step 3)", () => {
  it("contains group name, counts and labelled contacts — never a token or ID", () => {
    const text = buildQrCardShareText({
      orgName: "Sumsilui Branch",
      memberCount: 42,
      groupPresidentPhone: "+919876543210",
      groupGeneralSecretaryPhone: "+919123456780",
      officialPresidentName: "Central President",
      officialPresidentPhone: "+919000000001",
      officialGeneralSecretaryName: "Central GS",
      officialGeneralSecretaryPhone: "+919000000002",
    });

    expect(text).toContain("Sumsilui Branch");
    expect(text).toContain("42");
    expect(text).toContain("Group President");
    expect(text).toContain("+919876543210");
    expect(text).toContain("Group General Secretary");
    expect(text).toContain("+919123456780");
    expect(text).toContain("Official YCA central contacts");
    expect(text).toContain("Central President");
    expect(text).toContain("+919000000001");
    expect(text).toContain("+919000000002");

    // The builder has no credential/ID inputs; pin the privacy contract.
    expect(text).not.toContain("yca_qr_");
    expect(text).not.toMatch(/[0-9a-f]{24}/); // no ObjectId-shaped identifier
    expect(text).not.toContain("wa.me");
    expect(text).not.toContain("http");
  });

  it("omits contact lines that have no data instead of inventing values", () => {
    const text = buildQrCardShareText({
      orgName: "Quiet Branch",
      memberCount: 3,
      groupPresidentPhone: "",
      groupGeneralSecretaryPhone: null,
      officialPresidentName: "",
      officialPresidentPhone: "",
      officialGeneralSecretaryName: null,
      officialGeneralSecretaryPhone: null,
    });
    expect(text).toContain("Quiet Branch");
    expect(text).not.toContain("Group contacts");
    expect(text).not.toContain("Official YCA central contacts");
    expect(text).not.toContain("Not provided");
  });

  it("instructs sharing the QR image itself rather than a link credential", () => {
    const text = buildQrCardShareText({ orgName: "X Branch", memberCount: 1 });
    expect(text).toContain("18 February");
    expect(text).toContain("19 February");
    expect(text.toLowerCase()).toContain("qr");
  });
});
