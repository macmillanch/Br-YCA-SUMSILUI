# STITCH IMPLEMENTATION MAPPING

Companion to [`STITCH_MASTER_INVENTORY.md`](./STITCH_MASTER_INVENTORY.md). One row
per Stitch screen: what it asks for, where the website serves it, and how far the
implementation has actually got. Statuses are deliberately unambiguous —
`generated but not imported` and `imported but not functional` are different
claims from `done`, and nothing here is marked done on the strength of looking
right.

**Status vocabulary**

| Status | Means |
|---|---|
| done | Stitch design implemented on the real route, on real data, tests green |
| partial | Route works and data is real; visual match or some designed features missing |
| foundation-only | Inherits the re-skinned chrome; body still the old design |
| not started | Stitch design exists, nothing of it is in the site yet |
| needs decision | Blocked on a question in §5 of the inventory |

---

## 1. Shared design foundation (no screen of its own, every screen depends on it)

| Concern | Stitch source | Where it lives | Status |
|---|---|---|---|
| Option B palette | design system + all screens | `src/app/globals.css` `@theme` | done |
| Stitch role tokens (`bg-primary`, `surface-container-*`, `on-*`) | every screen's Tailwind config | `src/app/globals.css` | done |
| Spacing scale (`space-xs…3xl`, `gutter`) | every screen | `src/app/globals.css` | done |
| Editorial type scale (11 roles, Playfair/Jakarta/Inter) | every screen | `globals.css` + `layout.tsx` | done |
| Radii and ink-tinted shadows | every screen | `globals.css` | done |
| 1200px column, 24px gutter | `max-w-[1200px] px-gutter` | `@utility container-page` | done |
| Flat canvas, glass/gradient retired | screens render flat | `globals.css` | done |
| Focus ring, skip link, `id="main"`, one main | implied by a11y rules | `globals.css`, `layout.tsx` | done |
| Official seal replaces Stitch's placeholder avatar | masthead `alt="Profile"` img | `SiteHeader`, `SiteFooter`, `Hero` | done |
| Material Symbols icons | ~120 glyphs, all screens | no icon library installed | **needs decision** |

## 2. Chrome

| Element | Stitch | Implementation | Status |
|---|---|---|---|
| Utility strip (identity, email, helpline, Admin Portal) | `h-8` band, all screens | `SiteHeader` — data from Settings, honest "Contact not published yet" | done |
| Masthead bar (seal, wordmark, sections, Contribute CTA) | `h-20` band | `SiteHeader` + `/donate` link | done |
| Primary nav (uppercase, 2px active underline) | `data-active-classes` | `SiteNav` — real routes, focus trap and Escape preserved | done |
| Header search button | `aria-label="Search Archive"` | no global archive search exists | **needs decision** |
| Footer (deep forest, 5 grouped columns) | all screens | `SiteFooter` + `FOOTER_GROUPS` (repo routes only) | done |
| Footer policy links (Privacy/Terms/Publication) | bottom bar | pages do not exist | not started |
| Fixed masthead + page offset | `position: fixed`, `main pt-28` | `layout.tsx` `pt-28`, `Hero` `-mt-28` | done |

## 3. Public pages

