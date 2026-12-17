import { afterEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import {
  decryptQrToken,
  encryptQrToken,
  generateQrTokenEncryptionKey,
  isQrTokenEncryptionConfigured,
} from "@/lib/qr-token-crypto";

const keyA = randomBytes(32).toString("base64");
const keyB = randomBytes(32).toString("base64");
const original = process.env.QR_TOKEN_ENCRYPTION_KEY;

afterEach(() => {
  if (original === undefined) delete process.env.QR_TOKEN_ENCRYPTION_KEY;
  else process.env.QR_TOKEN_ENCRYPTION_KEY = original;
});

describe("QR token at-rest encryption (Phase 4B-4 Step 3)", () => {
  it("round-trips a token when a 32-byte key is configured", () => {
    process.env.QR_TOKEN_ENCRYPTION_KEY = keyA;
    expect(isQrTokenEncryptionConfigured()).toBe(true);
    const token = "yca_qr_test-token-value";
    const enc = encryptQrToken(token);
    expect(enc).not.toBeNull();
    expect(enc!.data).not.toContain(token);
    expect(decryptQrToken(enc)).toBe(token);
  });

  it("fails closed (null) when no key is configured", () => {
    delete process.env.QR_TOKEN_ENCRYPTION_KEY;
    expect(isQrTokenEncryptionConfigured()).toBe(false);
    expect(encryptQrToken("yca_qr_x")).toBeNull();
    expect(decryptQrToken({ iv: "AA", tag: "AA", data: "AA" })).toBeNull();
  });

  it("fails closed on a malformed (wrong-length) key", () => {
    process.env.QR_TOKEN_ENCRYPTION_KEY = Buffer.alloc(8).toString("base64");
    expect(isQrTokenEncryptionConfigured()).toBe(false);
    expect(encryptQrToken("yca_qr_x")).toBeNull();
  });

  it("returns null when decrypting with the wrong key", () => {
    process.env.QR_TOKEN_ENCRYPTION_KEY = keyA;
    const enc = encryptQrToken("yca_qr_secret");
    process.env.QR_TOKEN_ENCRYPTION_KEY = keyB;
    expect(decryptQrToken(enc)).toBeNull();
  });

  it("returns null on tampered ciphertext", () => {
    process.env.QR_TOKEN_ENCRYPTION_KEY = keyA;
    const enc = encryptQrToken("yca_qr_secret")!;
    const tampered = { ...enc, data: Buffer.from("tampered-bytes").toString("base64") };
    expect(decryptQrToken(tampered)).toBeNull();
  });

  it("generates distinct IVs per encryption of the same token", () => {
    process.env.QR_TOKEN_ENCRYPTION_KEY = keyA;
    const a = encryptQrToken("yca_qr_same");
    const b = encryptQrToken("yca_qr_same");
    expect(a).not.toEqual(b);
    expect(decryptQrToken(a)).toBe("yca_qr_same");
    expect(decryptQrToken(b)).toBe("yca_qr_same");
  });

  it("key generator emits a usable 32-byte base64 key", () => {
    const generated = generateQrTokenEncryptionKey();
    expect(Buffer.from(generated, "base64")).toHaveLength(32);
    process.env.QR_TOKEN_ENCRYPTION_KEY = generated;
    const enc = encryptQrToken("yca_qr_roundtrip");
    expect(decryptQrToken(enc)).toBe("yca_qr_roundtrip");
  });
});
