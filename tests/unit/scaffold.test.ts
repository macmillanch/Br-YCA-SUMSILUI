import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");
const layout = readFileSync("src/app/layout.tsx", "utf8");

describe("design tokens", () => {
  it("defines every colour from the spec", () => {
    for (const [token, value] of Object.entries({
      "--color-green-900": "#043D25",
      "--color-green-700": "#075C35",
      "--color-green-500": "#00923F",
      "--color-green-100": "#EEF6F0",
      "--color-red-700": "#DA251C",
      "--color-red-100": "#FBE4E2",
      "--color-ink": "#1F1A17",
      "--color-ink-muted": "#69736B",
      "--color-paper": "#FFFFFF",
      "--color-paper-alt": "#FAFAF7",
      "--color-line": "#E3E6E1",
    })) {
      expect(css).toContain(`${token}: ${value};`);
    }
  });

  /**
   * The nine Option B colours, spelled the way Stitch's design system refers to
   * them. A page may say `bg-primary` or `bg-green-900`; both have to land on
   * the same official green, or a screen stops matching its Stitch design.
   */
  it("names the official palette by its Stitch roles", () => {
    for (const [token, value] of Object.entries({
      "--color-brand": "#00923F",
      "--color-forest-deep": "#043D25",
      "--color-forest": "#075C35",
      "--color-brand-red": "#DA251C",
      "--color-ink": "#1F1A17",
      "--color-canvas": "#FAFAF7",
      "--color-surface": "#FFFFFF",
      "--color-border": "#E3E6E1",
      "--color-muted": "#69736B",
    })) {
      expect(css).toContain(`${token}: ${value};`);
    }
  });

  /**
   * Stitch composes its screens from role tokens, not raw hexes. Porting a
   * screen means these resolve, so `bg-surface-container-low` and
   * `text-on-primary-container` are real classes rather than silent no-ops.
   */
  it("carries the Stitch surface and ink roles", () => {
    for (const token of [
      "--color-primary",
      "--color-primary-container",
      "--color-on-primary",
      "--color-on-primary-container",
      "--color-secondary",
      "--color-secondary-fixed",
      "--color-background",
      "--color-on-background",
      "--color-on-surface",
      "--color-on-surface-variant",
      "--color-surface-container-lowest",
      "--color-surface-container-low",
      "--color-outline-variant",
      "--color-border-strong",
      "--color-error",
    ]) {
      expect(css).toContain(`${token}:`);
    }
  });

  it("carries the Stitch spacing scale", () => {
    for (const [token, value] of Object.entries({
      "--spacing-space-xs": "0.25rem",
      "--spacing-space-sm": "0.5rem",
      "--spacing-space-md": "1rem",
      "--spacing-space-lg": "1.5rem",
      "--spacing-space-xl": "2.5rem",
      "--spacing-space-2xl": "4rem",
      "--spacing-space-3xl": "6rem",
      "--spacing-gutter": "1.5rem",
    })) {
      expect(css).toContain(`${token}: ${value};`);
    }
  });

  /**
   * Stitch sizes text by editorial role. Without these the type hierarchy
   * collapses into generic Tailwind sizes — similar colours, wrong design.
   */
  it("carries the Stitch editorial type scale", () => {
    for (const token of [
      "--text-display-hero",
      "--text-headline-lg",
      "--text-headline-md",
      "--text-headline-sm",
      "--text-title-editorial",
      "--text-body-lg",
      "--text-body-md",
      "--text-body-sm",
      "--text-label-caps",
      "--text-label-table",
      "--text-data-mono",
    ]) {
      expect(css).toContain(`${token}:`);
    }
    expect(css).toContain("--font-display-hero:");
    expect(css).toContain("--font-body-md:");
    expect(css).toContain("--font-label-caps:");
  });

  it("exposes display and body fonts as CSS variables", () => {
    expect(css).toContain("--font-display");
    expect(css).toContain("--font-sans");
  });

  it("caps content at 1200px", () => {
    expect(css).toContain("max-width: 1200px");
  });

  /**
   * The Stitch canvas is a flat warm white. A translucent glass surface over a
   * radial gradient is the design this re-skin replaces.
   */
  it("is a flat editorial canvas, not glass", () => {
    expect(css).not.toContain("backdrop-filter");
    expect(css).not.toContain("radial-gradient");
    expect(css).not.toContain("@utility glass");
    expect(css).toContain("background-color: var(--color-canvas)");
  });

  it("focuses with the institutional green", () => {
    expect(css).toContain("outline: 2px solid var(--color-forest)");
  });
});

describe("root layout", () => {
  /**
   * Stitch sets its headings in Playfair Display, its prose in Plus Jakarta
   * Sans and its labels and figures in Inter. `next/font` fetches them at
   * build time, so the site ships the faces rather than asking Google at
   * runtime for a visitor in Lunglei.
   */
  it("self-hosts the Stitch typefaces instead of requesting Google Fonts at runtime", () => {
    expect(layout).toContain("next/font/google");
    expect(layout).toContain("Playfair_Display");
    expect(layout).toContain("Plus_Jakarta_Sans");
    expect(layout).toContain("Inter");
    expect(layout).not.toContain("Fraunces");
    expect(layout).not.toContain("Public_Sans");
    expect(layout).not.toContain("fonts.googleapis.com");
  });

  it("hands all three faces to the token layer", () => {
    for (const variable of ["--font-playfair", "--font-jakarta", "--font-inter"]) {
      expect(layout).toContain(variable);
    }
  });

  it("offers a skip link and one main landmark", () => {
    expect(layout).toContain("Skip to content");
    expect(layout).toContain('id="main"');
  });
});
