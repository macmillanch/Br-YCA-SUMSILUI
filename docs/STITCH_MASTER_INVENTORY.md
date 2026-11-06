# STITCH MASTER INVENTORY — Br. YCA Sumsilui Portal

**Stitch project:** `602160238408457029` — "Br. YCA Sumsilui Portal"
**Inspected:** 20 entries = 19 design screens + 1 logo asset (`yca.jpg`)
**Method:** every screen's generated HTML was downloaded through the Stitch MCP and
parsed by `scripts/stitch-feature-digest.cjs`. Headings, controls, table columns,
`onclick` handlers, icons, print rules and link targets below are read off that
markup, not inferred from screen titles. Raw markup is cached in
`.verify/stitch-screens/` and the machine digest in `.verify/stitch-digest.md`.

> **Reading this document.** "Designed" means the screen shows it. "Repo has"
> means the website already does it. "Gap" means the design asks for something
> the site cannot yet do. Nothing in the Gap column has been faked with a
> decorative button.

---

## 1. Screen classification

| # | Screen (Stitch title) | ID | Kind | Website route |
|---|---|---|---|---|
| 1 | Home — BR. YCA Sumsilui | `e373f744…` | Page | `/` |
| 2 | Executive Committee | `bbe5a338…` | Page | `/executive-members` |
| 3 | Member Directory | `47b5f9c3…` | Page | `/members` |
| 4 | Notices & Press Releases | `0916ca48…` | Page | `/notices`, `/press-releases` |
| 5 | Notice Details | `1acbed16…` | Page | `/notices/[slug]` |
| 6 | Works & Projects | `6170c3bd…` | Page | `/works` |
| 7 | Project Details | `a17e6a23…` | Page | `/works/[slug]` |
| 8 | Public Finance & Audit Ledger | `0d780d3c…` | Page | `/finance`, `/finance/[year]` |
| 9 | Contribute & Community Fund | `16832940…` | Page | `/donate` |
| 10 | Donation Success & Verified e-Receipt | `6ba12993…` | Page | `/donate` success state |
| 11 | Annual Meet 2027 — Delegate Registration | `58463d80…` | Page | `/annual-meet-2027/register` |
| 12 | Annual Meet 2027 — Full Convocation Schedule | `37b84abb…` | Page-ish | `/annual-meet-2027` (programme) |
| 13 | Official Delegate Credential Badge & Lanyard | `a7d83b8a…` | Print | gap (see §5) |
| 14 | Printable e-Receipt Counterfoil | `b5866b47…` | Print | gap (see §5) |
| 15 | 10-Coupon Meal Booklet | `014a82d5…` | Print | gap (see §5) |
| 16 | Meal Booklet (Calibrated 35mm Stub) | `94fb874b…` | Print variant of 15 | gap |
| 17 | Delegate Name Tags & Meal Coupons | `6d33e500…` | Print | gap (see §5) |
| 18 | Printable Pocket Schedule & Folding Brochure | `012156432…` | Print | gap (see §5) |
| 19 | Volunteer Shramdaan Certificate | `32eaee26…` | Print | gap (see §5) |
| 20 | `yca.jpg` official seal | `13990556…` | Asset | `/yca.jpg` — in use in header, footer, hero |

**All 20 entries are now inspected.** Twelve are cached as parsed HTML in
`.verify/stitch-screens/` and digested into `.verify/stitch-digest.md`; the other
seven (Notices, Donation Success, Badge, Receipt, Name Tags, Certificate, Pocket
Schedule) were read in full from the MCP response and are summarised here.

No admin screen exists anywhere in the project. All 15 admin screens the
32-screen baseline expects are still undesigned.

---

## 2. Cross-screen findings (things a per-screen reading misses)

### 2.1 The project contains two different mastheads and two different footers

