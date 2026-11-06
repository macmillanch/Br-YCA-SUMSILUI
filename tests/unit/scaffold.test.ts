import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");
const layout = readFileSync("src/app/layout.tsx", "utf8");

describe("design tokens", () => {
  it("defines every colour from the spec", () => {
    for (const [token, value] of Object.entries({
      "--color-green-900": "#013f23",
      "--color-green-700": "#047857",
      "--color-green-500": "#10b981",
      "--color-green-100": "#d1fae5",
      "--color-red-700": "#e11d48",
      "--color-red-100": "#ffe4e6",
      "--color-ink": "#0f172a",
      "--color-ink-muted": "#64748b",
      "--color-paper": "rgba(255, 255, 255, 0.75)",
      "--color-paper-alt": "rgba(248, 250, 252, 0.55)",
      "--color-line": "rgba(226, 232, 240, 0.8)",
    })) {
      expect(css).toContain(`${token}: ${value};`);
    }
  });

  it("exposes display and body fonts as CSS variables", () => {
    expect(css).toContain("--font-display");
    expect(css).toContain("--font-sans");
  });

  it("caps content at 1200px", () => {
    expect(css).toContain("max-width: 1200px");
  });
});

describe("root layout", () => {
  it("self-hosts Fraunces and Public Sans instead of requesting Google Fonts at runtime", () => {
    expect(layout).toContain("next/font/google");
    expect(layout).toContain("Fraunces");
    expect(layout).toContain("Public_Sans");
    expect(layout).not.toContain("fonts.googleapis.com");
  });

  it("offers a skip link and one main landmark", () => {
    expect(layout).toContain("Skip to content");
    expect(layout).toContain('id="main"');
  });
});
