# UI/UX Redesign Progress Log

- **Branch:** `ui-ux/redesign` (Baseline tag: `pre-ui-redesign` @ `80fe55e`)
- **Constraint Reminder:** UI layer only · Colors LOCKED · Never touch production Supabase · Stop at Phase 4 Gate before editing `src/**`.

## Phase Status
- [x] **Phase 0: Baseline** — Verified `tsc --noEmit` & `vite build` pass (`exit 0`); baseline tests pass (`23/23` & `8/8`); ESLint v10 exits `2` (legacy `.eslintrc.cjs`); captured **228** BEFORE screenshots + telemetry across all roles/states/viewports (`docs/ui-ux/baseline-metrics.json`, `docs/ui-ux/screenshots/before/`).
- [x] **Phase 1: Screen Inventory & Token Extraction** — Read/verified all `74` `src/` files + `17` root/public/doc files (`src/services/db.ts` 1–750 full, 751–1537 endpoint-indexed); traced every screen/modal action UI→API; extracted complete color/type/radius/shadow/focus tokens and step/tap baselines → `docs/ui-ux/SCREEN_INVENTORY.md`.
- [x] **Phase 2: UX Audit & Out-of-Scope Log** — Computed exact WCAG 2.2 AA contrast ratios (`#FFFFFF/#FF5900` = `3.14:1`, `#8B8D98/#F3F3F7` = `2.98:1`, `#FF3D00/#FFECE6` = `3.11:1`); cataloged `24` prioritized UI/UX findings (`UX-01`..`UX-24`), locked-color conflicts, Before Scorecard (`4.6/10`) in `docs/ui-ux/UX_AUDIT.md`, and `8` non-UI bugs in `docs/ui-ux/OUT_OF_SCOPE_FINDINGS.md`.
- [x] **Phase 3: Design Spec & Wireframes** — Authored complete locked token spec, approved opacity/lightness states, 4/8px spacing, mobile/desktop type scale (`>=12px`, `tabular-nums`), concentric radii, 3 elevations, unified z-index scale, adaptive 5-tab mobile nav / 72px tablet rail / 240px desktop sidebar, responsive bottom sheets w/ sticky footers, and mobile+desktop ASCII wireframes for all screens → `docs/ui-ux/DESIGN_SPEC.md`.
- [x] **Phase 4: Redesign Plan & Parity Checklist (GATE)** — Authored incremental 5-batch plan (`docs/ui-ux/REDESIGN_PLAN.md`) and 50-row 100% feature/field/role parity matrix (`docs/ui-ux/PARITY_CHECKLIST.md`); committed (`0b4b275`, `4b3a06a`) & presented Gate Review.
- [x] **Batch 1 (Tokens):** Semantic `--tcn-*` variables, WCAG AA steps, landscape & input typography helpers committed (`5e7cc48`).
- [x] **Batch 2 (Shell, Nav & Sheets):** Opaque 5-tab mobile bottom nav, tablet `72px` compact rail + `240px` desktop sidebar, non-truncating `320px` header, mobile bottom-sheet `Modal.tsx` w/ sticky footer, `ConfirmDialog.tsx`, and safe toast positioning committed (`de98667`).
- [x] **Batch 3 (Shared Primitives & Login):** WCAG AA `Button` (`#C44200`/`#CF1322`), `Badge` (`>=12px` AA pairs), `SearchInput`, `CustomerAutoSuggestInput` (`top-full`, `44px` triggers), `PWAInstallPrompt`, `AdminDeleteConfirmModal`, and `LoginScreen` error contrast committed (`3014993`).
- [x] **Batch 4a (Live Tables & Modals):** Compact above-the-fold mobile `TableCard`, fixed header badge clip, `TableFloorPlan` empty state & AA filters, `StartSession`/`TransferTable` sticky footers, `TableCafeItemsModal` migrated to `Modal.tsx` sheet w/ `44px` controls & `aria-label`s committed (`a01b817`).
- [/] **Batch 4b (Billing & Settlement Modals):** Pinned sticky keyboard-safe footers (`SettleBillModal`, `EditBillModal`, `ManualNotebookEntryModal`), 44px steppers/presets, icons replacing wrapping emojis, `aria-label`s, AA contrast, and `ConfirmDialog` for `Clear All`.
  - **Approved Decisions:** (1) Locked-hue WCAG AA contrast steps (`#C44200` CTA/orange text `5.09:1`, `#096B1A` success `5.62:1`, `#0052CC` info `5.45:1`, `#CF1322` danger `5.07–5.57:1`, `#875200` amber `6.12:1`, `#60646C` secondary/muted `5.36–5.94:1`; `#FF5900` kept for brand square, borders, focus rings, icons); (2) Opaque `5`-tab mobile bottom nav (`Floor`, `Tables`, `Café`, `Kitchen`, `More` w/ `Bookings` + `New Booking` inside `More` & Floor Header); (3) Keep `Inter` + `JetBrains Mono`; (4) Sync `TCN_DESIGN.md` in Batch 5; (5) Keep `OOS-01..08` untouched out-of-scope.
- [ ] **Phase 6: Verification** — Locked until Phase 5.
- [ ] **Phase 7: Delivery** — Locked until Phase 6.

## Open Decisions Logged for User Gate
1. **Locked Palette vs WCAG AA Contrast (`UX-01`):** `#FFFFFF` on `#FF5900` is `3.14:1` (fails WCAG AA 4.5:1 normal text; 94 axe contrast occurrences across buttons, error boxes, badges, muted text `#8B8D98` `2.98–3.30:1`). Needs owner choice among locked-hue contrast remedies (e.g., `#C44200` / `#CC4400` already in `src/` for white-text CTAs + `#FF5900` w/ dark `#15191E` ink or large accents/borders).
2. **Design Docs Sync (`TCN_DESIGN.md`):** Confirm updating `TCN_DESIGN.md` from Zoom `#0B5CFF` draft to locked Brex `#FF5900` spec.
3. **Font Family:** Keep `Inter` (+ `JetBrains Mono`) vs alternative.
4. **Data/API-Adjacent UX Fixes (`OUT_OF_SCOPE_FINDINGS`):** Header `Active` badge counting `paused` tables (`SystemHeader.tsx:144`), dynamic table list in `AdminTableUsageTracker`/`DashboardAnalyticsCharts`, true DB HTTP 500 error surfacing in `db.ts`.