| | Screens 1–12, 13–16, 19 | Screens 15, 17 |
|---|---|---|
| Strip | `h-8` light band, identity line + Admin Portal | `h`-free deep-forest band, red **DO HELP** chip, `Reg. No: MZ-84/1982` |
| Bar | `h-20`, seal + wordmark, underline-active links | `h-24`, icon-circle mark, pill-highlighted nav, avatar |
| Footer | deep forest `bg-primary`, 5 columns | light `bg-surface-container-low`, 4 columns, different link set |
| Body class | `bg-background` | `bg-surface` |

**Decision needed, not taken silently:** the forest 5-column chrome (used by the
majority, and what Plan 1 implemented) is treated as canonical. The other
variant also carries **contradicting facts** (see 2.2), so adopting it would
import a wrong registration number.

### 2.2 The screens disagree with each other on record facts

| Fact | Value A | Value B | Repo's position |
|---|---|---|---|
| Registration No. | `SR/MZ-78/YCA` | `MZ-84/1982` | `settings.registrationNo`, blank until published |
| District | Lunglei | Lawngtlai | `settings.district` defaults to **Lawngtlai** |
| Secretary | Bikas Moy Chakma | Supriya Chakma | comes from the committee records |
| Meet dates | 12–15 Jan 2027 | 13–15 Jan 2027 | not modelled |

These are design-time placeholders. The site must keep reading them from the
database, and the branch must confirm which values are true.

### 2.3 Every navigation and action link in the designs is dead

All 19 screens link with `href="#"` plus a `data-path` hint, and the footer's
Governance / Annual Reports / Privacy Policy / Terms / Publication Policy /
Cultural Programme / Contributions Register / Procurement Records columns point
at pages that exist in neither Stitch nor the repo. **Implemented chrome uses
repository routes only** (`src/lib/nav.ts`), and the guard test
`tests/unit/site-chrome.test.ts` now fails the build if a dead anchor reappears.

### 2.4 Icons

Every screen uses the **Material Symbols Outlined** webfont (≈120 distinct
glyphs across the project). The repository ships no icon library at all. The
re-skin so far inlines the two SVGs the chrome needs (lock, menu/close) rather
than adding a dependency or a runtime Google Fonts request. A project-wide icon
decision is open (§6, Q3).

### 2.5 Placeholder imagery

Screens reference 60+ `lh3.googleusercontent.com` AI-generated images — portraits
of office-bearers, group photos, venue shots, seals. None are the branch's
photographs. They must be replaced by Cloudinary-hosted real images or the site's
existing "not published yet" states; the hero's invented group photo
(`yca_hero_bg.jpg`) has already been taken out of the page for this reason.

---

## 3. Per-screen feature inventory — public pages

### 3.1 Home `e373f744…` → `/`
Nine sections: hero (seal badge, 56px display headline, two CTAs, three-up
institutional figures); official dispatch bar (latest notice + date + read
circular); About/"Rooted in Community"; Executive Committee preview (4 named
bearers); Works preview with **filter tabs** All(8)/Ongoing(3)/Completed(4)/
Planned(1); Notices table (Dispatch Ref · Classification · Subject · Issued Date ·
Signatory · Document); Gallery "Moments That Bring Us Together"; Finance with
**FY tabs** (2024–25 active / 2023–24 audited) plus banking particulars; Contribute
band; Governance & by-laws links (Constitution, Annual Reports 2020–2024,
Executive Resolutions Archive).

- Repo has: hero, notices, works, gallery, finance summary, contact.
- **Gap:** works status filter on the homepage; finance year switcher on the
  homepage; the Governance block points at three pages that do not exist.
- Design copy "Together for Our Community, Culture & Future." is authored
  marketing text, not the branch's — the site keeps its settings-driven line.

### 3.2 Executive Committee `bbe5a338…` → `/executive-members`
Sections: constitutional stewardship protocol; principal office bearers;
departmental secretaries; **sub-committee tabs** (Host Committee / Audit Board /
Shramdaan Taskforce, `switchDirectiveTab`); **past committees archive table**
(Tenure Cycle · President · Gen. Secretary · Treasurer · Landmark Mandate ·
Archival Seal); contact prompt; **Download Certified Roster (PDF)**.