| Screen | Route | Data source | Features carried over | Features still missing | Status |
|---|---|---|---|---|---|
| Home | `/` | `getHomepageContent()` | hero, notices, works, gallery, finance, contact | dispatch bar, committee preview, works status tabs, finance year tabs, governance block | foundation-only |
| Executive Committee | `/executive-members` | `getCommittee()` | three bodies, cards | directive tabs, past-tenure table, roster PDF | foundation-only |
| Member Directory | `/members` | `getMemberDirectoryPage()` | search, pagination, verified badge | table/grid toggle, dossier modal, member certificate print, PDF export | partial |
| Notices & Press Releases | `/notices`, `/press-releases` | `getNoticesPage()` | list, pagination, trilingual | metrics strip, category pills, signatory/sort filters, PDF size, RSS, Form N-1 | foundation-only |
| Notice Details | `/notices/[slug]` | `getNoticeBySlug()` | body, translations, attachments | gazette tabs, zoom reader, copy citation, related resolutions, quota tables | foundation-only |
| Works & Projects | `/works` | `getWorks()` | list, progress | status tabs w/ counts, proposal form, grievance, shramdaan enrolment, voucher PDF | foundation-only |
| Project Details | `/works/[slug]` | `getWorkBySlug()` | timeline, spend from ledger | procurement table, inspection records, honour roll, print, share/cite | foundation-only |
| Public Finance | `/finance`, `/finance/[year]` | `getFinanceYearDetail()` | totals, categories, ledger, CSV export | quarter tabs, audit-status filter, reconciliation, RTI/clarification/inspection | foundation-only |
| Contribute | `/donate` | `getBankDetails()` | donation recording + voucher | preset tiers, mode selector, consent flags, UPI copy | foundation-only |
| Donation Success | `/donate` success | donation record | confirmation | printable/PDF receipt, amount in words, QR, hash, honour card, impact gauge | needs decision |
| Meet Registration | `/annual-meet-2027/register` | registrations lib (WIP) | form, draft save | branch register list, EPIC/UID, transit/diet fields, bounded steppers, draft-as-PDF | partial |
| Meet Programme | `/annual-meet-2027` | none | page exists | schedule data not modelled | needs decision |

## 4. Print artefacts

| Artefact | Stitch | Website | Status |
|---|---|---|---|
| Delegate badge (dual-sided, 100×150 mm) | `a7d83b8a…` | nothing | not started |
| e-Receipt counterfoil (A4 Part A/B + JSON export) | `b5866b47…` | nothing | not started |
| 10-coupon meal booklet | `014a82d5…` | nothing | not started |
| Meal booklet, calibrated stub | `94fb874b…` | nothing | not started |
| Name tags + coupon strips | `6d33e500…` | nothing | not started |
| Pocket schedule / brochure | `012156432…` | nothing | not started |
| Shramdaan certificate | `32eaee26…` | nothing | needs decision |

To ship any of these truthfully the site needs, per artefact: a print stylesheet,
the record read from MongoDB rather than typed into the markup, a real QR
encoding a verification URL, and a hash of the actual record. The QR patterns and
SHA/MD5 strings in the designs are decoration.

## 5. Admin

Stitch contains **no admin screens**. The repository has ten working admin areas
(dashboard, notices, members, works, gallery, finance, donations, registrations,
settings, users) with role enforcement, and they currently inherit the re-skinned
public chrome. Designing them is generation work, not import work — it belongs to
the batches in §8 of the master brief and needs Stitch capacity or the AI fallback.

## 6. Verification so far

| Gate | Result |
|---|---|
| `npm run typecheck` | clean (after scoping tsconfig away from vendored example folders) |
| `npm test` | 493 unit tests, 38 files, all passing |
| `npm run build` | compiles; static export fails only where a page prerenders against an unreachable Atlas cluster |
| `npx playwright test` | **83 passed, 1 failed** (12.1 min) against a local MongoDB. The failure — `donations.spec.ts:243`, a contribution dated in a year nobody keeps — passes when run on its own, so it is shared-database ordering rather than the re-skin: it asserts backend year validation, which this branch does not touch. |
| Visual comparison | header, nav, footer, hero and interior page headers verified in Chrome at 1440×1000 against the Stitch Home screen |

## 7. What the re-skin changed that a reviewer should look at first

1. `src/app/globals.css` — every colour and type number on the site.
2. `src/components/site/SiteHeader.tsx` — became an async server component that
   reads Settings; a second settings read per page, beside the footer's.
3. `src/lib/nav.ts` — `PUBLIC_NAV` gained Finance and split Committee from
   Members; `FOOTER_GROUPS` added.
4. `src/components/ui/Button.tsx` — the shared primitive every admin form uses is
   now uppercase label-caps on forest green.
5. `src/app/layout.tsx` — masthead went from sticky to fixed, so `main` gained
   `pt-28`.
6. `tsconfig.json` — narrowed to `src`, `tests`, `scripts`.
