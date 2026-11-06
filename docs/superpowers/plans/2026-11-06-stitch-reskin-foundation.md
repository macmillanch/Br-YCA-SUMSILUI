# Stitch Re-Skin — Plan 1: Design Foundation & Chrome Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the site-wide design foundation (colour tokens, fonts, base surfaces) and the shared chrome (header, nav, footer, state components) so every page inherits the Stitch Institutional design — faithfully reproducing Stitch layout/structure, using the exact Option B official palette, and the real `yca.jpg` logo.

**Architecture:** This is a **visual re-skin only**. Stitch is the layout/visual authority; the repository stays the functional authority (routes, data, APIs, DB, behaviour). Tailwind v4 tokens in `globals.css` are the single source of colour/type; the `scaffold.test.ts` contract is updated **in the same commit** as the values it guards. Chrome components are restyled in place; their props, a11y (skip link, focus trap, `aria-current`, `id="main"`), and data loading are preserved unchanged.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4 (`@theme` + `@utility`), Vitest (unit), Playwright (e2e), `next/font/google` (self-hosted at build).

**Spec:** `docs/superpowers/specs/2026-11-06-stitch-optionB-reskin-design.md`
**Checkpoints:** git tag `pre-reskin-checkpoint` (commit `50b6630`).

**Related plans (separate, later):** Plan 2 public content pages · Plan 3 admin pages · Plan 4 finance/registrations · Plan 5 generate + import genuinely-missing Stitch screens.

## Global Constraints (every task obeys these)

- **Palette is exactly Option B — verbatim, no substitutes:** `#00923F` brand green, `#043D25` forest deep, `#075C35` forest, `#DA251C` brand red, `#1F1A17` ink, `#FAFAF7` canvas, `#FFFFFF` surface, `#E3E6E1` border, `#69736B` muted.
- **Contrast rules (measured):** white on `#00923F` = 4.05 (UI/large only) → filled buttons use `#043D25`/`#075C35` (AAA); green body text/links use `#075C35` (AAA), not `#00923F`; `#00923F` reserved for accents/large headings/indicators; red `#DA251C` (4.93 AA) for alerts; decorative hairline `#E3E6E1` (1.26) is not a control border — controls use `--color-border-strong`.
- **Logo:** the real `/yca.jpg` insignia in header and footer; never a generic avatar/icon; never redraw/recolour/distort.
- **Layout faithfulness:** reproduce Stitch's structure (utility strip + hairline nav; deep-forest grouped footer; flat editorial canvas; card/table/badge patterns). Do **not** invent an alternative layout, and do **not** drop existing page sections.
- **Functionality frozen:** no route, API, DB, business-logic, or content changes. Preserve "Not published yet" honesty and empty≠unavailable.
- **Fonts:** Playfair Display (display), Plus Jakarta Sans (body/UI), Inter (labels/tables) — self-hosted via `next/font/google` (no runtime `fonts.googleapis.com`).
- **Container:** keep `container-page` `max-width:1200px`.
- **Per-task gate:** `npm run typecheck` and `npm test` green before commit; commit each task. No deploy.

## Route → Stitch screen map & shared components (recon)

| Repo route | Stitch screen (id) | Shared chrome used |
|---|---|---|
| `/` page | Home `e373f744…` | Header/Footer/Nav/Hero/cards |
| `/about` | (generate in Plan 5) | Header/Footer/Nav |
| `/executive-members`,`/[slug]` | Executive Committee `bbe5a338…` | MemberCard |
| `/members` | Member Directory `47b5f9c3…` | table |
| `/notices`,`/[slug]`,`/press-releases` | Notices `0916ca48…` / Notice Details `1acbed16…` | NoticeCard/NoticeBody |
| `/works`,`/[slug]` | Works `6170c3bd…` / Project Details `a17e6a23…` | ProjectCard |
| `/gallery` | (Plan 5) | GalleryStrip/PhotoViewer |
| `/finance`,`/[year]` | Finance `0d780d3c…` | FinanceSummary/BarChart |
| `/donate`,`/annual-meet-2027*` | Contribute `16832940…` / Registration `58463d80…` | forms |
| `/admin/*` | (Plan 3/4) | admin chrome |

**Affected shared components (this plan):** `globals.css`, `layout.tsx`, `tests/unit/scaffold.test.ts`, `SiteHeader.tsx`, `SiteNav.tsx`, `SiteFooter.tsx`, `EmptyState.tsx` (PageHeader/SectionUnavailable), `Hero.tsx`.
**Conflicts to flag (do not silently resolve):** (1) footer currently credits "M3 and NABIN Antity" — kept unless you say to remove. (2) Pages mix custom tokens with default Tailwind greens (`green-950/800/400/300`) — normalised in Plan 2–4 sweep, not this plan.

