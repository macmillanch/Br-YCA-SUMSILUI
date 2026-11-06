import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const header = readFileSync("src/components/site/SiteHeader.tsx", "utf8");
const nav = readFileSync("src/components/site/SiteNav.tsx", "utf8");
const footer = readFileSync("src/components/site/SiteFooter.tsx", "utf8");
const layout = readFileSync("src/app/layout.tsx", "utf8");

/**
 * The chrome is what every Stitch screen shares, so these guard the four
 * things that stop a re-skin from being a re-skin: the real seal rather than a
 * placeholder, real routes rather than the mock-up's dead links, the fixed
 * masthead's offset, and the accessibility behaviour the pages depend on.
 */
describe("site chrome", () => {
  it("uses the association's own seal in header and footer", () => {
    expect(header).toContain('src="/yca.jpg"');
    expect(footer).toContain('src="/yca.jpg"');
    // Stitch drew a generic avatar in the masthead; that is a defect, not a
    // design decision, and must not survive into the site.
    expect(header).not.toContain("lh3.googleusercontent.com");
    expect(footer).not.toContain("lh3.googleusercontent.com");
  });

  it("links only to routes the repository serves", () => {
    for (const source of [header, nav, footer]) {
      expect(source).not.toContain('href="#"');
    }
    expect(header).toContain('href="/admin"');
    expect(header).toContain('href="/donate"');
  });

  it("is the two-band institutional masthead Stitch drew", () => {
    expect(header).toContain("fixed top-0 left-0 z-50");
    expect(header).toContain("h-8"); // the label strip
    expect(header).toContain("h-20"); // the nav bar
    expect(header).toContain("<SiteNav links={PUBLIC_NAV} />");
  });

  /**
   * A fixed masthead covers 112px of every page; the page has to start below
   * it or the first heading hides under the bar.
   */
  it("offsets the page for the fixed masthead", () => {
    expect(layout).toContain('id="main"');
    expect(layout).toContain("pt-28");
  });

  it("keeps the navigation's accessibility behaviour", () => {
    expect(nav).toContain('aria-label="Main"');
    expect(nav).toContain("aria-current");
    expect(nav).toContain('aria-controls="site-navigation"');
    expect(nav).toContain('role="dialog"');
    expect(nav).toContain('aria-modal="true"');
    expect(nav).toContain('event.key === "Escape"');
    expect(nav).toContain("FOCUSABLE");
    expect(nav).toContain("previous.focus()");
  });

  /**
   * The footer's two failure sentences are different claims and e2e tests read
   * them: an unpublished phone is not the same as an unreachable database.
   */
  it("keeps the honest empty and unavailable states", () => {
    expect(footer).toContain("Contact details not published yet.");
    expect(footer).toContain("Details are temporarily unavailable — please try again.");
    expect(footer).toContain("catch (error)");
  });

  it("keeps the maker credit the branch asked to preserve", () => {
    expect(footer).toContain("M3 and");
    expect(footer).toContain("Antity");
  });

  it("groups footer links from one source of truth", () => {
    expect(footer).toContain("FOOTER_GROUPS");
    expect(footer).toContain("PUBLIC_NAV");
  });
});