- Repo has: the three bodies, rendered from `committee-2026-2028.json` / DB.
- **Gap:** historical tenures are not modelled; roster PDF export; tab behaviour.

### 3.3 Member Directory `47b5f9c3…` → `/members`
Table columns: Member Identity & Record · Membership ID · Ward/Sector · Category
Class · Enrolment Date · Civic Status · Dossier. Controls: search by name /
Voter ID / membership number, **Table ↔ Grid view toggle**, pagination (49
pages), **per-member dossier modal** (`closeDossierModal`) with **Print
Certificate**, "Export Approved Public List (PDF)", verification-desk contacts.

- Repo has: name search, pagination, verified badge.
- **Gap:** grid view, dossier modal + printable member certificate, PDF export,
  Voter-ID/membership-number search (needs the fields to exist in the member
  model — they do not yet).

### 3.4 Notices & Press Releases `0916ca48…` → `/notices`, `/press-releases`
Metrics strip (total entries, legislative term, scrutiny %, latest dispatch);
featured urgent dispatch; search by dispatch no/keyword/signatory; **category
pills** (Apex Resolutions, Annual Meet, Finance & Audit, Civic & Shramdaan,
Cultural, Press Statements); **filters** Term / Signatory / Sort; ledger-style
rows (Ref+date+verified · classification badge · subject+synopsis · signatory ·
PDF size · View); pagination; RSS feed link; Gazette Index PDF; petition
submission desk with Form N-1 download.

- Repo has: notices in three languages, pagination, search, press-release split.
- **Gap:** category taxonomy, signatory filter, sort control, per-notice PDF
  attachment + size, RSS feed, Form N-1 download, "Gazette Index" export.

### 3.5 Notice Details `1acbed16…` → `/notices/[slug]`
Gazette record panel (folder_managed registry, associated resolutions),
**two-tab reader** — `switchGazetteTab('transcript')` and `('viewer')` — with
**zoom in/out**, Print Dispatch, **Copy Citation URL**, document table
(Designated Portfolio · Appointee · Branch Credential · Confirmation ID) and a
sector-quota allocation table (Exec/Youth/Troupe/Elder/Total per region).

- Repo has: the notice body, trilingual, published/unpublished states.
- **Gap:** attachment viewer with zoom, citation deep-link, related-resolutions
  linking, quota tables (no model behind them).

### 3.6 Works & Projects `6170c3bd…` → `/works`
Status tabs with counts, project search (title/ward/supervisor/ref), cards with
progress, "View Full Project Dossier & Audit", **Download Material Vouchers
(PDF)**, pagination, and three civic actions: **Download Form W-1 (project
proposal)**, **Submit Infrastructure Grievance**, **Enrol in Youth Shramdaan
Corps**.

- Repo has: works list, dated progress timeline, spend derived from the ledger.
- **Gap:** status filter on the list page, voucher PDF, proposal form, grievance
  intake, volunteer enrolment — three of these are new write-flows needing
  collections and admin screens.

### 3.7 Project Details `a17e6a23…` → `/works/[slug]`
Restoration showcase, purpose & scope, milestones/civil timetable, **procurement
& expense table** (Item · Quantity/Spec · Supplier · Sanctioned · Disbursed ·
Voucher · Audit Seal), component progress breakdown, project directorate,
certified documents, latest inspection note, Shramdaan roll of honour, Print
Sheet, Share/Cite.

- Repo has: progress timeline, sanctioned/disbursed derived from finance.
- **Gap:** line-item procurement table (needs a vouchers-per-work link), inspection
  records, volunteer roll per project, share/cite deep link.

