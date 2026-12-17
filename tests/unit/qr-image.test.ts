import { describe, expect, it } from "vitest";
import { PNG } from "pngjs";
import jsQR from "jsqr";
import { generateQrPng, generateQrDataUrl } from "@/lib/qr-image";
import { generateOpaqueToken } from "@/lib/annual-meet";

function decodePng(buffer: Buffer): string | null {
  const png = PNG.sync.read(buffer);
  const result = jsQR(Uint8ClampedArray.from(png.data), png.width, png.height);
  return result?.data ?? null;
}

describe("QR image generation (Phase 4B-4 Step 3)", () => {
  it("generates a valid PNG containing only the opaque token", async () => {
    const token = generateOpaqueToken();
    const png = await generateQrPng(token);

    // PNG magic bytes.
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

    // Decoded payload is EXACTLY the token: no IDs, names, sessions, URLs.
    expect(decodePng(png)).toBe(token);
  });

  it("decodes payloads for multiple distinct tokens without cross-talk", async () => {
    const first = generateOpaqueToken();
    const second = generateOpaqueToken();
    expect(decodePng(await generateQrPng(first))).toBe(first);
    expect(decodePng(await generateQrPng(second))).toBe(second);
  });

  it("produces a data URL whose image decodes to the same token", async () => {
    const token = generateOpaqueToken();
    const dataUrl = await generateQrDataUrl(token);
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
    const bytes = Buffer.from(dataUrl.slice("data:image/png;base64,".length), "base64");
    expect(decodePng(bytes)).toBe(token);
  });

  it("does not embed personal or registration information in the payload", async () => {
    const token = generateOpaqueToken();
    const decoded = decodePng(await generateQrPng(token));
    expect(decoded).toBe(token);
    expect(decoded).toMatch(/^yca_qr_[A-Za-z0-9_-]{43}$/);
    expect(decoded).not.toContain(" ");
    expect(decoded).not.toContain("http");
  });
});
