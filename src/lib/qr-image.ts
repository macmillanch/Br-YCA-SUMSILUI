import QRCode from "qrcode";

/**
 * QR image rendering for Annual Meet group credentials (Phase 4B-4
 * Step 3). The payload is exactly the opaque credential token string
 * — nothing else — so the existing Food Scanner (which submits the
 * raw scanned text as the token) needs no change. Error-correction
 * level M and a generous pixel size keep the code scannable by
 * Android cameras from a printed card.
 */
const PNG_OPTIONS = {
  type: "png" as const,
  errorCorrectionLevel: "M" as const,
  margin: 2,
};

export async function generateQrPng(token: string): Promise<Buffer> {
  return QRCode.toBuffer(token, { ...PNG_OPTIONS, width: 1024 });
}

export async function generateQrDataUrl(token: string): Promise<string> {
  return QRCode.toDataURL(token, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 640,
    type: "image/png",
  });
}