### 3.8 Public Finance `0d780d3c…` → `/finance`, `/finance/[year]`
Consolidated receipts & payments; **voucher log table** (Folio · Head of Account
& Purpose · Inflow · Outflow · Net · Audit Status); **quarter tabs** (Q1–Q3,
Special Convention Fund); **filters** Head-of-Account and Verification-status;
ledger search by ref/payee/head/folio; functional expenditure breakdown; audit
scrutiny board; bank reconciliation certificate; **Export CSV**; **Print Sheet**;
RTI prompt; "Book Physical Inspection Slot"; "File Audit Clarification Query";
certified statements downloads.

- Repo has: year pages, totals, categories, CSV export, ledger with revision
  trail, published/unpublished states.
- **Gap:** quarter tabs, audit-status vocabulary, bank reconciliation, RTI /
  clarification / inspection-slot intake (all write flows with no model).

### 3.9 Contribute & Community Fund `16832940…` → `/donate`
Four giving modes (One-Time / Household Pledge / Annual Meet Patron / Memorial
Endowment); **five impact presets** priced in kind (₹500 1 sq ft pavilion ground,
₹1,000 bamboo truss, ₹2,500 library manuscript case, ₹5,000 scholar kit, ₹10,000
patron bench); custom amount; payment channels UPI/QR, NEFT-RTGS, cards, cash
desk; donor name/clan/phone/email/address; **Roll-of-Honour consent checkbox**;
tax-clearance checkbox; copy-UPI button.

- Repo has: donation recording with a matching ledger voucher.
- **Gap:** preset catalogue, mode selector, consent flags (privacy-relevant),
  UPI copy, payment-channel choice. Consent must be stored, not assumed.

### 3.10 Donation Success & Verified e-Receipt `6ba12993…`
Receipt hero with folio; status pills (cleared & audited, seal affirmed, statutory,
ledger head); amount + amount-in-words; treasury allocation; contributor
particulars; settlement particulars (mode, UTR, branch, VPA); **dual attestation
blocks**; **QR + SHA-256 ledger hash ribbon**; Download Certified PDF; Print Seal;
**Honor Card share** (`clipboard.writeText`, verified in markup); live campaign
impact gauge; roll-of-honour placement preview; Shramdaan invitation; help-desk
dispatch status (WhatsApp/email).

- Repo has: a success state and a recorded receipt number.
- **Gap:** printable/PDF receipt, amount-in-words, QR verification URL, hash,
  share-to-clipboard, impact gauge, honour-board preview.

### 3.11 Annual Meet Registration `58463d80…` → `/annual-meet-2027/register`
Five fieldsets: Branch identification (branch register dropdown with codes, zone,
designation); authorising office-bearer (name, mobile, email, UID/EPIC);
delegation headcount with **stepper controls** bounded per category (exec 0–4,
youth 0–8, troupe 0–10, elder 0–2); logistics (contingent lead + mobile, arrival
slot, transit mode, non-veg/veg counts); declaration + seal certification
checkbox. Actions: Submit Branch Delegation Dossier, **Save Provisional Draft
(PDF)**, circulars list, registry feed.

- Repo has: an in-progress registration flow with drafts and validation (untracked
  WIP in the working tree — preserved, not committed by me).
- **Gap:** field parity against the design (branch register list, EPIC/UID,
  transit modes, diet split, bounded steppers), and the draft-as-PDF export.

---

### 3.12 Convocation Schedule `37b84abb…` → `/annual-meet-2027`
The programme page the repo does not have yet: a four-day itinerary (Day 1
Inauguration & Flagmast → Day 4 Elections & Valedictory) with **`switchDay(1–4)`
day tabs** and a **`setViewMode('chronological'|'zones')` toggle** between the
timeline and a venue-zone view; 27 named sessions across six headings; venue zone
guide (Main Amphitheatre, Council Chamber, Cultural Pavilion, Sports Arena) with a
campus map and navigation; security and logistics guidelines; presiding officers
and secretariat block; **Download Complete PDF (4.2 MB)**; **Sync (.ics)**.

- Repo has: `/annual-meet-2027` exists as a landing page; no session model.
- **Gap:** the schedule itself is not stored anywhere — sessions, days, zones and
  officers have no collection. The `.ics` export is genuinely implementable once
  sessions exist (a real calendar file, not a button), and so is the PDF.

