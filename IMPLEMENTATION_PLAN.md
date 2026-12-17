# Implementation Plan — The Cue Nation Operations Suite

**Target Repository:** `e:\The-Q-Nation` (`the-cue-nation-suite` `v2.4.0`)  
**Current Branch / Commit:** `main` @ `9f36c91` (also `ui-ux/redesign`, tag `pre-ui-refinement`)  
**Source Audit:** [REVIEW_REPORT.md](file:///e:/The-Q-Nation/REVIEW_REPORT.md)  
**Plan Mode Rule:** **ZERO code edits until `Status` is `APPROVED` below.**

---

## 1. GOAL (Current Scores -> Target Scores)

| Criterion | Current /10 | Target /10 (if Phase 0–6) | Target /10 (if Full Phase 0–7) | Primary Drivers |
|---|---:|---:|---:|---|
| **Overall Weighted Score** | **4.6 / 10** | **8.2 / 10** | **9.0 / 10** | Eliminating open RLS, billing bypasses, 82 MiB bloat, 1s re-renders, & schema drift |
| 1. User Experience (15%) | 5.5 / 10 | 8.5 / 10 | 9.0 / 10 | Fix 1s modal focus/form reset, keyboard PIN login, replace `alert()`, fix manual sync |
| 2. User Interface (10%) | 7.0 / 10 | 8.5 / 10 | 9.0 / 10 | Dynamic `>6` table charts, fix legacy `"The Q Nation"`/`"6 Beverages"` text, deduplicate tables |
| 3. Performance / Optimization (15%) | 4.5 / 10 | 8.5 / 10 | 9.0 / 10 | Cut ~82 MiB unused media + 2.38 MB PNG, isolate 1s timer, window queries + DB indexes |
| 4. Security (15%) | 2.5 / 10 | 8.5 / 10 | 9.0 / 10 | Fix wallet/discount/delete bypasses, lock dormant Edge Functions, Supabase Auth + RLS |
| 5. Production Quality (15%) | 4.0 / 10 | 8.0 / 10 | 9.0 / 10 | Fix live schema drift, atomic invoice & wallet RPCs, sync wallets/ironing, CI + monitoring |
| 6. Code Quality (5%) | 4.5 / 10 | 6.5 / 10 | 8.5 / 10 | Clean dead files & StrictMode updater bugs (Ph 0–2); split 1kL God files & unify schema (Ph 7) |
| 7. Accessibility (5%) | 7.5 / 10 | 9.0 / 10 | 9.5 / 10 | Stop 1s modal focus reset, add `<main>` & keyboard PIN on Login (`100/100` Lighthouse A11y) |
| 8. Scalability (3%) | 3.0 / 10 | 7.5 / 10 | 8.5 / 10 | DB indexes, server invoice sequence, bounded query windows, remove duplicate DOM nodes |
| 9. Reliability / Error Handling (5%) | 4.0 / 10 | 8.5 / 10 | 9.0 / 10 | Honest error/offline sync status, working Wipe Storage, zero iframe/`BroadcastChannel` leaks |
| 10. Testing (4%) | 4.5 / 10 | 7.0 / 10 | 9.0 / 10 | New Vitest/RTL context & auth tests, fix E2E output paths, run full suite in CI on all branches |
| 11. SEO (2%) | 4.5 / 10 | 6.5 / 10 | 8.0 / 10 | Keep `Disallow: /` for private ops; fix absolute OG/canonical tags (or scope `/book` if added) |
| 12. Maintainability (3%) | 4.0 / 10 | 6.5 / 10 | 8.5 / 10 | Archive/clean v2 `0001..0017` leftovers, fix ESLint v9 flat config, prune `docs/` dumps |
| 13. Documentation (3%) | 3.5 / 10 | 6.5 / 10 | 9.0 / 10 | Rewrite `README.md` to match reality, remove duplicate root `TCN_*.md` specs |

---

## 2. PHASE PLAN

| Phase | What will change | Files | Risk | What could break | Est. time |
|---|---|---|:---:|---|---|
| **Phase 0: Safe Baseline & Hygiene** | Create isolated working branch `fix/council-audit`; add `.env` / `.env.*` to `.gitignore`; fix `KEYS_TO_PURGE` in Wipe Storage; delete unused dead files (`EditBillAmountModal.tsx`, `useEscapeKey.ts`). | [.gitignore](file:///e:/The-Q-Nation/.gitignore), [storage.ts](file:///e:/The-Q-Nation/src/utils/storage.ts), dead files `EditBillAmountModal.tsx` & `useEscapeKey.ts` | **Low** | Pressing "Wipe Local Storage" in Admin will now actually wipe cached bills/sessions/orders locally (cloud copy unaffected if synced). | **0.5 h** |
| **Phase 1: Client Security & Billing Bypass Fixes** | Block `'wallet'` payment when `!customerId` (prevents ₹0 free bills); clamp `[0, subtotal]` and gate `Custom discount` with Admin PIN (pending Q14); validate `_adminPin` in `softDeleteSession` & `softDeleteOrder`; gate `BookingManager` `Clear All` & `clearAllBookings` on `isAdmin` (+ `deleteCustomer`, `updateBillDetails`); add `min={0}` & negative checks on split share inputs. | [BillingContext.tsx](file:///e:/The-Q-Nation/src/context/BillingContext.tsx), [SettleBillModal.tsx](file:///e:/The-Q-Nation/src/features/billing/SettleBillModal.tsx), [SettleCafeBillModal.tsx](file:///e:/The-Q-Nation/src/features/cafe/SettleCafeBillModal.tsx), [TableContext.tsx](file:///e:/The-Q-Nation/src/context/TableContext.tsx), [CafeContext.tsx](file:///e:/The-Q-Nation/src/context/CafeContext.tsx), [CustomerContext.tsx](file:///e:/The-Q-Nation/src/context/CustomerContext.tsx), [BookingManager.tsx](file:///e:/The-Q-Nation/src/features/tables/BookingManager.tsx) | **Med** | Floor Staff workflows change if staff previously used `Clear All` Bookings, gave un-approved discounts, or voided sessions/orders without entering Admin PIN. | **1.5–2 h** |
| **Phase 2: 1-Second Timer Fix, Modal Stability & Sync Truth** | Extract 1s `tickCounter` out of `TableContext` into leaf timer / `TimerContext` and memoize Provider values; fix `Modal.tsx` `onCloseRef` so open modals don't steal focus every 1s; fix `SettleCafeBillModal` reset effect; move `CustomerContext` wallet updates out of `setCustomers` updater; fix `TransactionHistory` receipt preview after manual bill; wire `SystemHeader` Sync + align `occupied \|\| paused` count; stop `DatabaseSettings` keystroke probe; fix `db.ts` false `'connected'` status on error & only omit missing `rate_per_minute` on `PGRST204`. | [TableContext.tsx](file:///e:/The-Q-Nation/src/context/TableContext.tsx), [Modal.tsx](file:///e:/The-Q-Nation/src/components/ui/Modal.tsx), [OrderCart.tsx](file:///e:/The-Q-Nation/src/features/cafe/OrderCart.tsx), [SettleCafeBillModal.tsx](file:///e:/The-Q-Nation/src/features/cafe/SettleCafeBillModal.tsx), [CustomerContext.tsx](file:///e:/The-Q-Nation/src/context/CustomerContext.tsx), [TransactionHistory.tsx](file:///e:/The-Q-Nation/src/features/billing/TransactionHistory.tsx), [SystemHeader.tsx](file:///e:/The-Q-Nation/src/components/layout/SystemHeader.tsx), [DatabaseSettings.tsx](file:///e:/The-Q-Nation/src/features/admin/DatabaseSettings.tsx), [db.ts](file:///e:/The-Q-Nation/src/services/db.ts) | **Med** | Live timer displays (`TableCard`, `AdminTableUsageTracker`) rely on the isolated timer working identically without breaking pause snapshots; `PGRST204` retry must still degrade cleanly. | **2.5–3 h** |
| **Phase 3: UX Polish, A11y `100/100`, CSP & Chart Parity** | Add physical keyboard `keydown` digits + `<main>` landmark in `LoginScreen`; remove inline `onclick="window.print()"` CSP break in `exportBookings.ts`; replace 5 `alert()` calls with toast/banner UI; clean orphan `<iframe>` in `printReceipt.ts` + `try/catch` clipboard in `InvoiceReceipt`; make `DashboardAnalyticsCharts` support dynamic `>6` tables; fix `CafeMenuStudio` categories & `"6 Beverages"` text; fix `"The Q Nation"` print string & dead `if/else` in `AdminTableUsageTracker`. | [LoginScreen.tsx](file:///e:/The-Q-Nation/src/features/auth/LoginScreen.tsx), [exportBookings.ts](file:///e:/The-Q-Nation/src/utils/exportBookings.ts), [BillingContext.tsx](file:///e:/The-Q-Nation/src/context/BillingContext.tsx), [ErrorBoundary.tsx](file:///e:/The-Q-Nation/src/components/ui/ErrorBoundary.tsx), [printReceipt.ts](file:///e:/The-Q-Nation/src/utils/printReceipt.ts), [InvoiceReceipt.tsx](file:///e:/The-Q-Nation/src/features/billing/InvoiceReceipt.tsx), [DashboardAnalyticsCharts.tsx](file:///e:/The-Q-Nation/src/features/dashboard/DashboardAnalyticsCharts.tsx), [CafeMenuStudio.tsx](file:///e:/The-Q-Nation/src/features/cafe/CafeMenuStudio.tsx), [AdminTableUsageTracker.tsx](file:///e:/The-Q-Nation/src/features/dashboard/AdminTableUsageTracker.tsx) | **Low** | Print HTML buttons must bind listeners cleanly in same-origin script instead of inline attributes; analytics chart labels may shift order if custom tables exist. | **2.5–3 h** |
| **Phase 4: Performance Assets, Fonts, PWA & Query Windowing** | Archive/remove ~82 MiB unreferenced `.mp4`/PNGs in `public/images/` & root `images/` (per Q5); convert the 2 active `TableCard` images to `<100 KB` WebP; self-host or non-block Inter fonts; add bounded date window/limits + remove duplicate mobile/desktop DOM rendering; close `BroadcastChannel` cleanly; optionally add `vite-plugin-pwa` Workbox precaching (per Q8) and URL history sync. | `public/images/*`, `images/*`, [TableCard.tsx](file:///e:/The-Q-Nation/src/features/tables/TableCard.tsx), [index.html](file:///e:/The-Q-Nation/index.html), [db.ts](file:///e:/The-Q-Nation/src/services/db.ts), [TransactionHistory.tsx](file:///e:/The-Q-Nation/src/features/billing/TransactionHistory.tsx), [BookingManager.tsx](file:///e:/The-Q-Nation/src/features/tables/BookingManager.tsx), [receiptStorage.ts](file:///e:/The-Q-Nation/src/utils/receiptStorage.ts), [public/sw.js](file:///e:/The-Q-Nation/public/sw.js) | **Med** | Old invoices/bookings outside the initial window require an explicit `"Load older records"` fetch; caching/SW cache version bump must not serve stale bundles. | **3–4 h** |
| **Phase 5: DB Integrity, Server Sequences & Cloud Wallet/Ironing** | *(Requires Owner Backup + Pre-Flight SQL first!)* Wire `BillingContext` to Postgres `rpc_next_invoice_number()` and `CustomerContext` to atomic `rpc_deduct_wallet_safe()`; create/sync cloud storage for `wallet_transactions` & `table_ironing_logs`; align [full_schema_setup.sql](file:///e:/The-Q-Nation/supabase/full_schema_setup.sql) with [202612160001_additive_integrity.sql](file:///e:/The-Q-Nation/supabase/migrations/202612160001_additive_integrity.sql). | [BillingContext.tsx](file:///e:/The-Q-Nation/src/context/BillingContext.tsx), [CustomerContext.tsx](file:///e:/The-Q-Nation/src/context/CustomerContext.tsx), [db.ts](file:///e:/The-Q-Nation/src/services/db.ts), [AdminTableUsageTracker.tsx](file:///e:/The-Q-Nation/src/features/dashboard/AdminTableUsageTracker.tsx), `supabase/migrations/*` | **High** | Offline settlements lose atomic sequence fallback unless handled smoothly with pending `PROVISIONAL-*` IDs reconciled on sync; duplicate pre-existing invoice #s block `UNIQUE` index until cleaned (Q13). | **4–5 h** |
| **Phase 6: Real Operator Auth, RLS Contract & Edge Hardening** | *(Requires Owner Auth provisioning first!)* Upgrade `AuthContext` & `LoginScreen` per Q4 (Supabase Auth email/PIN or PIN-to-JWT Edge broker), keep fast terminal PIN lock *above* valid JWT session, apply Contract Phase of [202612160002_auth_rls_hardening.sql](file:///e:/The-Q-Nation/supabase/migrations/202612160002_auth_rls_hardening.sql) (closing public RLS), harden or archive/remove [supabase/functions/*](file:///e:/The-Q-Nation/supabase/functions/payments-webhook/index.ts), and lock/hide `DatabaseSettings` override (per Q16). | [AuthContext.tsx](file:///e:/The-Q-Nation/src/context/AuthContext.tsx), [LoginScreen.tsx](file:///e:/The-Q-Nation/src/features/auth/LoginScreen.tsx), [DatabaseSettings.tsx](file:///e:/The-Q-Nation/src/features/admin/DatabaseSettings.tsx), `supabase/migrations/202612160002*`, `supabase/functions/*` | **High** | **Terminals without provisioned Auth accounts will fail with HTTP 401/403 once public RLS policies are dropped** — must deploy client + accounts BEFORE Contract SQL. | **1.5–2 d** |
| **Phase 7: Architecture Split, CI/Tests, Monitoring & Docs** | Split monolithic files (`db.ts`, `EditBillModal`, `SettleBillModal`, `BillingContext`) if approved (Q7); handle old `0001..0017` per Q6; replace `.eslintrc.cjs` with ESLint v9 flat config; stop `tests/03`/`04` from dirtying tracked `docs/`; add Vitest + RTL component/security tests; update CI workflow (`ui-ux/redesign`, `main`, `pull_request`); optionally add Sentry (Q8) & `/book` prep (Q9); rewrite `README.md` & clean duplicate `TCN_*.md` + audit PNG/JSON bloat (Q17). | `src/services/*`, `src/features/billing/*`, `.eslintrc.cjs`, `eslint.config.js`, `package.json`, `.github/workflows/ci.yml`, `tests/*`, `README.md`, `docs/*` | **Low–Med** | Refactoring imports across features must preserve 100% existing behavior & test suites; moving docs/PNGs must not break links user needs. | **1–2 d** |

---

## 3. QUESTION FORM

Tick one option per question (or edit `[x]` and add notes). Recommended answers are pre-marked with `[x] ... ⭐ RECOMMENDED`.

Q1. Have you exported a fresh Supabase backup (`ruzdhrnltaftxtkgymtk`) and rotated the exposed `21st_sk_****` key?
Why it matters: Database integrity changes (`Phase 5/6`) and deleting static fallback artifacts must never happen without a verified restore point, and the leaked `21st_sk_****` key is in git history.
- [ ] Already done — ready for DB/migration changes now
- [x] Not yet — I will do these before Phase 5/6, so start with safe client/UI Phases 0–4 first ⭐ RECOMMENDED (lets us ship immediate bugfixes safely while you complete backups & key rotation)
- [ ] Skip backup / keep keys (NOT advised)
My answer / notes: ______

Q2. Is the app live with real staff and customers right now, and how many devices connect simultaneously?
Why it matters: Active live floor usage determines whether auth/schema transitions must use zero-downtime staged rollout instead of a maintenance window.
- [ ] Dev/staging only — no live floor traffic yet
- [x] Live in club with 2–4 devices (e.g., counter PC + floor phone/tablet) ⭐ RECOMMENDED (matches dual counter/mobile layout & duplicate concurrent invoice evidence in `HEALTH_REPORT.json`)
- [ ] Live across 5+ devices or multiple locations
My answer / notes: ______

Q3. Which phases should we execute right now vs defer for later?
Why it matters: Scoping Phases 0–4 delivers rapid UX, stability, and security wins in one clean sprint before heavy DB/Auth cutover or file refactors.
- [ ] Run ALL Phases 0–7 continuously (pausing only at your manual DB/Auth steps)
- [x] Run Phases 0–4 first, verify on build/preview, then proceed to Phases 5–7 after my DB & Auth confirmations ⭐ RECOMMENDED (safest incremental rollout for a live venue app)
- [ ] Run Quick Wins only (Phases 0–2)
My answer / notes: ______

Q4. What login method should staff & admin use after security hardening (Phase 6)?
Why it matters: Real Postgres Row Level Security (`202612160002`) cannot distinguish staff vs admin or block anonymous users until every client carries a real Supabase Auth JWT.
- [ ] Standard Supabase Auth Email + Password / Google OAuth per staff & admin account
- [x] Keep fast 4-digit keypad UI in the club, backed by a lightweight Edge Function PIN-to-Supabase-JWT login (with unique accounts per role/terminal) ⭐ RECOMMENDED (preserves zero-friction 4-digit touchscreen keypad speed while issuing real expiring JWTs for RLS)
- [ ] Keep client-side PIN auth (`localStorage`) for now and defer Phase 6 server RLS
My answer / notes: ______

Q5. What should we do with the ~82 MiB of unused `.mp4` videos and duplicate PNGs in `public/images/` and `images/`, plus converting the 2 active `TableCard` photos to WebP?
Why it matters: Vercel bundles all of `public/` into every deployment (~83.4 MiB `dist/`), slowing loads and PWA storage without serving any active feature.
- [ ] Keep all files as-is inside `public/images/` and `images/`
- [x] Remove unreferenced `.mp4`s and duplicate root `images/`, and convert the 2 active `TableCard` images to `<100 KB` WebP ⭐ RECOMMENDED (cuts deploy footprint by ~95% and fixes 2.38 MB mobile PNG lag)
- [ ] Keep 1–2 specific videos/assets externally and remove only duplicates (specify in notes)
My answer / notes: ______

Q6. What should happen to the unapplied v2 migrations (`0001..0017`), `supabase/seed.sql`, `rls_and_billing.sql`, and dormant Edge Functions (`supabase/functions/*`)?
Why it matters: Two competing schemas confuse contributors, and the dormant Edge Functions contain critical webhook/auth bypasses if deployed.
- [ ] Harden and keep them as-is for a planned future v2 rewrite
- [x] Archive `0001..0017` + unused `supabase/functions/*` into an explicit `_legacy_v2_archive/` folder (or delete if already undeployed) after hardening/disabling any live Edge Functions ⭐ RECOMMENDED (removes security ambiguity & keeps repo focused on the live hardened schema)
- [ ] Delete them completely right away
My answer / notes: ______

Q7. Is it okay to split large monolithic files (`src/services/db.ts` 1536L, `BillingContext.tsx` 1052L, `EditBillModal.tsx` 1073L, `SettleBillModal.tsx` 989L)?
Why it matters: Breaking up 1,000-line files reduces regressions and improves maintainability, though git diffs will touch more files.
- [x] Yes, split them cleanly in Phase 7 after behavior & tests are locked in ⭐ RECOMMENDED (keeps Phases 0–4 diffs tight and surgical, then refactors safely under test coverage)
- [ ] Yes, split them early during Phases 1–4
- [ ] No, keep current file layout and only extract small helper functions
My answer / notes: ______

Q8. Should we add Workbox (`vite-plugin-pwa`) for offline asset precaching and/or Sentry browser error monitoring?
Why it matters: Manual `public/sw.js` does not precache lazy Vite JS chunks (so unvisited screens fail offline), and client crashes currently stay trapped inside each device's browser.
- [ ] Add BOTH `vite-plugin-pwa` (Workbox) and Sentry SDK
- [x] Add `vite-plugin-pwa` offline precaching + lightweight Supabase/custom error log table (or free Sentry tier only if you supply DSN) ⭐ RECOMMENDED (gives true offline resilience for lazy routes with zero paid vendor lock-in)
- [ ] Neither — keep manual `sw.js` and local `logger.ts` only
My answer / notes: ______

Q9. Are you planning to launch a public customer self-booking page (`/book`) soon?
Why it matters: Adding public URLs changes routing (React Router vs state tabs), `robots.txt` (`Disallow: /`), SEO metadata, and requires Turnstile + public booking APIs.
- [ ] Yes, `/book` should be built in this roadmap
- [x] Not right now — focus strictly on making the internal club POS/operations portal fast, bug-free, and secure ⭐ RECOMMENDED (keeps scope crisp; we will still fix `<main>`, canonical/OG meta, and URL tab hygiene)
- [ ] Later this quarter (prepare URL routing hooks now, keep `/book` unbuilt)
My answer / notes: ______

Q10. What target overall review score are we aiming for: `8 / 10` or `9 / 10`?
Why it matters: `8 / 10` is achievable once core bugs, security bypasses, RLS, indexes, and asset bloat are fixed; `9 / 10` additionally requires modular splitting, full React/E2E/SQL CI suites, Workbox PWA, and complete docs/monitoring.
- [ ] Target `8 / 10` (high reliability & security, faster delivery, minimal refactoring)
- [x] Target `9 / 10` (execute Phases 0–7 systematically to reach industry production standards) ⭐ RECOMMENDED (clean architecture, full test coverage, and zero leftover technical debt)
- [ ] Specific score or priority focus only
My answer / notes: ______

Q11. What parts of the app must NOT change in look or behavior?
Why it matters: Protects mission-critical workflows that your staff and thermal printers already rely on every day.
- [x] Keep current Brex Light colors & visual design (`#FF5900`/`#C44200`/`#F3F3F7`) ⭐ SELECTED
- [ ] Keep 58mm/80mm thermal receipt format (`printReceipt.ts`)
- [ ] Keep 5-tab mobile bottom navigation layout
- [x] Keep per-minute table pricing formula (`utils/timer.ts`) ⭐ SELECTED
My answer / notes: Selected Brex Light colors/visual design & per-minute pricing formula via interactive option picker.

Q12. *(Project-Specific)* Table pricing formula: keep per-minute calculation ([utils/timer.ts](file:///e:/The-Q-Nation/src/utils/timer.ts)) OR switch to PRD 60-min minimum + 15-min rounding blocks ([TCN_PRD.md](file:///e:/The-Q-Nation/docs/TCN_PRD.md))?
Why it matters: Live code currently bills exact elapsed minutes (after `minMinutes`), whereas `TCN_PRD.md` specifies 15-minute block rounding — changing this directly affects customer prices.
- [x] Keep current live per-minute pricing math in `utils/timer.ts` untouched ⭐ RECOMMENDED (avoids unexpected price changes for current club customers; update docs to match reality)
- [ ] Switch to 60-min minimum + 15-minute upward block rounding
My answer / notes: ______

Q13. *(Project-Specific)* How should we handle the 6 duplicate invoice numbers already in production (`TCN-2026-1063`, `1147`, `1190`, `1250`, `1297`, `1416` per `HEALTH_REPORT.json`) before enabling `UNIQUE(invoice_number)` in `202612160001`?
Why it matters: Adding a full `UNIQUE` index (`202612160001`) will fail on Supabase if those 6 duplicate strings stay identical.
- [x] Keep historical rows untouched visually OR suffix the 2nd occurrence with `-DUP2` after owner check, and enforce server `rpc_next_invoice_number()` going forward ⭐ RECOMMENDED (matches [DB_MIGRATION_RUNBOOK.md §1.3](file:///e:/The-Q-Nation/docs/audit/DB_MIGRATION_RUNBOOK.md#L48-L56) and guarantees zero future collisions)
- [ ] Add a partial unique index only for new bills created after deployment date (leaves old 6 duplicates untouched)
- [ ] Investigate manually before any unique constraint
My answer / notes: ______

Q14. *(Project-Specific)* Custom discounts at checkout ([SettleBillModal.tsx:660](file:///e:/The-Q-Nation/src/features/billing/SettleBillModal.tsx#L660) & [SettleCafeBillModal.tsx:524](file:///e:/The-Q-Nation/src/features/cafe/SettleCafeBillModal.tsx#L524)): when should an Admin PIN be required?
Why it matters: Currently `Edit Bill` requires Admin PIN, while Staff can type any ₹0–100% custom discount right above it with zero approval.
- [x] Require Admin PIN whenever `customDiscount > 0` (when logged in as Floor Staff), and clamp inputs to `[0, subtotal]` ⭐ RECOMMENDED (closes free-discount leakage immediately while keeping Admin checkout frictionless)
- [ ] Allow Floor Staff to apply up to ₹50 discount without PIN; require Admin PIN above ₹50
- [ ] Keep custom discounts unrestricted for Floor Staff (only clamp `>= 0` so bills aren't inflated)
My answer / notes: ______

Q15. *(Project-Specific)* Floor Staff visibility & permissions on Dashboard Revenue KPIs, `Edit` Bill, and `Clear All` Bookings: what should Staff see/do?
Why it matters: Currently Staff can see total venue revenue on Dashboard ([DashboardOverview.tsx:69](file:///e:/The-Q-Nation/src/features/dashboard/DashboardOverview.tsx#L69)) and wipe all Bookings ([BookingManager.tsx:256](file:///e:/The-Q-Nation/src/features/tables/BookingManager.tsx#L256)), violating `TCN_PRD.md §2`.
- [x] Hide `Clear All Bookings` from Staff & enforce Admin PIN on `Edit`/`Void` (matching Billing), AND hide daily/overall venue revenue KPIs for Floor Staff ⭐ RECOMMENDED (prevents accidental wipes & aligns with PRD privacy rule)
- [ ] Block `Clear All Bookings` for Staff, keep daily revenue KPIs visible to Staff
- [ ] Keep `Clear All Bookings` available to Staff with confirmation dialog
My answer / notes: ______

Q16. *(Project-Specific)* `DatabaseSettings` runtime `localStorage` override (`tcn_live_db_url` / `tcn_live_db_key` in [supabaseClient.ts:19](file:///e:/The-Q-Nation/src/services/supabaseClient.ts#L19)): keep editable in Admin UI or lock to Vercel env vars in production?
Why it matters: Storing DB URL/key overrides in browser `localStorage` lets a compromised tab redirect database calls, though admins may use it for emergency switching.
- [ ] Keep editable for Admins as-is
- [x] Restrict URL/key override to development (`import.meta.env.DEV`) or explicit read-only status display in production builds ⭐ RECOMMENDED (prevents accidental or malicious client-side DB redirection in prod)
- [ ] Remove UI editor completely
My answer / notes: ______

Q17. *(Project-Specific)* What should we do with the ~1.4+ MiB of old JSON metrics (`baseline-metrics.json`, `lighthouse-after.json`, `after-metrics.json`) + 450+ generated screenshots in `docs/`, plus duplicate/contradictory docs (`README.md`, `docs/TCN_DESIGN.md`, duplicate `TCN_PRD.md`/`TCN_TRD.md`)?
Why it matters: Keeps git lean and ensures any developer reading `README.md` or `docs/` gets accurate instructions instead of conflicting specs.
- [ ] Keep all historical screenshots and docs untouched
- [x] Keep only concise summaries (`AUDIT_REPORT.md`, `FINAL_SUMMARY.md`, `REVIEW_REPORT.md`, `IMPLEMENTATION_PLAN.md`), purge heavy JSON/PNG dumps from tracking, remove duplicate `TCN_*.md` copies, and update `README.md` to match the real stack ⭐ RECOMMENDED (massive repo hygiene gain with zero loss of decision history)
- [ ] Only update `README.md`; keep screenshots and JSON logs
My answer / notes: ______

---

## 4. MY MANUAL TASKS (Owner-Only Checklist)

These actions require your Supabase/Vercel/GitHub credentials and must be performed directly by you (never shared in chat):

- [ ] **1. Full Database Backup (Before Phase 5/6):** In **Supabase Dashboard (`ruzdhrnltaftxtkgymtk`) -> Database -> Backups / SQL Export** (or `pg_dump --format=custom`), download a fresh snapshot of `bills`, `bookings`, `customers`, `game_sessions`, `game_tables`, `orders`, and `menu_items`, and export `pg_dump --schema-only` to confirm exact live tables/policies/functions.
- [ ] **2. Rotate Leaked Credentials & Check Dev `.env.local`:**
  - Revoke & regenerate the `21st.dev` API key (`21st_sk_****`) exposed in commit `939075b` and store it only as an OS/local environment variable `TWENTYFIRST_API_KEY`.
  - Remove `SUPABASE_SERVICE_ROLE_KEY` (`sb_secret_****`) from `.env.local` unless needed exclusively by local Supabase CLI scripts; plan `anon`/`service_role` review once RLS locks public access in Phase 6.
- [ ] **3. Scrub Git History (Recommended if repo will be shared/public):** Use `git filter-repo` or BFG Repo-Cleaner to purge commits `939075b` / `9607a48` literal credentials from remote git history, then force-push with team coordination.
- [ ] **4. Inspect & Clean Duplicate Invoices + Run Additive Integrity SQL (Phase 5):**
  - Run the read-only duplicate query from [DB_MIGRATION_RUNBOOK.md §1.1](file:///e:/The-Q-Nation/docs/audit/DB_MIGRATION_RUNBOOK.md#L25-L36) in Supabase SQL Editor.
  - Resolve the 6 duplicates per Q13, execute [202612160001_additive_integrity.sql](file:///e:/The-Q-Nation/supabase/migrations/202612160001_additive_integrity.sql), and then create `idx_bills_invoice_number_unique`.
- [ ] **5. Check Deployed Edge Functions & Secrets (Phase 6):** Run `supabase functions list` against project `ruzdhrnltaftxtkgymtk`. If unused (`payments-*`, `public-booking-*`, `admin-create-staff`), undeploy them immediately until hardened; if needed, configure Supabase secrets (`RAZORPAY_*`, `TURNSTILE_SECRET_KEY`, `ALLOWED_ORIGIN`, `PIN_LOGIN_SECRET`).
- [ ] **6. Enable Supabase Auth & Execute RLS Contract SQL (Phase 6):**
  - Execute Expand Phase of [202612160002_auth_rls_hardening.sql](file:///e:/The-Q-Nation/supabase/migrations/202612160002_auth_rls_hardening.sql).
  - Provision operator accounts in **Supabase Dashboard -> Authentication -> Users** and insert their `user_id` + role (`admin`/`staff`) into `public.tcn_staff_profiles`.
  - Verify Phase 6 client build logs in with a real JWT **first**, then run the commented Contract Phase block in `202612160002` to drop `FOR ALL TO public`.
- [ ] **7. Verify Vercel Env Vars & Live Deployment Headers:** Confirm `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set in Vercel Project Settings (Production & Preview), check `curl -I <prod-url>` after deploy to verify [vercel.json](file:///e:/The-Q-Nation/vercel.json) CSP/XFO/HSTS headers, and run an online `npm audit` on a connected machine.

---

## 5. ROLLBACK PLAN

1. **Git Branch Isolation:**
   - Before touching code, create a dedicated branch `fix/council-audit` from `main @ 9f36c91` (tag `pre-ui-refinement` already preserves `9f36c91`).
   - `main` stays untouched until you test Preview / local build (`npm run build && npm test && npm run test:e2e`) and merge.
2. **Per-Phase Atomic Commits & Code Rollback:**
   - Every phase creates small, logical commits (`fix(security): ...`, `fix(perf): ...`).
   - **Undo any single phase in seconds:** `git revert <commit-sha..commit-sha>` cleanly reverses that phase without losing work in other phases.
   - **Emergency full code reset:** `git checkout main` and redeploy `9f36c91` (or click **Instant Rollback** in Vercel Dashboard to the prior deployment).
3. **Database Rollback (Phases 5 & 6):**
   - **Phase 5 (`202612160001`):** Additive columns (`rate_per_minute`, `bills.updated_at`) are harmless to keep; drop indexes/RPCs/constraints safely using the exact `ROLLBACK SQL` in [DB_MIGRATION_RUNBOOK.md §1.4](file:///e:/The-Q-Nation/docs/audit/DB_MIGRATION_RUNBOOK.md#L58-L73).
   - **Phase 6 (`202612160002`):** If any floor terminal gets 401/403 after dropping public policies, run the emergency Contract rollback block in [DB_MIGRATION_RUNBOOK.md §2.2](file:///e:/The-Q-Nation/docs/audit/DB_MIGRATION_RUNBOOK.md#L88-L100) to restore access immediately while fixing operator credentials, or restore from your **Manual Task #1** snapshot.
4. **Service Worker / Cache Recovery:** Any SW/PWA update bumps `CACHE_NAME` in `public/sw.js` (or precache revision in Workbox) so clients purge stale cached assets automatically on reload.

---

## 6. APPROVAL BLOCK

*(Owner selections Q1–Q17 recorded above and approved in chat.)*

- [ ] I approve starting with all recommended (⭐) answers
- [x] I approve with my edited answers above

Status: PHASES 0-4 COMPLETE (AWAITING OWNER MANUAL TASKS FOR PHASES 5-7)

---

## 7. Execution Progress Log *(Updated After Approval Only)*

- [x] **Phase 0**: `8d6fe70` — Branch creation & safe baseline hygiene (`.gitignore`, `clearAllStorageData()`, deleted dead `EditBillAmountModal.tsx` & `useEscapeKey.ts`)
- [x] **Phase 1**: `99ab269` — Client security & billing bypass fixes (wallet `customerId` + split validation, removed `alert()` in settlement, Admin PIN check in `softDeleteSession`/`softDeleteOrder`, `isAdmin` guards on `updateBillDetails`/`clearAllBookings`/`deleteCustomer` + UI, custom discount Admin PIN + `[0, subtotal]` clamping in `SettleBillModal` & `SettleCafeBillModal`)
- [x] **Phase 2**: `25021ef` — 1-second timer fix (`useLiveTick`), modal stability (`Modal.tsx` `onCloseRef`, `SettleCafeBillModal` `wasOpenRef`, `OrderCart` `useMemo`), pure `CustomerContext` wallet updaters, `ManualNotebookEntryModal` bill handoff, real `SystemHeader` sync + paused count, dev-only DB overrides & mount-only probe, `db.ts` sync truth + partial `PGRST204` retry
- [x] **Phase 3**: `6f265a2` — UX polish & A11y (`LoginScreen` `<main>` + keyboard PIN, CSP-clean PDF export & `BookingManager` error alert, `ErrorBoundary` inline feedback, zero remaining `alert()` calls, `printReceipt` iframe cleanup, `InvoiceReceipt` clipboard `try/catch`, dynamic chart `tableConfigs`, full `CafeMenuStudio` categories & accurate 12-item reset copy, dynamic venue name in `AdminTableUsageTracker`)
- [x] **Phase 4**: Performance assets, fonts, PWA precache & query windowing (`pool-table.webp` 70.5 KB + `snooker-table.webp` 69.4 KB, deleted unused `.mp4`/PNG media in `public/images/` & `images/`, CSP-safe deferred Inter font stylesheet loading in `index.html` + `src/main.tsx`, Vite `tcnServiceWorkerPrecachePlugin()` populating hashed bundle assets in `dist/sw.js`, `db.ts` bounded `.limit()` queries, `useIsDesktop` single-branch rendering in `TransactionHistory`/`BookingManager`/`CafeMenuStudio` + 25-row bill pagination, localhost loopback-only override preservation for local E2E in `supabaseClient.ts`)
- [ ] **Phase 5**: Deferred — awaiting owner Supabase backup, key rotation & duplicate invoice cleanup
- [ ] **Phase 6**: Deferred — awaiting owner Supabase Auth / Edge PIN-to-JWT prerequisites
- [ ] **Phase 7**: Deferred — scheduled after Phases 5–6 per approved Q3/Q6/Q7
