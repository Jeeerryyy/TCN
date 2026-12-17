# Codebase Audit & Architecture Review Report — The Cue Nation Operations Suite

**Target Repository:** `e:\The-Q-Nation` (`the-cue-nation-suite` `v2.4.0`, branch `ui-ux/redesign`, commit `9f36c91`)  
**Audit Method:** 4-Stage Council Review (Stage 0 Full Recon -> Stage 1 Independent 6-Reviewer Audit -> Stage 2 Anonymous Peer Critique -> Stage 3 Chairman Synthesis)  
**Scope & Assumptions:**
- This report audits the live application on branch `ui-ux/redesign` as it stands on disk, without modifying any application code.
- Third-party AI agent tooling under `.agents/skills/` is excluded from runtime feature audits and noted only where repository bloat/config (`mcp_config.json`) affects maintainability.
- Because no live production database, hosting server, Deno runtime, or external `npm audit` network calls were executed in this read-only local review, live server behaviors are explicitly marked **Unverified** with exact verification instructions.
- Real credentials from `.env.local` and git history are masked (`sb_secret_****`, `sb_publishable_****`, `21st_sk_****`).

---

## 1. Project Snapshot

The Cue Nation Operations Suite is a **Point of Sale (POS) and club management web app** (built as an installable Progressive Web App) for running a billiards/snooker hall and café: live table timers, advance bookings, kitchen order tickets (KOT), itemized billing, customer prepaid wallets, and revenue analytics.  
**Tech Stack:** React 18, TypeScript (`strict: true`), Vite 6, Tailwind CSS 3, Recharts, Lucide icons, and `@supabase/supabase-js` (`v2.118.0`), deployed statically to Vercel (`vercel.json`) with a hand-written Service Worker ([public/sw.js](file:///e:/The-Q-Nation/public/sw.js)).  
**How It Works:** All app screens are switched via React state inside [src/App.tsx](file:///e:/The-Q-Nation/src/App.tsx), wrapped in six React Contexts (`Toast`, `Auth`, `Table`, `Cafe`, `Customer`, `Billing`). Browser state persists locally in `localStorage` and syncs directly to a flat Supabase PostgreSQL schema ([supabase/full_schema_setup.sql](file:///e:/The-Q-Nation/supabase/full_schema_setup.sql)) via browser PostgREST calls, 20s/4s polling loops, and Supabase Realtime WebSockets in [src/services/db.ts](file:///e:/The-Q-Nation/src/services/db.ts).  
**Critical Structural Catch:** The repo actually contains **two completely different architectures**: the simple flat schema the live frontend uses, plus 17 unapplied normalized SQL migrations (`0001..0017`) and 8 unused Deno Edge Functions ([supabase/functions](file:///e:/The-Q-Nation/supabase/functions/payments-webhook/index.ts)) from an unfinished v2 rewrite.

---

## 2. Scorecard Table

*(Scoring scale: `5` = average, `7` = good, `9–10` = exceptional. Overall weighted formula = **Core 70%** + **Others 30%**.)*

| Group | Criterion | Weight | Score /10 | One-Line Verdict |
|---|---|---:|---:|---|
| Core | **1. User Experience** | 15% | **5.5 / 10** | Great mobile bottom-sheet flow, but a 1-second timer tick steals modal focus/resets checkout forms and native `alert()` dialogs break UX. |
| Core | **2. User Interface** | 10% | **7.0 / 10** | Crisp Brex-style visual hierarchy and AA contrast tokens, slightly let down by duplicate responsive DOM tables and legacy brand strings. |
| Core | **3. Performance / Optimization** | 15% | **4.5 / 10** | Good route code-splitting, severely dragged down by ~82 MiB of unused static videos/large PNGs, 1s global re-renders, and unindexed `SELECT *` polling. |
| Core | **4. Security** | 15% | **2.5 / 10** | Good browser security headers and CSV escaping, critically undermined by wide-open `public` database policies, browser-only PIN auth, billing/clear bypasses, and unauthenticated Edge Functions. |
| Core | **5. Production Quality** | 15% | **4.0 / 10** | Strict TypeScript passes cleanly, yet live schema drift drops columns, duplicate invoices already exist in DB, wallet logs aren't cloud-synced, and CI ignores this branch. |
| Others | **6. Code Quality** | 5% | **4.5 / 10** | Clean types and zero `any` suppressions, weighed down by two conflicting architectures, 1,000+ line God files, StrictMode bugs, and dead modules. |
| Others | **7. Accessibility** | 5% | **7.5 / 10** | Strong AA contrast ratios, 44px touch targets, ARIA modal focus trap, and reduced-motion CSS, hurt by 1s focus-reset regression and keyboardless login. |
| Others | **8. Scalability** | 3% | **3.0 / 10** | Unbounded full-table `SELECT *` polls every 20s/4s across 4 contexts, zero custom live DB indexes, client-side invoice races, and overloaded JSON columns will choke at scale. |
| Others | **9. Reliability / Error Handling** | 5% | **4.0 / 10** | Has an offline retry queue and crash backup export, yet DB failures falsely show green `"Live connected"`, "Wipe Storage" leaves data intact, and several failures fail silently. |
| Others | **10. Testing** | 4% | **4.5 / 10** | All 20 unit/service mock tests in `npm test` pass cleanly, but CI skips E2E/DOM suites, UI tests bypass real auth, and live Postgres SQL tests cannot run locally. |
| Others | **11. SEO** | 2% | **4.5 / 10** | Good OpenGraph/Twitter tags and intentional `robots.txt` block (`Disallow: /`) for a private ops portal, with no indexable path URLs or sitemap for public booking later. |
| Others | **12. Maintainability** | 3% | **4.0 / 10** | Orphaned v2 migrations/functions, broken ESLint config, duplicate specs, and ~1.4 MiB of committed audit logs make safe changes confusing. |
| Others | **13. Documentation** | 3% | **3.5 / 10** | Rich internal docs exist, but `README.md`, `docs/TCN_DESIGN.md`, and `docs/PROGRESS.md` contradict the actual running code and each other. |
| **Total** | **Weighted Overall Score** | **100%** | **4.6 / 10** | **Exact weighted calculation: `4.56 / 10` (`4.6 / 10`). Solid front-desk UI wrapped around unsafe backend security, heavy static media bloat, and fragile state syncing.** |

---

## 3. Detailed Audit per Criterion

### Core 1: User Experience — `5.5 / 10`

**Why this score**  
On phones and tablets, staff can open tables, add drinks, settle bills, and manage reservations cleanly thanks to mobile bottom sheets ([Modal.tsx](file:///e:/The-Q-Nation/src/components/ui/Modal.tsx#L98-L150)), sticky action footers above mobile keyboards, smart customer auto-complete ([CustomerAutoSuggestInput.tsx](file:///e:/The-Q-Nation/src/components/ui/CustomerAutoSuggestInput.tsx)), and double-booking conflict alerts ([BookingManager.tsx](file:///e:/The-Q-Nation/src/features/tables/BookingManager.tsx#L140-L170)). However, real-world typing flows suffer from a severe 1-second focus-reset bug, the PIN login screen blocks physical keyboards, blocking browser `alert()` popups interrupt checkout, and several header/admin buttons mislead users.

**Problems found**
- 🟠 **High — Open modals steal focus every second and wipe Café checkout inputs while typing** ([TableContext.tsx:96-103,628](file:///e:/The-Q-Nation/src/context/TableContext.tsx#L96-L103), [Modal.tsx:30-72](file:///e:/The-Q-Nation/src/components/ui/Modal.tsx#L30-L72), [OrderCart.tsx:42,364](file:///e:/The-Q-Nation/src/features/cafe/OrderCart.tsx#L361-L376), [SettleCafeBillModal.tsx:77-111](file:///e:/The-Q-Nation/src/features/cafe/SettleCafeBillModal.tsx#L77-L111)). *Technical term:* **Effect cleanup / referential instability** (when a parent re-renders and creates a brand-new function or array, React thinks props changed and re-runs effects). *Impact:* Because `TableContext` ticks `tickCounter` every 1,000 ms without memoizing its Provider value, `OrderCart`, `BookingManager`, and `TableFloorPlan` re-render every second. This passes a fresh `onClose` function to `Modal.tsx` (triggering `previousFocusRef.current?.focus()` cleanup every second) and passes a fresh `cartItems={cart.map(...)}` array to `SettleCafeBillModal`, resetting `paymentMethod` back to `'upi'`, wiping discounts, and clearing cash received once per second while cashiers type!
- 🟠 **High — PIN lock screen ignores physical keyboards** ([LoginScreen.tsx:179-216](file:///e:/The-Q-Nation/src/features/auth/LoginScreen.tsx#L179-L216)). Desktop cashiers cannot type `0–9`, `Backspace`, or `Clear` on a physical keyboard/numpad and must mouse-click every digit. *Unverified* whether staff on tablets prefer touch only, though desktop usage clearly suffers.
- 🟠 **High — Native `alert()` popups freeze the browser UI & manual bill receipt preview fails on first save** ([BillingContext.tsx:397,702](file:///e:/The-Q-Nation/src/context/BillingContext.tsx#L394-L400), [exportBookings.ts:143,495](file:///e:/The-Q-Nation/src/utils/exportBookings.ts#L143), [TransactionHistory.tsx:430-435](file:///e:/The-Q-Nation/src/features/billing/TransactionHistory.tsx#L427-L435)). `BillingContext` uses raw browser `alert()` instead of `ToastContext`, which breaks standalone PWA immersion. In `TransactionHistory.tsx:431`, `onSuccess={(billId) => bills.find(...)}` searches the *old* React state before `addManualBill`'s `setBills` finishes updating, so the receipt modal silently fails to pop up after adding a notebook entry.
- 🟡 **Medium — Sync badge lies when backend errors, and active table counts disagree** ([db.ts:613-648](file:///e:/The-Q-Nation/src/services/db.ts#L613-L648), [SystemHeader.tsx:77,118-152](file:///e:/The-Q-Nation/src/components/layout/SystemHeader.tsx#L77), [DashboardOverview.tsx:57](file:///e:/The-Q-Nation/src/features/dashboard/DashboardOverview.tsx#L57)). When Supabase fails (`error` or network exception), `fetchTables()` sets status to `'connected'` (`"Live connected"` / `"Using cached tables"`), showing a bright green **`Synced`** badge during an outage. Also, the top bar counts only `occupied` tables (`SystemHeader.tsx:77`) while Dashboard KPIs count `occupied || paused` (`DashboardOverview.tsx:57`), confusing staff with `2/6` vs `3/6` side by side.
- 🟡 **Medium — Header "Sync" refresh button discards data, and DB settings probes on every keystroke** ([SystemHeader.tsx:41-57](file:///e:/The-Q-Nation/src/components/layout/SystemHeader.tsx#L41-L57), [DatabaseSettings.tsx:51-62](file:///e:/The-Q-Nation/src/features/admin/DatabaseSettings.tsx#L51-L62)). Clicking the header refresh spinner calls `dbService.fetch*()` but throws away all returned arrays instead of updating contexts. Meanwhile, typing into Database URL/Key inputs triggers live connection test requests on every single keystroke.
- 🟡 **Medium — URL state isn't synced on navigation, and billing rules conflict with docs** ([App.tsx:106-119](file:///e:/The-Q-Nation/src/App.tsx#L106-L119), [utils/timer.ts:46-78](file:///e:/The-Q-Nation/src/utils/timer.ts#L46-L78), [CafeMenuStudio.tsx:185,214,320-343,681](file:///e:/The-Q-Nation/src/features/cafe/CafeMenuStudio.tsx#L320-L343)). Pressing the browser Back button leaves the app instead of returning to the previous tab (`?tab=` only reads on initial mount). Also `CafeMenuStudio`'s filter pills only show `All Items` & `Beverages` while its copy says `"6 Beverages"` even though `INITIAL_MENU_ITEMS` seeds 12 multi-category items.
- 🟢 **Low — Split payment inputs accept negative numbers** ([SettleBillModal.tsx:756-776](file:///e:/The-Q-Nation/src/features/billing/SettleBillModal.tsx#L756-L776), [SettleCafeBillModal.tsx:485-509](file:///e:/The-Q-Nation/src/features/cafe/SettleCafeBillModal.tsx#L485-L509)). Neither modal enforces `min="0"` on split share inputs.

**How to fix**
1. Move `onClose` inside `Modal.tsx` into a `useRef` (`onCloseRef.current = onClose`) so `[isOpen]` is the only dependency of the focus effect, preventing 1-second focus hijacking.
2. Stabilize `SettleCafeBillModal` initialization so it resets only on `isOpen` transition (from `false -> true`) or `order?.id` change, not when parent arrays re-render:
```tsx
// In Modal.tsx: avoid re-running focus trap when parent passes a new inline onClose
const onCloseRef = useRef(onClose);
onCloseRef.current = onClose;
useEffect(() => {
  if (!isOpen) return;
  // ... register keydown calling onCloseRef.current()
}, [isOpen]);
```
3. Add a `window` `keydown` handler in `LoginScreen.tsx` for `'0'..'9'`, `'Backspace'`, and `'Escape'`/`'c'`, replace all 5 `alert()` calls with `ToastContext` / inline banners, fix `addManualBill` receipt lookup by returning/passing the newly created `Bill` object directly, and pass real refresh callbacks to `SystemHeader` Sync.

**What would raise this score to 9–10**  
Zero 1-second focus/form resets, keyboard PIN login, truthful offline/error sync banners, real browser-history routing (`Back` button navigates tabs), and verified usability testing with real floor staff on mobile & counter tablet during peak hours.

---

### Core 2: User Interface — `7.0 / 10`

**Why this score**  
The `ui-ux/redesign` branch delivered a very clean light fintech look (`#F3F3F7` canvas, `#FFFFFF` elevated surfaces, `#15191E` primary ink, darkened `#C44200` action orange for `5.09:1` white-text contrast), consistent concentric rounded corners (`16px` mobile sheets -> `12px`/`8px` cards & buttons -> `6px` chips), tabular monospace digits (`tabular-nums slashed-zero`) on live timers and currency, and responsive navigation (`5`-tab mobile bar, `72px` tablet rail, `240px` desktop sidebar). Score is held back from 8–9 by legacy copy drift, hardcoded 6-table chart lists, duplicated mobile/desktop DOM tables, and uncleaned Tailwind/UI config leftovers.

**Problems found**
- 🟡 **Medium — Analytics chart hardcodes the original 6 tables** ([DashboardAnalyticsCharts.tsx:157-166](file:///e:/The-Q-Nation/src/features/dashboard/DashboardAnalyticsCharts.tsx#L157-L166)). Creating a 7th table in `Table Studio` works on the floor grid, yet individual table usage charts still only iterate hardcoded `tbl_p1..tbl_s3`. *(Positive contrast: `AdminTableUsageTracker.tsx:382` was updated to use dynamic `tables.length`.)*
- 🟡 **Medium — Legacy `"The Q Nation"` branding & outdated `"6 Beverages"` copy** ([AdminTableUsageTracker.tsx:775](file:///e:/The-Q-Nation/src/features/dashboard/AdminTableUsageTracker.tsx#L775), [CafeMenuStudio.tsx:185,214,681](file:///e:/The-Q-Nation/src/features/cafe/CafeMenuStudio.tsx#L185)). The printable maintenance sheet header prints `"The Q Nation"` instead of `"The Cue Nation"`, and `CafeMenuStudio` reset text claims `"6 Beverages"` while `initialMenu.ts` holds 12 items (`snacks`, `coffee`, etc.).
- 🟡 **Medium — Duplicated mobile cards + desktop table markup & generic `"Search"` placeholder** ([TransactionHistory.tsx:180,188-388](file:///e:/The-Q-Nation/src/features/billing/TransactionHistory.tsx#L180-L388), [BookingManager.tsx:419-599](file:///e:/The-Q-Nation/src/features/tables/BookingManager.tsx#L419-L599), [CafeMenuStudio.tsx:356-480](file:///e:/The-Q-Nation/src/features/cafe/CafeMenuStudio.tsx#L356-L480)). Both views render all rows twice (once inside `md:hidden` cards, once inside `hidden md:block` tables), adding unnecessary DOM bloat and visual maintenance overhead.
- 🟢 **Low — Unused `apple` palette keys in Tailwind config & mismatched `components.json` alias** ([tailwind.config.js:18-45](file:///e:/The-Q-Nation/tailwind.config.js#L18-L45), [components.json:16-18](file:///e:/The-Q-Nation/components.json#L16-L18)). `components.json` points to `@/lib/utils` which does not exist in `src/`.

**How to fix**
1. Derive `tableConfigs` in `DashboardAnalyticsCharts.tsx` dynamically from `useTables().tables` (with fallback to session `tableId`/`tableName`).
2. Update `AdminTableUsageTracker.tsx:775` to read `getReceiptConfig().venueName` (`"The Cue Nation"`) and dynamically list categories (`Array.from(new Set(menu.map(m => m.category)))`) in `CafeMenuStudio.tsx`.
3. Render only the active viewport layout via a media-query hook (or paginate rows before rendering) instead of doubling every invoice/booking node in the DOM.

**What would raise this score to 9–10**  
Dynamic chart series from live tables, 100% consistent branding across print/screen exports, paginated list virtualization instead of dual DOM trees, and zero leftover legacy tokens in `tailwind.config.js`.

---

### Core 3: Performance / Optimization — `4.5 / 10`

**Why this score**  
Route-level `React.lazy()` code splitting ([App.tsx:45-64](file:///e:/The-Q-Nation/src/App.tsx#L45-L64)) and Rollup `manualChunks` ([vite.config.ts:15-26](file:///e:/The-Q-Nation/vite.config.ts#L15-L26)) keep the main JavaScript entry lean (`157.79 kB` / `43.15 kB` gzip, verified via clean Vite build in this audit) and isolate Recharts (`543.02 kB`) out of startup. Polling also pauses on `LoginScreen` and backs off to `20s` when Realtime is healthy. However, an ~82 MiB static media folder, a 2.38 MB PNG downloaded on the main floor screen, a 1-second global React re-render loop, unbounded `SELECT *` polling with missing DB indexes, and render-blocking font CSS cause heavy main-thread lag (recorded [lighthouse-after.json](file:///e:/The-Q-Nation/docs/ui-ux/lighthouse-after.json) reports **`2,050 ms` Total Blocking Time** and `Performance: 0.71`).

**Problems found**
- 🔴 **Critical — ~82 MiB of unreferenced videos & duplicate oversized PNGs in `public/` and `images/`** (`public/` = **86,006,514 bytes / 82.02 MiB** across 39 files; `dist/` = **87,453,781 bytes / 83.40 MiB**; root `images/` = **18,395,292 bytes / 17.54 MiB**). Static grep confirms zero `.mp4` files are referenced anywhere in `src/`, yet 11 HD `.mp4` files (2 MB–7.5 MB each) copy into every Vercel production deploy. Meanwhile, [TableCard.tsx:177](file:///e:/The-Q-Nation/src/features/tables/TableCard.tsx#L176-L177) loads `/images/Cinematic Overhead Pool Table Scene.png` — a **2.38 MB raw PNG** — on mobile devices. *Impact:* Slow first Floor load over 4G, excessive Vercel static bandwidth, and bloated git clones.
- 🔴 **Critical — 1-second global `TableContext` re-render storm** ([TableContext.tsx:96-103,628-656](file:///e:/The-Q-Nation/src/context/TableContext.tsx#L96-L103), [useCustomerLookup.ts](file:///e:/The-Q-Nation/src/hooks/useCustomerLookup.ts)). *Technical term:* **Context value churn** (putting a 1s ticking state variable inside a shared Provider object forces every subscriber component to re-render 60 times a minute). Calling `setTickCounter` every `1000ms` inside `TableContext` re-renders `DashboardOverview`, `TableFloorPlan`, `BookingManager`, `OrderCart`, `SettleBillModal`, and `SystemHeader` every second, while none of the 4 data Providers wrap `value` in `useMemo`.
- 🟠 **High — Unbounded `SELECT *` queries across 4 polling contexts + missing live DB indexes** ([db.ts:608-730](file:///e:/The-Q-Nation/src/services/db.ts#L608-L730), [full_schema_setup.sql:1-241](file:///e:/The-Q-Nation/supabase/full_schema_setup.sql), [HEALTH_REPORT.json:13-60](file:///e:/The-Q-Nation/supabase-backup.local/HEALTH_REPORT.json#L13-L60)). Every 20s (or every **4s** whenever Realtime disconnects!), all four contexts re-download entire tables (`444` bills, `423` sessions, `263` bookings, `150` orders) with zero `.limit()` or date filters, and `full_schema_setup.sql` has zero B-tree indexes.
- 🟠 **High — Render-blocking Google Fonts CSS & unauthenticated Supabase JS boot** ([index.html:40-41](file:///e:/The-Q-Nation/index.html#L40-L41), [App.tsx:244-275](file:///e:/The-Q-Nation/src/App.tsx#L244-L275), [lighthouse-after.json](file:///e:/The-Q-Nation/docs/ui-ux/lighthouse-after.json)). Recorded Lighthouse flags `render-blocking-insight` (`~890 ms` estimated savings) from synchronous stylesheet loading and `unused-javascript` (`~195 KiB` saved) because all 4 data providers + `@supabase/supabase-js` (`227.08 kB`) execute before login.
- 🟡 **Medium — Service Worker only precaches 11 shell files and misses hashed Vite JS/CSS chunks** ([public/sw.js:8-20](file:///e:/The-Q-Nation/public/sw.js#L8-L20)). Notice [sw.js:104-106](file:///e:/The-Q-Nation/public/sw.js#L104-L106) was fixed to return `Response.error()` instead of `undefined`, but lazy feature chunks (`BookingManager-*.js`, `SettleBillModal-*.js`) that haven't been visited online yet will still fail offline because `vite-plugin-pwa`/Workbox manifest injection is not used.
- **Unverified runtime metrics:** Live **LCP**, **INP**, and **CLS** on real customer mobile networks and Vercel edge CDN are **Unverified** (recorded [lighthouse-after.json](file:///e:/The-Q-Nation/docs/ui-ux/lighthouse-after.json) ran locally against headless Chromium on `/` only, showing `FCP 1.5s`, `LCP 1.5s`, `TBT 2,050 ms`, `CLS 0.008`, `Perf 71/100`). Verify by deploying to a Vercel Preview URL and running PageSpeed Insights / Chrome Web Vitals trace across authenticated flows.

**How to fix**
1. Isolate the 1-second timer inside a tiny leaf component (`LiveSessionTimer`) or dedicated lightweight `TimerContext` instead of re-rendering `TableContext`:
```tsx
// Isolate 1s ticks inside the timer leaf so TableFloorPlan, Modals, and OrderCart never re-render every second
export const LiveSessionTimer: React.FC<{ session: TableSession }> = ({ session }) => {
  const [secs, setSecs] = useState(() => calculateElapsedSeconds(session));
  useEffect(() => {
    setSecs(calculateElapsedSeconds(session));
    if (session.status !== 'active') return;
    const id = setInterval(() => setSecs(calculateElapsedSeconds(session)), 1000);
    return () => clearInterval(id);
  }, [session.id, session.status, session.startTime, session.pausedAt, session.totalPausedDurationMs]);
  return <span className="font-mono tabular-nums">{formatDurationHMS(secs)}</span>;
};
```
2. Delete unused `.mp4` files and duplicate images from `public/images/` and `images/` (after confirming with the owner they aren't used externally), and convert the two active `TableCard` images to `<100 KB` WebP (`<picture>` / `.webp`).
3. Add date windows / `.limit()` + B-tree indexes ([202612160001_additive_integrity.sql:30-41](file:///e:/The-Q-Nation/supabase/migrations/202612160001_additive_integrity.sql#L30-L41)) so polling fetches recent active/today records rather than full lifetime history every 20s, and preload or self-host the Inter font (`@fontsource/inter`).

**What would raise this score to 9–10**  
`< 3 MiB` total `dist/`, `TBT < 200 ms`, `Lighthouse Perf >= 95`, event-driven Realtime sync without `SELECT *` polling, indexed queries, and memoized context selectors.

---

### Core 4: Security — `2.5 / 10`

**Why this score**  
Good client-side defensive basics exist: HTTP security headers in [vercel.json:6-16](file:///e:/The-Q-Nation/vercel.json#L6-L16) (`X-Frame-Options: DENY`, `nosniff`, `HSTS`, `CSP`), HTML escaping in receipts ([printReceipt.ts](file:///e:/The-Q-Nation/src/utils/printReceipt.ts)), CSV formula escaping ([exportBookings.ts:9-13](file:///e:/The-Q-Nation/src/utils/exportBookings.ts#L9-L13)), and redacted console logging ([logger.ts](file:///e:/The-Q-Nation/src/utils/logger.ts)). However, **these frontend defenses protect nothing at the database boundary** because live database RLS lets the public internet read/write/delete every table, authentication runs purely in `localStorage` with hardcoded factory PINs, staff can bypass PIN checks to void sessions/orders, clear all bookings, or apply free `'wallet'` bills / unlimited discounts, and orphaned Edge Functions allow forged webhooks and unauthenticated refunds.

**Problems found**
- 🔴 **Critical — Open anonymous database policies (`RLS`) across all 7 live tables** ([supabase/full_schema_setup.sql:211-229](file:///e:/The-Q-Nation/supabase/full_schema_setup.sql#L210-L229), [HEALTH_REPORT.json:2-10](file:///e:/The-Q-Nation/supabase-backup.local/HEALTH_REPORT.json#L2-L10)). *Technical term:* **RLS (Row Level Security)** = Postgres rules deciding which logged-in user can read or edit each database row. Every table uses `FOR ALL TO public USING (true) WITH CHECK (true);`, while [202612160002_auth_rls_hardening.sql](file:///e:/The-Q-Nation/supabase/migrations/202612160002_auth_rls_hardening.sql) remains `PREPARED FOR OWNER APPROVAL (NOT EXECUTED)`. *Impact:* Anyone who inspects the Vite app's network requests to grab `VITE_SUPABASE_URL` and the public `anon` key can download all 88 customer phone numbers/wallets and wipe all 444 bills directly via curl/Postman.
- 🔴 **Critical — Client-only authentication with hardcoded PINs (`8888`/`1234`) & bypassable lockouts** ([AuthContext.tsx:7-10,15-17,45-60,148](file:///e:/The-Q-Nation/src/context/AuthContext.tsx#L7-L60), [SecuritySettings.tsx:174,232,269,470](file:///e:/The-Q-Nation/src/features/admin/SecuritySettings.tsx#L170-L275), [LoginScreen.tsx:18-23,97-102](file:///e:/The-Q-Nation/src/features/auth/LoginScreen.tsx#L18-L23)). PINs are stored in plaintext in `localStorage` (`tcn_terminal_pins`), user sessions trust `localStorage.tcn_current_user.role`, `SecuritySettings` reveals plaintext PINs and resets defaults to `8888`/`1234` without verifying current Admin PIN, and the 5-attempt lockout lives in `sessionStorage` (cleared by opening a new browser tab).
- 🔴 **Critical — Multiple Staff Authorization & Billing Fraud Bypasses:**
  1. **Free Wallet Settlement Bug** ([BillingContext.tsx:394-400,699-705](file:///e:/The-Q-Nation/src/context/BillingContext.tsx#L393-L401)): Choosing `paymentMethod === 'wallet'` for a guest without `customerId` silently skips `deductWallet()` (`if (options.paymentMethod === 'wallet' && session.customerId)`), marking the invoice **`settled` with ₹0 collected**.
  2. **Unlimited / Negative Custom Discounts without Admin PIN** ([SettleBillModal.tsx:660-669](file:///e:/The-Q-Nation/src/features/billing/SettleBillModal.tsx#L658-L671)): While `Edit Bill` below demands `pins.admin`, the `Custom discount (₹)` input right above it lets Floor Staff zero out any bill (or type negative numbers to overcharge) with **zero Admin PIN**.
  3. **Ignored `_adminPin` on Soft Deletes** ([TableContext.tsx:450-455](file:///e:/The-Q-Nation/src/context/TableContext.tsx#L450-L455), [CafeContext.tsx:377-382](file:///e:/The-Q-Nation/src/context/CafeContext.tsx#L377-L382)): `softDeleteSession` and `softDeleteOrder` name their parameter `_adminPin` and never validate it against `pins.admin` (whereas `BillingContext.softDeleteBill:974` does).
  4. **Unrestricted `Clear All Bookings` for Staff** ([BookingManager.tsx:256-260](file:///e:/The-Q-Nation/src/features/tables/BookingManager.tsx#L256-L260), [TableContext.tsx:621-625](file:///e:/The-Q-Nation/src/context/TableContext.tsx#L621-L625)) + unguarded `CustomerContext.deleteCustomer:262` and `BillingContext.updateBillDetails:481`. Any Staff user can click `Clear All` on Bookings and erase remote bookings across all devices.
- 🔴 **Critical — Dormant Supabase Edge Functions have authentication & webhook signature bypasses** ([payments-webhook/index.ts:33,54-58](file:///e:/The-Q-Nation/supabase/functions/payments-webhook/index.ts#L33-L58), [payments-verify/index.ts:33,67-74](file:///e:/The-Q-Nation/supabase/functions/payments-verify/index.ts#L33-L74), [payments-refund/index.ts:20-85](file:///e:/The-Q-Nation/supabase/functions/payments-refund/index.ts#L20-L85), [payments-create-order/index.ts:20-115](file:///e:/The-Q-Nation/supabase/functions/payments-create-order/index.ts#L20-L115), [public-booking-create/index.ts:54](file:///e:/The-Q-Nation/supabase/functions/public-booking-create/index.ts#L54)). *Technical term:* **Webhook signature verification** proves an incoming payment callback genuinely came from Razorpay rather than an attacker. Four functions create `SERVICE_ROLE_KEY` clients with no JWT auth check (`payments-create-order`, `payments-refund`, `payments-verify`, `payments-webhook`), `payments-webhook:57` sets `isValid = true` if signature headers are simply omitted, `payments-verify` accepts unverified `mock_gateway`/`manual_upi` captures, `public-booking-create:54` skips Turnstile captcha if `turnstileToken` is omitted, and all 8 functions use wildcard `Access-Control-Allow-Origin: '*'`. *(Note: whether these functions are deployed live on Supabase cloud is **Unverified**; `src/` does not invoke them.)*
- 🟠 **High — Old secrets in Git history, service-role key in `.env.local`, and weak `.gitignore` rules** (`git log -S "21st_sk_"`, [git-secret-scan.txt](file:///e:/The-Q-Nation/docs/audit/tool-output/git-secret-scan.txt), `.env.local`, [.gitignore:12-17](file:///e:/The-Q-Nation/.gitignore#L12-L17)). Commits `939075b` and `9607a48` retain the exposed `21st_sk_****` key and previous Supabase anon constant in git history. `.gitignore` ignores `.env*.local` and `*.local`, but does NOT ignore bare `.env` or `.env.production`. `.env.local` also holds `SUPABASE_SERVICE_ROLE_KEY=sb_secret_****` alongside frontend dev env vars (not bundled by Vite since it lacks `VITE_` prefix, yet risky on dev laptops).
- 🟡 **Medium — Vercel CSP blocks printed PDF inline `onclick` & `localStorage` overrides active DB target** ([vercel.json:14](file:///e:/The-Q-Nation/vercel.json#L14), [exportBookings.ts:378](file:///e:/The-Q-Nation/src/utils/exportBookings.ts#L378), [supabaseClient.ts:16-33](file:///e:/The-Q-Nation/src/services/supabaseClient.ts#L16-L33)). `script-src 'self'` blocks `<button onclick="window.print()">` inside exported booking print HTML if opened same-origin, while reading `tcn_live_db_url` from `localStorage` before `.env` allows local data redirection (`https://*.supabase.co` CSP restricts destination hosts).
- **Unverified:** Live production Supabase RLS status, live Edge Function deployment list, and live Vercel HTTP response headers are **Unverified**. Verify with `curl -I <prod-url>`, `curl "<SUPABASE_URL>/rest/v1/bills?select=count" -H "apikey: <ANON_KEY>"`, and `supabase functions list`.

**How to fix**
1. Immediately plug the zero-cost billing/auth holes:
```ts
// 1) In BillingContext.tsx (settleTableBill & settleStandaloneCafeBill): reject wallet without linked customerId
if (options.paymentMethod === 'wallet') {
  if (!session.customerId) {
    toastError('Wallet payment requires a linked CRM member.');
    return null;
  }
  // ... deductWallet(...)
}
// 2) In TableContext.tsx & CafeContext.tsx: validate Admin PIN cleanly in softDeleteSession / softDeleteOrder & gate clearAllBookings on isAdmin
```
2. Require Admin PIN before applying custom discounts in `SettleBillModal` / `SettleCafeBillModal` and clamp `customDiscount` to `[0, subtotal]`.
3. Rotate `21st_sk_****`, delete unused Edge Functions (or lock down JWT checks, remove `isValid = true` fallback, enforce mandatory Turnstile), scrub git history (`git filter-repo`), and roll out Supabase Auth + [202612160002_auth_rls_hardening.sql](file:///e:/The-Q-Nation/supabase/migrations/202612160002_auth_rls_hardening.sql) after taking a fresh DB backup.

**What would raise this score to 9–10**  
Real per-user Supabase Auth JWTs on every terminal, strict role-based PostgreSQL RLS (verified by pgTAP), server-side Edge/RPC enforcement for discounts/refunds/deletes, zero secrets in git history, and verified webhook HMAC verification.

---

### Core 5: Production Quality — `4.0 / 10`

**Why this score**  
`tsconfig.json` enforces `strict: true` with `noUnusedLocals`/`noUnusedParameters`, `npm test` (unit/sync suite) and Vite production builds pass cleanly, and staged migration runbooks ([DB_MIGRATION_RUNBOOK.md](file:///e:/The-Q-Nation/docs/audit/DB_MIGRATION_RUNBOOK.md)) exist. However, live production data integrity is already degraded (6 duplicate invoices recorded in `HEALTH_REPORT.json`), live DB schema drift causes `syncTable` to drop existing columns, critical wallet/maintenance ledgers aren't saved to Supabase, CI skips the active branch, and no live error telemetry or automated offsite backups exist.

**Problems found**
- 🔴 **Critical — Live DB schema drift & duplicate invoices already present in production** ([HEALTH_REPORT.json:77-135](file:///e:/The-Q-Nation/supabase-backup.local/HEALTH_REPORT.json#L77-L135), [db.ts:44-62,798-812,1447-1458](file:///e:/The-Q-Nation/src/services/db.ts#L798-L812), [BillingContext.tsx:366,642,786](file:///e:/The-Q-Nation/src/context/BillingContext.tsx#L366)). `HEALTH_REPORT.json` reveals the live DB already has **6 duplicate invoice numbers** (`TCN-2026-1063`, `1147`, `1190`, `1250`, `1297`, `1416`), 3 soft-deleted active/paused sessions, and is missing `game_tables.rate_per_minute` and `bills.updated_at`. Critically, when `syncTable()` hits `PGRST204` because `rate_per_minute` is missing, `buildTableUpsertPayload(table, false)` drops **all 5 columns** (`short_code`, `min_minutes`, `current_session_id`, `location_zone`, `rate_per_minute`) — throwing away 4 columns (`current_session_id`, etc.) that *do* exist in the live DB! Meanwhile, client-side `computeNextInvoiceNumber()` still collides across concurrent terminals.
- 🔴 **Critical — Wallet transaction history & ironing logs exist ONLY in `localStorage`** ([CustomerContext.tsx:137](file:///e:/The-Q-Nation/src/context/CustomerContext.tsx#L137), [storage.ts:111-129](file:///e:/The-Q-Nation/src/utils/storage.ts#L111-L129)). *Impact:* Recharging a customer wallet (`tcn_wallet_txns`) or logging table cloth ironing (`tcn_table_ironing_logs`) on Counter PC leaves Tablet/Owner views blind, and clearing browser cache permanently erases the audit trail.
- 🟠 **High — "Wipe Local Storage" button fails to clear operational tables** ([storage.ts:89-99](file:///e:/The-Q-Nation/src/utils/storage.ts#L89-L99), [DatabaseSettings.tsx:98-101](file:///e:/The-Q-Nation/src/features/admin/DatabaseSettings.tsx#L98-L101)). `clearAllStorageData()` only removes `KEYS_TO_PURGE` (`['tcn_tcn_bookings', 'tcn_current_user']`), leaving `tcn_bills`, `tcn_sessions`, `tcn_bookings`, `tcn_customers`, `tcn_orders`, and `tcn_offline_mutations_queue` completely untouched.
- 🟠 **High — CI workflow ignores current branch and skips lint, E2E, and security audits** ([.github/workflows/ci.yml:3-21](file:///e:/The-Q-Nation/.github/workflows/ci.yml#L3-L21), [package.json:6-12](file:///e:/The-Q-Nation/package.json#L6-L12)). `ci.yml` only triggers on `main` and `audit/full-remediation` (not `ui-ux/redesign`), runs zero linter (missing `eslint` package; `.eslintrc.cjs` crashes on ESLint v10), omits `test:e2e` (`tests/03`) and `tests/04`, and skips `npm audit`. *(Note: `npm audit` could not reach the npm registry from this offline sandbox — **Unverified**.)*
- 🟠 **High — No centralized error monitoring, uptime alerts, or automated offsite backups**. Errors stay inside console logs and an in-memory 50-item ring buffer (`logger.ts`); if a staff phone crashes or drops offline writes, admins never see telemetry centrally.

**How to fix**
1. Execute [202612160001_additive_integrity.sql](file:///e:/The-Q-Nation/supabase/migrations/202612160001_additive_integrity.sql) (after resolving the 6 duplicate invoices and verifying backup!) so `rate_per_minute`, `updated_at`, `tcn_invoice_seq`, `rpc_deduct_wallet_safe`, and indexes exist in Supabase — AND update `buildTableUpsertPayload` in `db.ts` to omit *only* the missing column instead of all 5 extended fields.
2. Add remote sync tables (`wallet_transactions`, `table_ironing_logs`) in Supabase or persist ironing logs in `game_tables` metadata / new table so data survives device wipes.
3. Fix `KEYS_TO_PURGE` in `storage.ts`, add `ui-ux/redesign` + `pull_request` + ESLint v9 flat config (`eslint.config.js`) to `.github/workflows/ci.yml`, and integrate lightweight error reporting (e.g. Sentry browser SDK or Supabase `client_error_logs` RPC).

**What would raise this score to 9–10**  
Zero schema drift, atomic DB sequences/RPCs for invoices & wallets, cloud persistence for every log, full CI gates running on all PRs (lint + typecheck + unit + E2E + security audit), automated daily DB backups, and production error monitoring.

---

### Others 6: Code Quality — `4.5 / 10`

**Why this score**  
`tsconfig.json` strict flags pass cleanly with zero `any` types or `eslint-disable` comments across `src/`, and pure helpers ([formatters.ts](file:///e:/The-Q-Nation/src/utils/formatters.ts), [timer.ts](file:///e:/The-Q-Nation/src/utils/timer.ts), [logger.ts](file:///e:/The-Q-Nation/src/utils/logger.ts)) are well factored. However, architectural fragmentation (two competing schemas + dead code), giant multi-responsibility components, and React state-updater anti-patterns create high defect rates.

**Problems found**
- 🟠 **High — Monolithic 800–1500 line God files & dual-architecture split-brain** ([db.ts](file:///e:/The-Q-Nation/src/services/db.ts) 1536L, [EditBillModal.tsx](file:///e:/The-Q-Nation/src/features/billing/EditBillModal.tsx) 1073L, [BillingContext.tsx](file:///e:/The-Q-Nation/src/context/BillingContext.tsx) 1052L, [SettleBillModal.tsx](file:///e:/The-Q-Nation/src/features/billing/SettleBillModal.tsx) 989L, [BookingManager.tsx](file:///e:/The-Q-Nation/src/features/tables/BookingManager.tsx) 820L, [AdminTableUsageTracker.tsx](file:///e:/The-Q-Nation/src/features/dashboard/AdminTableUsageTracker.tsx) 809L). UI forms, business calculations, localStorage persistence, and Supabase networking mix together, while `orders` hides `__TCN_MENU_CONFIG__` sentinel rows (`db.ts:736-740`) and `bills.discount_reason` / `game_sessions.notes` abuse text fields as JSON containers.
- 🟡 **Medium — React StrictMode side-effects inside state updater & identical conditional branches** ([CustomerContext.tsx:214-216,250-252](file:///e:/The-Q-Nation/src/context/CustomerContext.tsx#L214-L253), [AdminTableUsageTracker.tsx:97-103](file:///e:/The-Q-Nation/src/features/dashboard/AdminTableUsageTracker.tsx#L97-L103)). Calling `setWalletTransactions(...)` and `dbService.syncCustomer(...)` inside `setCustomers((prev) => ...)` runs twice in `<React.StrictMode>` dev builds ([main.tsx:50](file:///e:/The-Q-Nation/src/main.tsx#L50)), duplicating wallet ledger entries! `AdminTableUsageTracker.tsx:97-103` also contains identical `if (isLive && isToday) { ... } else { ... }` blocks.
- 🟡 **Medium — Dead code & broken config files** ([EditBillAmountModal.tsx](file:///e:/The-Q-Nation/src/features/billing/EditBillAmountModal.tsx), [useEscapeKey.ts](file:///e:/The-Q-Nation/src/hooks/useEscapeKey.ts), [.eslintrc.cjs](file:///e:/The-Q-Nation/.eslintrc.cjs), [components.json](file:///e:/The-Q-Nation/components.json)). `EditBillAmountModal` (244L) and `useEscapeKey` (18L) have zero callers anywhere in `src/`; `.eslintrc.cjs` imports/checks nonexistent paths (`src/lib/supabase.ts`, `src/pages/**`, `src/stores/**`).

**How to fix**
1. Delete unused `EditBillAmountModal.tsx` and `useEscapeKey.ts`; decide cleanly on archiving or integrating `0001..0017` + `supabase/functions/*`.
2. Move `setWalletTransactions` and `dbService.syncCustomer` *outside* the `setCustomers((prev) => ...)` callback in `CustomerContext.tsx`.
3. Split `db.ts` into domain modules (`tablesRepo.ts`, `billsRepo.ts`, `offlineQueue.ts`) and break `EditBillModal` / `SettleBillModal` into small, focused subcomponents.

**What would raise this score to 9–10**  
Single canonical architecture, modules `< 300` lines, active ESLint v9 flat config enforced in CI, zero StrictMode impurity bugs, and zero dead files.

---

### Others 7: Accessibility — `7.5 / 10`

**Why this score**  
Accessibility saw massive systematic progress on `ui-ux/redesign`: locked-hue darkened AA contrast colors (`#C44200` `5.09:1`, `#60646C` `5.94:1`, `#CF1322` `5.57:1`, `#096B1A` `5.62:1`), `min-h-[44px]` buttons and full-row accessible checkboxes, explicit `aria-label`s on icon buttons, `Modal.tsx` `role="dialog" aria-modal="true"` + Tab trap, pinch-zoom enabled (`index.html:6`), `16px` mobile inputs, and `prefers-reduced-motion: reduce` support ([src/styles/index.css](file:///e:/The-Q-Nation/src/styles/index.css)). Score stops at 7.5 because of the 1-second `Modal` focus-hijack bug, missing `<main>` landmark & keyboard support on `LoginScreen`, native `alert()` dialogs, and lack of real screen-reader verification.

**Problems found**
- 🟠 **High — 1-second `Modal` effect re-run disrupts keyboard/screen-reader users** ([Modal.tsx:30-72](file:///e:/The-Q-Nation/src/components/ui/Modal.tsx#L30-L72), [TableContext.tsx:96-103](file:///e:/The-Q-Nation/src/context/TableContext.tsx#L96-L103)). Re-running `Modal`'s effect every second restores focus to `previousFocusRef` on cleanup and jumps back into the modal, breaking screen-reader cursor position and keyboard typing.
- 🟡 **Medium — `LoginScreen` misses `<main>` landmark (`axe` / Lighthouse `landmark-one-main`) and keyboard PIN entry** ([LoginScreen.tsx:112,179-216](file:///e:/The-Q-Nation/src/features/auth/LoginScreen.tsx#L112-L216), [lighthouse-after.json](file:///e:/The-Q-Nation/docs/ui-ux/lighthouse-after.json)). Prevents `100/100` Lighthouse A11y score (`98/100` recorded) and blocks keyboard-only login without tabbing through all 10 keypad buttons.
- 🟡 **Medium — Unchecked browser clipboard call & native `alert()` barriers** ([InvoiceReceipt.tsx:62](file:///e:/The-Q-Nation/src/features/billing/InvoiceReceipt.tsx#L62), [BillingContext.tsx:397,702](file:///e:/The-Q-Nation/src/context/BillingContext.tsx#L397)). Uncaught `navigator.clipboard.writeText` can reject on non-HTTPS LAN previews without user feedback.
- **Unverified:** Real **NVDA / VoiceOver** screen-reader walkthrough and physical iOS Safari virtual keyboard testing are **Unverified**; test manually across `LoginScreen`, `TableCard`, and `SettleBillModal`.

**How to fix**
1. Fix `Modal.tsx` `onCloseRef` pattern (`[isOpen]` only).
2. Wrap `LoginScreen` container `<div ...>` with `<main>` and add `keydown` listener for physical digits.
3. Replace native `alert()` calls with `aria-live="polite"` / `role="alert"` toasts.

**What would raise this score to 9–10**  
Fix the 1-second `Modal` focus reset, reach `100/100` Lighthouse Accessibility on `/` (`<main>` + keyboard PIN), remove all native `alert()`s, and pass a manual NVDA/VoiceOver assistive walkthrough.

---

### Others 8: Scalability — `3.0 / 10`

**Why this score**  
With ~444 bills and ~423 sessions today, the app works on single-venue Wi-Fi, **but every architectural pattern scales linearly toward failure** as months of club data accumulate.

**Problems found**
- 🔴 **Critical — Unbounded `SELECT *` fetches across 4 independent timers with zero live DB indexes** ([db.ts:608-730](file:///e:/The-Q-Nation/src/services/db.ts#L608-L730), [full_schema_setup.sql:1-241](file:///e:/The-Q-Nation/supabase/full_schema_setup.sql)). Fetching every historical bill, booking, session, and order every 20s (or 4s if Realtime drops) across multiple floor tablets multiplies Postgres sequential scans and mobile bandwidth endlessly.
- 🟠 **High — Client-side sequential invoice generator breaks under multi-terminal concurrency** ([BillingContext.tsx:366,642,786](file:///e:/The-Q-Nation/src/context/BillingContext.tsx#L366), [formatters.ts:139-158](file:///e:/The-Q-Nation/src/utils/formatters.ts#L139-L158)). *Proven:* `HEALTH_REPORT.json:104-129` shows **6 duplicate invoice pairs** already exist in production, and `tests/03` reproduces two concurrent terminals generating identical invoice numbers (`TCN-2026-1046`).
- 🟡 **Medium — Client-only `useCustomerLookup` joins & overloaded JSON columns** ([useCustomerLookup.ts](file:///e:/The-Q-Nation/src/hooks/useCustomerLookup.ts), [db.ts:65-115](file:///e:/The-Q-Nation/src/services/db.ts#L65-L115)). Running O(N) string normalization across all bills/sessions/bookings in browser memory every render cycle will lag as history crosses 5,000+ records, and packing line items/soft-deletes/menu arrays inside single text/jsonb cells prevents SQL reporting or row-level locks.

**How to fix**
1. Add Postgres indexes & sequence RPC ([202612160001_additive_integrity.sql](file:///e:/The-Q-Nation/supabase/migrations/202612160001_additive_integrity.sql)) and switch client polls to bounded date windows (e.g., last 30 days on initial mount + lazy pagination for older history).
2. Rely on Realtime delta events + focus/visibility reconciliation instead of polling full history on timers.

**What would raise this score to 9–10**  
Indexed SQL queries with `.limit()`/cursor pagination, server-side invoice sequence (`BIGSERIAL`/Postgres sequence) with `UNIQUE` constraint, atomic wallet RPCs, and incremental Realtime state updates.

---

### Others 9: Reliability / Error Handling — `4.0 / 10`

**Why this score**  
The `audit/full-remediation` pass noticeably improved offline queue safety (`mergeRemoteWithPending`, `tcn_offline_mutations_queue`, Realtime `DELETE` reading `payload.old`, `ErrorBoundary` JSON backup, and `sw.js` `Response.error()` fallback). Still, critical gaps remain in connection reporting, storage cleanup, iframe cleanup, and fire-and-forget writes.

**Problems found**
- 🟠 **High — False `"Live connected"` status on DB error & dropped `game_tables` columns on `PGRST204` retry** ([db.ts:613-648,798-812,1447-1458](file:///e:/The-Q-Nation/src/services/db.ts#L613-L648)). On PostgREST errors, `fetchTables()` sets sync status to `'connected'`, hiding outages from staff. And because live `game_tables` lacks `rate_per_minute`, the fallback `buildTableUpsertPayload(table, false)` silently drops `current_session_id`, `short_code`, `min_minutes`, and `location_zone` too!
- 🟠 **High — `clearAllStorageData()` fails to clear operational keys** ([storage.ts:10-13,89-99](file:///e:/The-Q-Nation/src/utils/storage.ts#L10-L13)). Only clears `['tcn_tcn_bookings', 'tcn_current_user']` due to limited `KEYS_TO_PURGE`, so clicking "Wipe Local Storage" leaves stale bills, sessions, bookings, customers, and pending offline mutations intact.
- 🟡 **Medium — Silent async fire-and-forget writes & unverified `logger.ts` visibility** ([TableContext.tsx:482](file:///e:/The-Q-Nation/src/context/TableContext.tsx#L482), [BillingContext.tsx:894](file:///e:/The-Q-Nation/src/context/BillingContext.tsx#L894), [db.ts:754](file:///e:/The-Q-Nation/src/services/db.ts#L754)). Several context mutations don't await or check sync return values, and `CafeContext.syncMenu` overwrites the whole menu JSON array in `orders` without conflict detection (last writer wins).
- 🟡 **Medium — Orphan hidden `<iframe>` leak in receipt print fallback & persistent `BroadcastChannel`** ([printReceipt.ts:195-198](file:///e:/The-Q-Nation/src/utils/printReceipt.ts#L194-L198), [receiptStorage.ts:8](file:///e:/The-Q-Nation/src/utils/receiptStorage.ts#L8)). Early `return` when `!iframe.contentWindow?.document` leaks the appended `<iframe>` node on `document.body`; `receiptStorage.ts` leaves a global `BroadcastChannel` open without `.close()`.
- 🟢 **Low — Unchecked `navigator.clipboard.writeText`** ([InvoiceReceipt.tsx:62](file:///e:/The-Q-Nation/src/features/billing/InvoiceReceipt.tsx#L62)). Missing `.catch()` / `try/catch` leaves unhandled promise rejections if clipboard permission is denied.

**How to fix**
1. Set `notifyStatus('error', ...)` / `'offline'` in `db.ts:615,646` instead of `'connected'`.
2. Fix `KEYS_TO_PURGE` in `storage.ts` to include all `tcn_*` operational keys cleanly, and remove the orphan `iframe` inside `if (!doc)` in `printReceipt.ts`.
3. Update `db.ts` `buildTableUpsertPayload` to only exclude `rate_per_minute` (not the 4 existing extended columns) when `PGRST204` hits.

**What would raise this score to 9–10**  
Truthful sync/offline state UI, atomic server writes with visible retry feedback, working full cache purge, zero resource leaks (`iframe`/`BroadcastChannel`), and tested offline queue recovery across app restarts.

---

### Others 10: Testing — `4.5 / 10`

**Why this score**  
Running `npm test` in this session cleanly passed **20 / 20 tests** (`CHAR-01..08`, CSV/XSS checks, logger redaction, PostgREST fallback, Realtime `DELETE` mocking, offline replay) using zero external network calls. Additionally, headless Edge E2E ([tests/03](file:///e:/The-Q-Nation/tests/03-contexts-e2e-edge.test.mjs)) and UI audit ([tests/04](file:///e:/The-Q-Nation/tests/04-uiux-principles-audit.test.mjs)) scripts exist. However, major coverage gaps keep confidence below production-grade.

**Problems found**
- 🟠 **High — CI and `npm test` skip E2E, UI audit, linter, and database tests** ([package.json:10-11](file:///e:/The-Q-Nation/package.json#L10-L11), [.github/workflows/ci.yml:18-21](file:///e:/The-Q-Nation/.github/workflows/ci.yml#L18-L21)). `npm test` runs only `tests/01` & `02`; `tests/03` & `tests/04` aren't triggered by CI and mutate tracked JSON report files under `docs/audit/tool-output/` on run.
- 🟠 **High — Zero unit/integration tests for React Contexts & UI components, and auth is bypassed in E2E** ([tests/03:367,421,554](file:///e:/The-Q-Nation/tests/03-contexts-e2e-edge.test.mjs#L367), [tests/04:191](file:///e:/The-Q-Nation/tests/04-uiux-principles-audit.test.mjs#L191)). No test catches the 1s `Modal` focus reset, the `SettleCafeBillModal` form wipe, negative split inputs, free-`'wallet'` settlement without `customerId`, unguarded `clearAllBookings`, or `softDeleteSession` ignoring `_adminPin`.
- **Unverified:**
  - `tests/03-contexts-e2e-edge.test.mjs` and `tests/04-uiux-principles-audit.test.mjs` were **not executed in this session** because both write to existing tracked files (`docs/audit/tool-output/phase3-e2e-results.json` and `phase8-verification.json`). Verify cleanly on a scratch copy or after redirecting output paths.
  - [supabase/tests/rls_and_billing.sql](file:///e:/The-Q-Nation/supabase/tests/rls_and_billing.sql) targets the unapplied `0001..0017` schema and could not run without Docker/Postgres/pgTAP.

**How to fix**
1. Add Vitest + React Testing Library for Context/Modal regression tests (especially `Modal` focus stability under 1s ticks, `SettleBillModal` discount/wallet/split edge cases, and RBAC permission boundaries).
2. Stop `tests/03` and `04` from writing tracked files inside `docs/`, wire headless Chromium/Edge E2E into CI on every PR/branch, and add pgTAP tests for `202612160001` & `202612160002` against a disposable Supabase/Postgres container in CI.

**What would raise this score to 9–10**  
Automated unit/component/E2E/SQL tests covering every payment, security policy, and modal state running automatically on every branch push without writing dirty repo artifacts.

---

### Others 11: SEO — `4.5 / 10`

**Why this score**  
Because this app is currently an **internal staff operations portal**, [public/robots.txt](file:///e:/The-Q-Nation/public/robots.txt) rightly sets `Disallow: /` so search engines don't index internal dashboard/PIN screens. Meanwhile [index.html:7-16](file:///e:/The-Q-Nation/index.html#L7-L16) includes solid `meta[name="description"]`, OpenGraph (`og:*`), Twitter Card tags, SVG favicon, and `manifest.webmanifest`. What pulls the score down is architectural readiness: there are no real URL routes (only React state / initial `?tab=`), no `canonical` link, relative `og:image` (`/icons/icon-512.png`), and zero public-facing landing/booking route if the venue launches the planned `/book` customer booking portal from `TCN_PRD.md`.

**Problems found**
- 🟡 **Medium — Relative `og:image`/`twitter:image` & missing `rel="canonical"`** ([index.html:12,16](file:///e:/The-Q-Nation/index.html#L12-L16)). Social link scrapers often require absolute `https://...` URLs for `og:image`.
- 🟡 **Medium — Client-state navigation prevents crawlable/bookmarkable public routes** ([App.tsx:106-119](file:///e:/The-Q-Nation/src/App.tsx#L106-L119)). If customer self-booking (`/book`) is added later, `Disallow: /` would block Google from indexing it unless scoped specifically to `/staff` & `/admin`.

**How to fix**
1. Keep `Disallow: /` while this remains staff-only (or scope to `/admin` & `/staff` when public booking launches), add `<link rel="canonical">`, and use an absolute `https://` `og:image` URL via `VITE_APP_URL` or Vercel host config.

**What would raise this score to 9–10**  
Clean URL routing (React Router), scoped `robots.txt` + `sitemap.xml` for public venue/booking pages with structured JSON-LD (`LocalBusiness` / opening hours), and valid absolute social preview tags.

---

### Others 12: Maintainability — `4.0 / 10`

**Why this score**  
Consistent TypeScript interfaces ([src/types/](file:///e:/The-Q-Nation/src/types/billing.types.ts)) and Tailwind CSS utilities make small styling edits approachable, yet long-term maintenance is seriously hurt by two competing backend designs, 200+ committed screenshots/large JSON blobs, orphaned tools/configs, and multi-purpose JSON strings stored in SQL text columns.

**Problems found**
- 🟠 **High — Dual-architecture confusion (`full_schema_setup.sql` vs `0001..0017` + 8 Edge Functions)** ([supabase/full_schema_setup.sql](file:///e:/The-Q-Nation/supabase/full_schema_setup.sql), [supabase/migrations/](file:///e:/The-Q-Nation/supabase/migrations/0001_extensions_enums.sql)). New contributors cannot easily tell which tables, RPCs, or files are live vs abandoned, and `0006`, `0009`, `0016`, `0017` contain known bugs (`op_log` column mismatch, integer paise truncation `amount_paise / 100`, unguarded `customers_own_update`).
- 🟡 **Medium — Broken ESLint setup & ~1.4+ MiB JSON/screenshot clutter in git (`docs/`)** ([.eslintrc.cjs](file:///e:/The-Q-Nation/.eslintrc.cjs), `docs/ui-ux/`, `docs/audit/`). Globally/modern installed ESLint v10 rejects `.eslintrc.cjs`, `.eslintrc.cjs` rules target nonexistent `src/pages/**`/`src/stores/**`, and hundreds of generated PNGs + 850 KB–392 KB JSON dumps sit tracked in `docs/`.

**How to fix**
1. Archive or delete abandoned `0001..0017` SQL & Edge Functions once the team decides whether to stick with the hardened flat schema (`202612160001/0002`) or build v2 cleanly on a dedicated branch.
2. Replace `.eslintrc.cjs` with an ESLint v9 flat `eslint.config.js` scoped to real folders (`src/features/**`, `src/context/**`, `src/services/**`) and add a `"lint"` script to `package.json`.
3. Remove generated PNGs and 1+ MB raw JSON tool dumps from git history/docs or move visual baselines out of the code repo.

**What would raise this score to 9–10**  
One unified schema & codebase, working `npm run lint` & CI on every branch, clean lightweight repo (`<10 MB`), and modular feature boundaries.

---

### Others 13: Documentation — `3.5 / 10`

**Why this score**  
Extensive planning/audit docs exist in [docs/](file:///e:/The-Q-Nation/docs/TCN_PRD.md), and root [TCN_DESIGN.md](file:///e:/The-Q-Nation/TCN_DESIGN.md) was recently updated to match the Brex palette and WCAG tokens. However, the primary onboarding entrypoints directly mislead developers about how the app works.

**Problems found**
- 🟠 **High — Contradictory `README.md`, duplicate specs, and stale architecture guides** ([README.md:1-81](file:///e:/The-Q-Nation/README.md), [docs/PROGRESS.md](file:///e:/The-Q-Nation/docs/PROGRESS.md), [docs/TCN_DESIGN.md](file:///e:/The-Q-Nation/docs/TCN_DESIGN.md), [TCN_PRD.md](file:///e:/The-Q-Nation/TCN_PRD.md), [TCN_TRD.md](file:///e:/The-Q-Nation/TCN_TRD.md), [.env.example](file:///e:/The-Q-Nation/.env.example)).
  - `README.md` claims Apple HIG glassmorphism, SF Pro fonts, and old UI colors (`#FF3B30`/`#34C759`).
  - `docs/TCN_DESIGN.md` specifies Zoom `#0B5CFF` blue and `Plus Jakarta Sans`, directly contradicting root `TCN_DESIGN.md` (`#FF5900`/`#C44200` Brex).
  - `TCN_PRD.md` and `TCN_TRD.md` exist as **byte-identical duplicates** at root and under `docs/`, and describe React Router, TanStack Query, Zustand, Dexie, and Vitest — none of which exist in `package.json` or `src/`.
  - `.env.example` omits Edge Function/Turnstile/Razorpay variable notes (or should clarify what the active frontend actually reads).

**How to fix**
1. Rewrite `README.md` accurately in 1 page: real stack (Vite + React Contexts + PostgREST), local dev commands (`npm run dev`, `npm test`, `npm run test:e2e`), active env vars, and clear warning that `0001..0017` & `supabase/functions/*` are dormant v2 drafts.
2. Delete duplicate `TCN_PRD.md` / `TCN_TRD.md` copies (keep one canonical location) and archive/mark `docs/TCN_DESIGN.md` & `docs/PROGRESS.md` as superseded historical specs.

**What would raise this score to 9–10**  
Accurate, concise `README.md` onboarding guide, single source-of-truth schema/API docs matching the running code, and zero duplicate or contradictory spec files.

---

## 4. Top 10 Fixes (Ranked by Impact ÷ Effort)

| Rank | Fix | Impact | Effort | Primary Files |
|---:|---|---|---:|---|
| **1** | **Block free `'wallet'` bills without `customerId`, require Admin PIN for custom discounts, validate `_adminPin` in `softDeleteSession`/`softDeleteOrder`, and gate `clearAllBookings` on `isAdmin`.** | Eliminates direct POS cash/booking fraud & accidental data wipes immediately. | **1.5 hours** | [BillingContext.tsx](file:///e:/The-Q-Nation/src/context/BillingContext.tsx#L394), [SettleBillModal.tsx](file:///e:/The-Q-Nation/src/features/billing/SettleBillModal.tsx#L660), [TableContext.tsx](file:///e:/The-Q-Nation/src/context/TableContext.tsx#L450), [CafeContext.tsx](file:///e:/The-Q-Nation/src/context/CafeContext.tsx#L377), [BookingManager.tsx](file:///e:/The-Q-Nation/src/features/tables/BookingManager.tsx#L256) |
| **2** | **Remove 1-second `tickCounter` from `TableContext` & stabilize `Modal` `onCloseRef` + `SettleCafeBillModal` reset effect.** | Stops focus hijacking & checkout form wiping every second; slashes main-thread lag (`2,050 ms` TBT). | **2 hours** | [TableContext.tsx](file:///e:/The-Q-Nation/src/context/TableContext.tsx#L96), [Modal.tsx](file:///e:/The-Q-Nation/src/components/ui/Modal.tsx#L30), [OrderCart.tsx](file:///e:/The-Q-Nation/src/features/cafe/OrderCart.tsx#L364), [SettleCafeBillModal.tsx](file:///e:/The-Q-Nation/src/features/cafe/SettleCafeBillModal.tsx#L77) |
| **3** | **Take verified DB backup, fix 6 duplicate invoices, run additive integrity SQL (`rate_per_minute`, `tcn_invoice_seq`, indexes, atomic wallet RPC), and wire `rpc_next_invoice_number()` + `rpc_deduct_wallet_safe()`.** | Stops invoice collisions, column drops on `PGRST204`, wallet double-spend races, and unindexed full-table scans. | **4 hours** | [202612160001_additive_integrity.sql](file:///e:/The-Q-Nation/supabase/migrations/202612160001_additive_integrity.sql), [db.ts](file:///e:/The-Q-Nation/src/services/db.ts#L44), [BillingContext.tsx](file:///e:/The-Q-Nation/src/context/BillingContext.tsx#L366) |
| **4** | **Roll out Supabase Auth operator sign-in + RLS hardening (`202612160002`) & drop `FOR ALL TO public` policies.** | Closes unauthenticated internet access to all customer phones, wallets, and 444+ bills. | **1.5–2 days** | [202612160002_auth_rls_hardening.sql](file:///e:/The-Q-Nation/supabase/migrations/202612160002_auth_rls_hardening.sql), [AuthContext.tsx](file:///e:/The-Q-Nation/src/context/AuthContext.tsx), [full_schema_setup.sql](file:///e:/The-Q-Nation/supabase/full_schema_setup.sql#L211) |
| **5** | **Harden or delete dormant Edge Functions (`payments-webhook` signature bypass, `payments-verify`/`refund`/`create-order` missing JWT auth, optional Turnstile) + rotate `21st_sk_****` + clean git history.** | Prevents forged payments/unauthorized Razorpay refunds if Edge Functions are deployed; secures repo secrets. | **3 hours** | [payments-webhook](file:///e:/The-Q-Nation/supabase/functions/payments-webhook/index.ts#L54), [payments-verify](file:///e:/The-Q-Nation/supabase/functions/payments-verify/index.ts#L64), [payments-refund](file:///e:/The-Q-Nation/supabase/functions/payments-refund/index.ts#L20) |
| **6** | **Prune ~82 MiB unreferenced `.mp4`/PNGs in `public/` & `images/` and convert the 2 `TableCard` photos to `<100 KB` WebP.** | Shrinks deploy bundle by ~95% (`83.4 MiB -> ~3 MiB`) and speeds up mobile floor load immediately. | **1 hour** | [public/images/](file:///e:/The-Q-Nation/public/images), [TableCard.tsx](file:///e:/The-Q-Nation/src/features/tables/TableCard.tsx#L176) |
| **7** | **Fix misleading `"Live connected"` sync status on DB errors, repair `KEYS_TO_PURGE`, wire header Sync button to reload contexts, and remove `DatabaseSettings` keystroke probe.** | Restores staff trust in online/offline status, fixes Wipe Storage, and stops keystroke request storms. | **1.5 hours** | [db.ts](file:///e:/The-Q-Nation/src/services/db.ts#L615), [storage.ts](file:///e:/The-Q-Nation/src/utils/storage.ts#L89), [SystemHeader.tsx](file:///e:/The-Q-Nation/src/components/layout/SystemHeader.tsx#L41), [DatabaseSettings.tsx](file:///e:/The-Q-Nation/src/features/admin/DatabaseSettings.tsx#L51) |
| **8** | **Sync `walletTransactions` & `table_ironing_logs` to Supabase and fix `CustomerContext` StrictMode state-updater side effect.** | Prevents prepaid wallet & cloth maintenance records from disappearing on cache clear or across terminals. | **4 hours** | [CustomerContext.tsx](file:///e:/The-Q-Nation/src/context/CustomerContext.tsx#L214), [storage.ts](file:///e:/The-Q-Nation/src/utils/storage.ts#L111) |
| **9** | **Fix UX polish bugs: physical keyboard PIN input + `<main>` on `LoginScreen`, remove inline `onclick` CSP break in `exportBookings.ts`, replace `alert()`s, fix manual bill preview & `DashboardAnalyticsCharts` dynamic tables.** | Unlocks desktop keyboard flow, reaches 100/100 Lighthouse A11y, fixes Print button, and supports `>6` tables. | **3 hours** | [LoginScreen.tsx](file:///e:/The-Q-Nation/src/features/auth/LoginScreen.tsx#L112), [exportBookings.ts](file:///e:/The-Q-Nation/src/utils/exportBookings.ts#L378), [DashboardAnalyticsCharts.tsx](file:///e:/The-Q-Nation/src/features/dashboard/DashboardAnalyticsCharts.tsx#L157) |
| **10** | **Replace full-table `SELECT *` polling with date-windowed fetches + Realtime updates, fix `.github/workflows/ci.yml` + ESLint, and prune duplicate docs/God files.** | Keeps app fast as bills hit 5,000+, prevents regressions on `ui-ux/redesign`, and speeds up team onboarding. | **1 day** | [db.ts](file:///e:/The-Q-Nation/src/services/db.ts#L608), [.github/workflows/ci.yml](file:///e:/The-Q-Nation/.github/workflows/ci.yml), [.eslintrc.cjs](file:///e:/The-Q-Nation/.eslintrc.cjs), [README.md](file:///e:/The-Q-Nation/README.md) |

---

## 5. Roadmap

### Fix Today (High Risk / Zero-Downtime Client Containment)
- Block `'wallet'` settlements lacking `customerId` (`BillingContext.tsx:394,699`); clamp & PIN-gate custom discounts (`SettleBillModal.tsx:660`, `SettleCafeBillModal.tsx:529`).
- Enforce PIN check inside `softDeleteSession` (`TableContext.tsx:450`) & `softDeleteOrder` (`CafeContext.tsx:377`), and restrict `clearAllBookings` (`BookingManager.tsx:256`, `TableContext.tsx:621`) to `isAdmin`.
- Fix the 1s `Modal` focus-hijack & `SettleCafeBillModal` form reset (`Modal.tsx:30`, `TableContext.tsx:96`, `OrderCart.tsx:364`).
- Fix `db.ts` false green `'connected'` status (`L615,646`), `DatabaseSettings` keystroke probe (`L51`), `KEYS_TO_PURGE` (`storage.ts:89`), and `SystemHeader` Sync (`L41`).
- Rotate `21st_sk_****` key and add `.env` / `.env.*` patterns to `.gitignore`.

### Fix This Week (Infrastructure, Database & Asset Cleanup)
- Export fresh Supabase backup -> deduplicate the 6 duplicate invoices -> run `202612160001_additive_integrity.sql` -> switch `BillingContext` & `CustomerContext` to server `rpc_next_invoice_number()` and `rpc_deduct_wallet_safe()`.
- Prune ~82 MiB unreferenced `.mp4` videos and duplicate PNGs (`public/images/`, `images/`), convert `TableCard` images to WebP, and inline/preload Inter fonts cleanly.
- Harden/disable dormant Edge Functions (`payments-*`, `public-booking-create`) and check live Supabase Edge deployment status.
- Fix physical keyboard input + `<main>` on `LoginScreen`, remove CSP-blocked inline `onclick` in `exportBookings.ts`, replace all 5 `alert()` calls, fix `TransactionHistory` receipt preview closure, and sync `SystemHeader` active-table badge definition.

### Fix This Month (Auth Hardening, Scalability & Cloud Sync)
- Deploy real Supabase Auth operator login (`email/password` or PIN-to-JWT Edge broker) + execute Contract Phase of `202612160002_auth_rls_hardening.sql` to close `FOR ALL TO public` RLS permanently.
- Migrate `walletTransactions` and `table_ironing_logs` from `localStorage` to Supabase tables.
- Add pagination/date windows to `db.ts` fetches, remove duplicate mobile/desktop DOM tables, make `DashboardAnalyticsCharts` dynamic for `>6` tables, and split `db.ts` + 1,000-line contexts/modals.
- Update CI workflow to cover all branches/PRs with working ESLint v9, React Testing Library tests, `tests/03` & `04`, and online `npm audit`.

### Later (Cleanup & Long-Term Polish)
- Decide fate of dormant `0001..0017` migrations & rewrite `README.md`, `docs/`, and `TCN_*.md` into one clean source of truth (cleaning up multi-MB audit dumps from git).
- Scrub `939075b`/`9607a48` secrets from git history (`git filter-repo`) if the repository will ever be shared.
- Add structured error telemetry (e.g., Sentry) and automated offsite PostgreSQL backups, plus real URL routing & scoped `robots.txt` if launching a public `/book` page.

---

## 6. Council Notes

- **False Positives Removed During Peer Critique:**
  - *Dispute 1 (`Realtime DELETE {}` & pre-auth polling):* Older repo audit docs (`docs/audit/AUDIT_REPORT.md`) flagged Realtime `DELETE` reading `payload.new = {}` (`F-10`) and unauthenticated polling on `LoginScreen` (`F-14`). Direct inspection on `HEAD` confirmed **both were already fixed** (`db.ts:1206` reads `action === 'DELETE' ? payload.old : payload.new`; `TableContext.tsx:107` exits early when `!currentUser`), as was `sw.js:105` returning `Response.error()`. Removed from active defects.
  - *Dispute 2 (`Staff editing/deleting settled bills`):* Security initially suspected Staff could freely edit or soft-delete settled bills. Code verification proved `BillingContext.updateBill` (`L510`) and `softDeleteBill` (`L974`) *do* check `pins.admin` (client-side), and `EditBillModal:1052` renders a PIN prompt for `!isAdmin`. However, peer checking revealed the *real* unpatched bypasses nearby: `clearAllBookings`, `SettleBillModal` custom discounts, `'wallet'` settlement without `customerId`, and `softDeleteSession`/`softDeleteOrder` ignoring `_adminPin`.
  - *Dispute 3 (`6-table hardcoding`):* UI noticed `AdminTableUsageTracker.tsx:382` already uses dynamic `tables.length`, whereas `DashboardAnalyticsCharts.tsx:157-166` still hardcodes the 6 table IDs — cited precisely.
- **Disagreement Resolution (`CSP & Vite bundle`):** Production-Quality noted `vercel.json` CSP cleanly locks down scripts and frame ancestors (unlike older audit baselines that had no `vercel.json`), while Security proved `script-src 'self'` breaks `<button onclick="window.print()">` in `exportBookings.ts:378`. Performance & Security also confirmed [lighthouse-after.json](file:///e:/The-Q-Nation/docs/ui-ux/lighthouse-after.json) actually scores **`0.98` Accessibility / `0.71` Performance / `2,050 ms` Total Blocking Time** (contrasting commit `e206629`'s `"Lighthouse 100/100 A11y"` note).

---

## 7. Quick Wins (< 30 Minutes Each)

1. **Fix `KEYS_TO_PURGE` in [src/utils/storage.ts:10-13,89-99](file:///e:/The-Q-Nation/src/utils/storage.ts#L10-L13):** Add operational storage keys so "Wipe Local Storage" actually removes `bills`, `sessions`, `bookings`, `customers`, `orders`, and `tcn_offline_mutations_queue`.
2. **Fix misleading sync status in [src/services/db.ts:615,646](file:///e:/The-Q-Nation/src/services/db.ts#L615):** Change `notifyStatus('connected', ...)` in the `if (error)` and `catch` blocks to `notifyStatus('error', ...)` / `'offline'` so `SystemHeader` stops lying green during outages.
3. **Require `customerId` on `'wallet'` payments & add `min="0"` on split inputs:** Update [BillingContext.tsx:394,699](file:///e:/The-Q-Nation/src/context/BillingContext.tsx#L394) to reject `'wallet'` if no member is linked, and add `min={0}` + negative guards on split fields ([SettleBillModal.tsx:756](file:///e:/The-Q-Nation/src/features/billing/SettleBillModal.tsx#L756), [SettleCafeBillModal.tsx:485](file:///e:/The-Q-Nation/src/features/cafe/SettleCafeBillModal.tsx#L485)).
4. **Fix `Modal` focus reset while parent re-renders:** Wrap `onClose` in a ref inside [Modal.tsx:30-72](file:///e:/The-Q-Nation/src/components/ui/Modal.tsx#L30-L72) (`[isOpen]` dependency only).
5. **Gate `Clear All Bookings` & validate `_adminPin` on soft deletes:** Wrap the button in `{isAdmin && ...}` at [BookingManager.tsx:256](file:///e:/The-Q-Nation/src/features/tables/BookingManager.tsx#L256), check `if (!isAdmin) return;` in [TableContext.tsx:621](file:///e:/The-Q-Nation/src/context/TableContext.tsx#L621), and check `adminPin.trim() !== pins.admin` in `softDeleteSession` (`L450`) & `softDeleteOrder` ([CafeContext.tsx:377](file:///e:/The-Q-Nation/src/context/CafeContext.tsx#L377)).
6. **Align active table count badge ([SystemHeader.tsx:77](file:///e:/The-Q-Nation/src/components/layout/SystemHeader.tsx#L77)):** Include `t.status === 'paused'` alongside `'occupied'` to match `DashboardOverview.tsx:57`.
7. **Fix `"The Q Nation"` string & dead `if/else` branch ([AdminTableUsageTracker.tsx:97,775](file:///e:/The-Q-Nation/src/features/dashboard/AdminTableUsageTracker.tsx#L775)):** Change `"The Q Nation"` to `getReceiptConfig().venueName` and collapse the identical `if/else`.
8. **Wrap `LoginScreen` in `<main>` & add `noreferrer`/`noopener` + CSP-safe print listener:** Add `<main>` in [LoginScreen.tsx:112](file:///e:/The-Q-Nation/src/features/auth/LoginScreen.tsx#L112) and remove inline `onclick="window.print()"` in [exportBookings.ts:378](file:///e:/The-Q-Nation/src/utils/exportBookings.ts#L378).
9. **Guard orphan hidden `<iframe>` & clipboard:** Call `iframe.remove()` before early `return` in [printReceipt.ts:195](file:///e:/The-Q-Nation/src/utils/printReceipt.ts#L195) and wrap `navigator.clipboard.writeText` in `try/catch` ([InvoiceReceipt.tsx:62](file:///e:/The-Q-Nation/src/features/billing/InvoiceReceipt.tsx#L62)).
10. **Add `.env` / `.env.*` to `.gitignore` and delete dead files:** Protect bare `.env` files in [.gitignore:12-17](file:///e:/The-Q-Nation/.gitignore#L12-L17) and remove unused [EditBillAmountModal.tsx](file:///e:/The-Q-Nation/src/features/billing/EditBillAmountModal.tsx) and [useEscapeKey.ts](file:///e:/The-Q-Nation/src/hooks/useEscapeKey.ts).