---

## 4. Print artefacts (screens 13–19) — real features, not mockups

Each carries an `@media print` block that hides chrome and re-flows to paper, plus
working controls:

| Artefact | Physical spec | Actions found in markup |
|---|---|---|
| Delegate badge | 100×150 mm, dual-sided, PVC lanyard | `window.print()`, PDF download stub, cut/fold guides, zone-clearance matrix, barcode + QR, dual signatures |
| e-Receipt counterfoil | A4, Part A donor + Part B office, perforation | `window.print()`, **`downloadJsonLedger()` real JSON export**, clipboard share, guilloche corner SVGs, MD5/SHA-256 lines |
| 10-coupon meal booklet | Stapled booklet + stub | `window.print()`, zone/layout/diet filters |
| Meal booklet, calibrated stub | Same sheet, 35 mm stub | print; **variant of the above with different stub geometry — the two disagree on coupon count and stub size** |
| Name tags + coupons | A4 batch, 2 delegates/sheet | print, `Export SVG/PDF`, three working filters, dietary colour coding, volunteer SOP cards |
| Pocket schedule / tri-fold brochure | A4 landscape 297×210 mm, 3 panels × 2 sides | `window.print()`, **`showSide('A'\|'B')` panel toggle**, a `beforeprint` hook that un-hides both sides so print always gets all six panels, fold-line guides at 99/198 mm, helpline list, campus zone map, four-day condensed itinerary, **fake "Vector PDF" `alert()`** |
| Shramdaan certificate | A4, double frame, rosettes | `window.print()`, `triggerPdfNotice()` toast, QR to `/verify/<id>`, labour-hours valuation table (₹200/hour), three-tier privilege cards |

**To make these work for real** the site needs: a print stylesheet per artefact,
data pulled from the actual registration/donation/voucher records, a genuine
QR (encoding a verification URL the app then serves), a real hash of the record,
and a `/verify/[id]` route. The designs' SHA-256/MD5 strings and QR patterns are
decorative in Stitch; shipping them as-is would be exactly the fake functionality
the brief forbids.

---

## 5. Feature totals

- Screens inspected: **20 of 20** (19 designs + 1 asset). None remain unread.
- Website pages designed: **12** (Home, Committee, Directory, Notices, Notice
  Details, Works, Project Details, Finance, Contribute, Donation Success,
  Registration, Convocation Schedule). Admin: **0**.
- Print artefacts: **7** (badge, receipt, booklet, calibrated booklet variant,
  name tags, tri-fold brochure, certificate).
- Distinct user actions named in the markup: **≈95**, now including day tabs,
  chronological/zonal view switching, `.ics` calendar sync, two-sided brochure
  panel toggling and a `beforeprint` hook.
- Of those, actions the current site performs: **≈22**.
- Actions with no backend at all today: **≈73** — dominated by PDF/print
  generation, the six civic intake flows, the meeting/resolution and schedule
  models, and every admin screen.

---

## 6. Questions that must be answered before the gaps are built

1. **Which record facts are real?** Registration number, district, office-bearer
   names, meet dates, bank particulars — the screens disagree, and the site will
   show whatever the database holds.
2. **Are the invented features wanted as products?** Form W-1 proposals,
   infrastructure grievances, Shramdaan enrolment, RTI queries, member dossiers,
   inspection-slot booking, audit clarifications each imply a new collection, an
   admin queue, and moderation rules. They are buildable, but they are new
   products, not a re-skin.
3. **Icons:** add a self-hosted Material Symbols subset (matches Stitch exactly,
   ~1 webfont), or map ~120 glyphs to an existing library? Neither is installed
   today.
4. **Chrome drift:** confirm the forest 5-column chrome as canonical and the
   light 4-column variant as superseded.
5. **Print scope:** which artefacts must produce real, data-backed documents
   first? Badge, receipt counterfoil and certificate are the ones tied to records
   that already exist.
