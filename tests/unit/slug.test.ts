import { describe, expect, it } from "vitest";
import { SLUG_MAX_LENGTH, isSlug, slugFromTitle, slugTypedByHand } from "@/lib/slug";

describe("slugFromTitle", () => {
  it("turns an English heading into a web address", () => {
    expect(slugFromTitle("Annual General Meeting")).toBe("annual-general-meeting");
  });

  it("replaces punctuation and line ornament with a single hyphen", () => {
    expect(slugFromTitle("Blood-donation camp, 2026!")).toBe("blood-donation-camp-2026");
    expect(slugFromTitle("Road repair — upper lines")).toBe("road-repair-upper-lines");
  });

  it("drops accents rather than mangling them", () => {
    expect(slugFromTitle("Renewal of the résumé list")).toBe("renewal-of-the-resume-list");
  });

  it("trims hyphens from both ends", () => {
    expect(slugFromTitle("  -- notice --  ")).toBe("notice");
  });

  it("never ends on a hyphen left behind by truncation", () => {
    const slug = slugFromTitle("word ".repeat(30).trim());
    expect(slug.length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
    expect(slug.endsWith("-")).toBe(false);
  });

  it("returns nothing for a title with no latin letters, so the form asks", () => {
    expect(slugFromTitle("𑄃𑄩 𑄡𑄴𑄞")).toBe("");
    expect(slugFromTitle("")).toBe("");
  });
});

describe("isSlug", () => {
  it("accepts lowercase words joined by single hyphens", () => {
    expect(isSlug("agm-2026")).toBe(true);
    expect(isSlug("notice")).toBe(true);
  });

  it("rejects what a browser would not treat as one path segment", () => {
    expect(isSlug("AGM-2026")).toBe(false);
    expect(isSlug("agm_2026")).toBe(false);
    expect(isSlug("agm--2026")).toBe(false);
    expect(isSlug("-agm")).toBe(false);
    expect(isSlug("agm/2026")).toBe(false);
    expect(isSlug("")).toBe(false);
  });
});

/**
 * The form decides on every keystroke whether the address is still following the
 * title or has been taken over by hand — so the answer is read out of the two
 * boxes as they stand, which also means an address that came back from the tab
 * keeps the ownership it was given there.
 */
describe("slugTypedByHand", () => {
  it("keeps following the title while the address is still empty", () => {
    expect(slugTypedByHand("", "Annual General Meeting")).toBe(false);
  });

  it("keeps following the title while the address is what the title gives", () => {
    expect(slugTypedByHand("annual-general-meeting", "Annual General Meeting")).toBe(false);
  });

  it("stops following the title once the address says something else", () => {
    expect(slugTypedByHand("agm-2026", "Annual General Meeting")).toBe(true);
  });

  it("is owned by the editor even when the title has not been written yet", () => {
    expect(slugTypedByHand("diya-festival", "")).toBe(true);
  });
});