---

### Task 1: Option B colour tokens + flat editorial base surfaces

**Files:**
- Modify: `src/app/globals.css`
- Test: `tests/unit/scaffold.test.ts` (update expected values in the same commit)

**Interfaces:**
- Produces CSS variables consumed site-wide: `--color-brand #00923F`, `--color-forest-deep #043D25`, `--color-forest #075C35`, `--color-brand-red #DA251C`, `--color-ink #1F1A17`, `--color-canvas #FAFAF7`, `--color-surface #FFFFFF`, `--color-border #E3E6E1`, `--color-muted #69736B`, `--color-border-strong #C7CFC8`. Existing names `green-900/700/500/100`, `ink`, `ink-muted`, `line`, `paper`, `paper-alt` are **retained** and re-pointed so current classes keep working.

- [ ] **Step 1: Update the token contract test to Option B (fails first)**

In `tests/unit/scaffold.test.ts`, replace the colour map with:
```ts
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
```

- [ ] **Step 2: Run it, confirm FAIL** — `npm test -- scaffold` → expect FAIL (values still old).

- [ ] **Step 3: Rewrite `globals.css` `@theme` + base to Option B, flat**

```css
@theme {
  --color-green-900: #043D25; --color-green-700: #075C35;
  --color-green-500: #00923F; --color-green-100: #EEF6F0;
  --color-red-700: #DA251C;  --color-red-100: #FBE4E2;
  --color-ink: #1F1A17; --color-ink-muted: #69736B;
  --color-paper: #FFFFFF; --color-paper-alt: #FAFAF7; --color-line: #E3E6E1;
  --color-canvas: #FAFAF7; --color-surface: #FFFFFF; --color-border: #E3E6E1;
  --color-border-strong: #C7CFC8;
  --font-display: var(--font-playfair), ui-serif, Georgia, serif;
  --font-sans: var(--font-jakarta), ui-sans-serif, system-ui, sans-serif;
}
```
Replace the `html{ background-image: radial-gradient... }` block with `html{ background-color: var(--color-canvas); }` and delete `body{ backdrop-filter }`. Retire the `@utility glass` (remove it; callers replaced in Task 3–5). Keep `@utility container-page` (1200px) unchanged. Focus: `:focus-visible{ outline:2px solid var(--color-forest); outline-offset:2px; }`.

- [ ] **Step 4: Run scaffold test, confirm PASS** — `npm test -- scaffold`.

- [ ] **Step 5: Commit** — `git add src/app/globals.css tests/unit/scaffold.test.ts && git commit -m "feat(reskin): Option B colour tokens + flat editorial canvas"`.

---

### Task 2: Institutional fonts (Playfair / Plus Jakarta Sans / Inter)

**Files:** Modify `src/app/layout.tsx`; Test `tests/unit/scaffold.test.ts`.

- [ ] **Step 1:** In `scaffold.test.ts` root-layout test, change to assert `Playfair_Display`, `Plus_Jakarta_Sans`, `Inter` present and still `not.toContain("fonts.googleapis.com")`.
- [ ] **Step 2:** `npm test -- scaffold` → FAIL.
- [ ] **Step 3:** Replace `Fraunces, Public_Sans` import/instances in `layout.tsx` with `Playfair_Display` (var `--font-playfair`), `Plus_Jakarta_Sans` (var `--font-jakarta`), `Inter` (var `--font-inter`); add all three `.variable` to `<html className=...>`.
- [ ] **Step 4:** `npm test -- scaffold` → PASS.
- [ ] **Step 5:** `git add src/app/layout.tsx tests/unit/scaffold.test.ts && git commit -m "feat(reskin): Playfair/Plus Jakarta Sans/Inter, self-hosted"`.

---

### Task 3: SiteHeader — Stitch utility strip + hairline nav + real logo

**Files:** Modify `src/components/site/SiteHeader.tsx`. Test: create `tests/unit/site-header.test.tsx`.

