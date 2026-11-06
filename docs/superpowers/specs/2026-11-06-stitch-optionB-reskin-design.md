# Stitch Option B Re-Skin — Design Specification

**Project:** Br. YCA Sumsilui (Young Chakma Association, Sumsilui Branch, Mizoram)
**Date:** 2026-11-06
**Status:** DRAFT — awaiting explicit approval (spec + visual previews) before implementation
**Git checkpoint:** commit `50b6630`, tag `pre-reskin-checkpoint`

## 1. Intent and authority split

Restyle the **entire existing website** (public + admin) to the Google Stitch
"Institutional Heritage & Civic Dignity" design system so the live site matches the
approved Stitch designs, without changing how the site works.

- **Stitch is the visual design authority** — colour, typography, spacing, surfaces,
  chrome layout, component styling.
- **The repository is the functional source of truth** — routes, pages, data, APIs,
  database models, business logic, accessibility behaviour, content.

This is a **visual re-skin only**. No API, database model, route, business-logic,
or content changes. No production deploy without separate approval.

## 2. Approved palette — Option B (authoritative; NOT Material-3)

| Token (proposed) | Hex | Role |
|---|---|---|
| `--color-brand` | `#00923F` | Official YCA green — brand accent, large headings, icons, active indicators, graphics. **Not** a normal-text white-on-green surface (see contrast). |
| `--color-forest-deep` | `#043D25` | Premium dark sections, footer, primary filled buttons (white text AAA). |
| `--color-forest` | `#075C35` | Secondary green surfaces, nav, green **text/links**, filled buttons (white text AAA). |
| `--color-brand-red` | `#DA251C` | Restrained accent — alerts, urgent, official seal. White-on-red and red-on-white are AA. |
| `--color-ink` | `#1F1A17` | Primary text. |
| `--color-canvas` | `#FAFAF7` | Warm-white page background (replaces gradient/glass). |
| `--color-surface` | `#FFFFFF` | Card / panel surfaces. |
| `--color-border` | `#E3E6E1` | Hairline dividers (decorative only). |
| `--color-muted` | `#69736B` | Secondary text + **control borders** (see §4). |

### 2.1 Token migration map (current repo `@theme` → Option B)

The repo's semantic token **names are kept** so existing class references keep
compiling; their **values** are re-pointed to Option B, and a few new tokens are added.

| Current token | Current value | New value | Note |
|---|---|---|---|
| `--color-green-900` | `#013f23` | `#043D25` | Headings, dark text-green, footer bg |
| `--color-green-700` | `#047857` | `#075C35` | Links, nav, secondary green |
| `--color-green-500` | `#10b981` | `#00923F` | Brand accent / active indicator (was bright emerald) |
| `--color-green-100` | `#d1fae5` | `#EEF6F0`* | Soft green tint for chips/hover (*added to match Option B support palette) |
| `--color-red-700` | `#e11d48` | `#DA251C` | Restrained official red |
| `--color-red-100` | `#ffe4e6` | `#FBE4E2`* | Light red tint (*support) |
| `--color-ink` | `#0f172a` | `#1F1A17` | Primary text |
| `--color-ink-muted` | `#64748b` | `#69736B` | Secondary text |
| `--color-line` | `rgba(226,232,240,.8)` | `#E3E6E1` | Hairline borders |
| `--color-paper` | `rgba(255,255,255,.75)` | `#FFFFFF` | Card surface (drop translucency) |
| `--color-paper-alt` | `rgba(248,250,252,.55)` | `#FAFAF7` | Canvas alt |
| (new) `--color-canvas` | — | `#FAFAF7` | Page background |
| (new) `--color-border-strong` | — | `#C7CFC8`* | Input/control borders that must reach ≥3:1 (*derived from muted) |

`container-page` stays `max-width: 1200px` (unchanged — already matches Stitch).

## 3. Typography

