import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, uploadRejection } from "@/lib/cloudinary";

/**
 * Upload policy (Phase 4B-3C, owner-approved): the application limit is
 * preserved at exactly 8 MB. It must not drift down to a platform default
 * (e.g. 4.5 MB) or up without a separate explicit decision; the deployment
 * notes record how the platform body cap is handled instead.
 */
describe("upload limit preservation", () => {
  it("the application limit remains exactly 8 MB", () => {
    expect(MAX_UPLOAD_BYTES).toBe(8 * 1024 * 1024);
  });

  it("a file of exactly 8 MB is accepted by the application policy", () => {
    expect(uploadRejection(MAX_UPLOAD_BYTES, "jpeg")).toBeNull();
    expect(uploadRejection(MAX_UPLOAD_BYTES, "png")).toBeNull();
    expect(uploadRejection(MAX_UPLOAD_BYTES, "webp")).toBeNull();
  });

  it("a file one byte over 8 MB is rejected as too large", () => {
    expect(uploadRejection(MAX_UPLOAD_BYTES + 1, "jpeg")).toBe("file_too_large");
  });

  it("small valid images still pass and non-images still fail on type", () => {
    expect(uploadRejection(1024, "jpeg")).toBeNull();
    expect(uploadRejection(1024, null)).toBe("not_an_image");
  });
});