- [ ] **Step 1: Failing render test**
```tsx
import { render } from "@testing-library/react"; // or reuse existing pattern
import { SiteHeader } from "@/components/site/SiteHeader";
it("uses the real logo and institutional nav", () => {
  const { container } = render(<SiteHeader />);
  expect(container.querySelector('img[src="/yca.jpg"]')).toBeTruthy();
  expect(container.querySelector("header")).toBeTruthy();
});
```
- [ ] **Step 2:** `npm test -- site-header` → FAIL (if structure not yet matching).
- [ ] **Step 3:** Restyle header to Stitch: a top utility strip (bg `--color-forest-deep`, `--font-` Inter label-caps: motto/branch/estd + admin sign-in) above a white nav bar with 1px bottom `--color-border`, real `/yca.jpg` at 52px (`object-cover`, no distortion) + wordmark, then existing `<SiteNav/>`. Keep the `next/image` logo and the real `PUBLIC_NAV`; no placeholder links.
- [ ] **Step 4:** `npm test -- site-header` → PASS.
- [ ] **Step 5:** `git commit -m "feat(reskin): institutional SiteHeader (utility strip + nav + real logo)"`.

---

### Task 4: SiteNav — institutional styling, behaviour unchanged

**Files:** Modify `src/components/site/SiteNav.tsx`. Test: existing `tests/e2e/admin-nav.spec.ts` (run as gate), plus no selector changes.
- [ ] **Step 1:** Adjust class strings only: links `text-forest hover:text-forest-deep`, active `text-brand underline decoration-2` (large enough to pass contrast; active indicator allowed as accent). Menu panel bg `--color-canvas` (was translucent paper). Keep `usePathname`, `isActive`, `aria-current`, focus trap, Escape handling **byte-identical in logic**.
- [ ] **Step 2:** `npm run typecheck` → PASS.
- [ ] **Step 3:** `npm test` → PASS.
- [ ] **Step 4:** `git commit -m "style(reskin): institutional SiteNav colours, behaviour intact"`.

---

### Task 5: SiteFooter — deep-forest grouped Stitch footer, data-driven

**Files:** Modify `src/components/site/SiteFooter.tsx`.
- [ ] **Step 1:** Restyle to Stitch footer: bg `--color-forest-deep`, `container-page`, grouped columns (identity+logo, Sections=PUBLIC_NAV, Transparency, Conferences/Contact) as in the retrieved markup. Keep `loadSettings()` failure path → "temporarily unavailable" and the "not published yet" branch intact. Keep the `/yca.jpg` mark in the identity block. Preserve the existing "M3 and NABIN Antity" credit line verbatim (do not remove).
- [ ] **Step 2:** Remove any `bg-green-950`/`green-800` blur-gradient decoration → flat `--color-forest-deep`.
- [ ] **Step 3:** `npm run typecheck && npm test` → PASS.
- [ ] **Step 4:** `git commit -m "feat(reskin): institutional SiteFooter, settings-driven contact preserved"`.

---

### Task 6: Base state components — EmptyState / PageHeader / SectionUnavailable / Hero

**Files:** Modify `src/components/site/EmptyState.tsx`, `src/components/site/Hero.tsx`.
- [ ] **Step 1:** Restyle `PageHeader` (Playfair eyebrow/title, muted description, hairline rule), `EmptyState`/`SectionUnavailable` (card surface, dashed `--color-border`, muted copy — keep exact copy strings that e2e asserts), `Hero` to institutional framing. No copy/behaviour changes.
- [ ] **Step 2:** `npm run typecheck && npm test && npm run build` → PASS.
- [ ] **Step 3:** Targeted e2e: `npx playwright test notices.spec.ts members-directory.spec.ts` → PASS.
- [ ] **Step 4:** `git commit -m "style(reskin): institutional state components and hero"`.

---

### Task 7: Foundation verification gate (whole-site smoke)

- [ ] **Step 1:** `npm run typecheck` → clean.
- [ ] **Step 2:** `npm test` → all unit green.
- [ ] **Step 3:** `npm run build` → success.
- [ ] **Step 4:** Start dev, open `/` and `/admin` in Chrome, screenshot; compare header/footer/nav/hero against Stitch Home `e373f744…`; list deviations.
- [ ] **Step 5:** `npm run test:e2e` → green (selectors unchanged by design).
- [ ] **Step 6:** Report; commit any residual fixes. Do **not** proceed to Plan 2 until approved.

## Self-Review
- **Spec coverage:** §2 palette→Task1; §3 fonts→Task2; §4 surfaces/buttons→Task1+chrome; §5 chrome→Tasks3–5; §6 a11y→Global Constraints + Task1 focus; staged plan §7 stage1→this plan. Public/admin/content pages are explicitly deferred to Plans 2–5 (documented). ✔
- **Placeholders:** none; each code step has real values. ✔
- **Type/naming consistency:** token names (`--color-brand/forest/forest-deep/ink/canvas/surface/border/muted/border-strong`) reused identically across tasks; component paths verbatim. ✔