Stitch direction, self-hosted via `next/font/google` (build-time, keeps the "no
runtime fonts.googleapis.com" guarantee):

- **Display / headings:** Playfair Display (replaces Fraunces)
- **Body / UI:** Plus Jakarta Sans (replaces Public Sans)
- **Labels / tables / data:** Inter (added) — `label-caps` uppercase, 0.08em tracking

Font tokens: `--font-display` → Playfair; `--font-sans` → Plus Jakarta Sans;
new `--font-mono`/`--font-label` → Inter for tabular/label use.

## 4. Surfaces, depth, components (Institutional rules)

- **Flat editorial canvas.** Remove the glassmorphic radial-gradient `html` background
  and body `backdrop-filter`; page bg = `--color-canvas`. Retire the `glass` utility
  (replace with white card + 1px border + minimal shadow).
- **Cards:** `--color-surface` white, 1px `--color-border`, radius 4px, subtle shadow
  `0 1px 3px rgba(31,26,23,.04)`.
- **Buttons:**
  - Primary filled → bg `--color-forest-deep` (or `--color-forest`), white text (**AAA**).
  - Secondary → white bg, 1px `--color-forest`, `--color-forest` text.
  - Urgent → `--color-brand-red` bg, white text (AA).
  - `#00923F` reserved for **large** text/icons/indicators only (white-on-#00923F is 4.05 = UI/large only).
- **Text links:** use `--color-forest` (`#075C35`, AAA on white), not `#00923F`.
- **Focus ring:** 2px `--color-forest` offset 2px (was red). Must hit ≥3:1 vs adjacent.
- **Tables (finance/members/registrations):** header row bg `#F1EDE6`-ish tint, uppercase
  Inter labels, tabular figures right-aligned, verified badge green + `check`.
- **Badges / status:** `label-caps`; status colour + icon + text (never colour alone).
- **Form controls:** borders use `--color-border-strong` (≥3:1), not the decorative
  hairline; `#00923F`/`#075C35` focus.
- **States:** reuse/extend existing `EmptyState`, `SectionUnavailable`, `PageHeader`
  with institutional styling; keep the "Not published yet" honesty and the
  empty≠unavailable rule.

## 5. Chrome — header, footer, nav (Stitch layout, repo behaviour)

- **Adopt Stitch structure:** thin utility strip (motto "Do Help" · branch · estd ·
  sign-in) above a hairline main nav; deep-forest `#043D25` footer with grouped columns.
- **Keep the real `/yca.jpg` logo** in the header (and a footer lockup). Do **not** use a
  generic avatar/icon.
- **Navigation = repository routes** (source of truth). Restyle `SiteNav`; do **not**
  invent Stitch's placeholder `href="#"` links. Active state = brand green, AAA-safe.
- Preserve existing a11y: skip link, `id="main"`, focus trap, `aria-current`, one `main`.

## 6. Accessibility requirements (from measured contrast)

- Body text: ink (16.5–17.2 AAA) and muted (4.7–4.9 AA) — pass.
- **Do not** put white normal-size text on `#00923F` (4.05) — buttons use forest/forest-deep.
- `#00923F` text on white is 4.05 → large/UI only; green body text uses `#075C35`.
- Red `#DA251C` on white and white on red = 4.93 AA — usable for alerts/buttons.
- Hairline `#E3E6E1` (1.26) is decorative; any meaningful boundary (inputs) needs
  `--color-border-strong` ≥3:1.
- Never encode status by colour alone; run automated axe checks in Stage verification.

## 7. Staged implementation plan (post-approval)

Each stage ends with `npm run typecheck`, `npm run build`, unit tests, targeted e2e,
and a Chrome preview before advancing. No stage advances if the suite regresses.

1. **Stage 1 — Tokens, fonts, base surfaces:** `globals.css`, `layout.tsx`, remove
   glass/gradient bg, update `tests/unit/scaffold.test.ts` to the new contract.
2. **Stage 2 — Chrome:** `SiteHeader`, `SiteFooter`, `SiteNav`, and shared state
   components (`EmptyState`/`PageHeader`/`SectionUnavailable`), `Hero`.
3. **Stage 3 — Shared components:** cards (`MemberCard`, `NoticeCard`, `ProjectCard`,
   `GalleryStrip`, `ContactSection`), tables/forms/charts, admin primitives.
4. **Stage 4 — Page + admin sweep:** reconcile stray hard-coded colours across routes.
5. **Stage 5 — Full verification:** typecheck + build + unit + e2e, axe pass, preview, report.

Genuinely-missing pages (Meetings & Resolutions, Annual Reports, Document Archive,
Privacy/Terms) are a **separate build track**, not part of this re-skin.

## 8. Preservation guarantees

- No changes to APIs, DB models, routes, or business logic.
- No page deleted; existing routes and functionality preserved.
- Shared-chrome/token changes are exactly the point of the re-skin (approved), but are
  made deliberately, test-guarded, and stage-reviewed.
- If a component change would alter behaviour, it is proposed separately first.
- No production deploy without explicit approval.

## 9. Out of scope

- New feature pages, backend services, databases, auth flows, deployment.
- Mobile/tablet variants (desktop-first; keep structure responsive-ready).

## 10. Approval gate (this document)

Await explicit approval of **this spec + the visual previews + the contrast findings**
before Stage 1. Implementation begins only after that yes.
