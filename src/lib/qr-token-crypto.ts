import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * At-rest encryption for QR bearer tokens (Phase 4B-4 Step 3).
 *
 * The credential of record stays the SHA-256 hash (verification never
 * decrypts). The token itself is additionally stored AES-256-GCM
 * encrypted — never raw — solely so an authorized reprint/download of
 * the *same* credential's QR image is possible without reissuing.
 * The key is read from the server-only QR_TOKEN_ENCRYPTION_KEY env var
 * (base64, 32 bytes) at call time; when it is unset or malformed,
 * encryption is disabled (encrypt returns null, decrypt returns null)
 * and issuance/retrieval degrade to the previous hash-only behaviour.
 */
export type EncryptedQrToken = {
  iv: string;
  tag: string;
  data: string;
};

function encryptionKey(): Buffer | null {
  const raw = process.env.QR_TOKEN_ENCRYPTION_KEY;
  if (!raw) return null;
  try {
    const key = Buffer.from(raw, "base64");
    return key.length === 32 ? key : null;
  } catch {
    return null;
  }
}

export function isQrTokenEncryptionConfigured(): boolean {
  return encryptionKey() !== null;
}

/** Generate a fresh base64 key for QR_TOKEN_ENCRYPTION_KEY (ops use). */
export function generateQrTokenEncryptionKey(): string {
  return randomBytes(32).toString("base64");
}

export function encryptQrToken(token: string): EncryptedQrToken | null {
  const key = encryptionKey();
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return {
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64"),
  };
}

export function decryptQrToken(enc: EncryptedQrToken | null | undefined): string | null {
  const key = encryptionKey();
  if (!key || !enc) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(enc.iv, "base64"));
    decipher.setAuthTag(Buffer.from(enc.tag, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(enc.data, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}
