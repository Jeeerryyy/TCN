# Phase 4 — 100% Feature, Action, Field & Role Parity Checklist

> **Rule:** Every feature, navigation tab, form field, button, role gate, PIN approval, and live metric present in the baseline codebase (`pre-ui-redesign`) is cataloged below. **Phase 5 is NOT complete until After Status = 100% Preserved across every row.**

---

## 1. Authentication & Role Gates

| ID | Feature / Control | Role Restriction | Baseline Location | Target Location | Status |
|---|---|---|---|---|---|
| P-01 | 4-digit PIN Keypad Login (`0-9`, Clear, Backspace) | Public | `LoginScreen.tsx` | `LoginScreen.tsx` | Planned: Preserved |
| P-02 | 5-attempt 30s security lockout countdown (`sessionStorage`) | Public | `LoginScreen.tsx:9-51` | `LoginScreen.tsx` | Planned: Preserved |
| P-03 | Global Sign Out / Lock Terminal (`logout`) | Staff, Admin | `SystemHeader.tsx`, `SidebarNav.tsx` | `SystemHeader.tsx`, `SidebarNav.tsx` | Planned: Preserved |
| P-04 | Staff restricted to `6` Operations tabs (`dashboard..billing`) | Staff | `App.tsx`, `SidebarNav.tsx` | `App.tsx`, `SidebarNav.tsx` | Planned: Preserved |
| P-05 | Admin access to `7` Management/Settings tabs (`reports..security`) | Admin | `App.tsx`, `SidebarNav.tsx` | `App.tsx`, `SidebarNav.tsx` | Planned: Preserved |
| P-06 | Admin PIN + Reason gate before Session/Order/Bill void (`AdminDeleteConfirmModal`) | Staff & Admin | `AdminDeleteConfirmModal.tsx` | `AdminDeleteConfirmModal.tsx` | Planned: Preserved |

---

## 2. Shell, Header & Global Telemetry

| ID | Feature / Control | Baseline Location | Target Plan | Status |
|---|---|---|---|---|
| P-07 | Venue identity (`TCN` + `The Cue Nation`) | `SystemHeader.tsx:94-101` | `SystemHeader.tsx` | Planned: Preserved (no clip @ 320px) |
| P-08 | Active tables & active KOT badge indicators | `SystemHeader.tsx:103-112` | `SystemHeader.tsx` | Planned: Preserved (`OOS-02` optional) |
| P-09 | Live Cloud Sync pill (`Synced` / `Syncing...` / `Offline`) | `SystemHeader.tsx:118-152` | `SystemHeader.tsx` | Planned: Preserved |
| P-10 | Offline Queue count pill + tap to `flushOfflineQueue()` | `SystemHeader.tsx:155-170` | `SystemHeader.tsx` | Planned: Preserved |
| P-11 | Manual Cloud Sync (`RefreshCw`) button + Live Clock | `SystemHeader.tsx:173-188` | `SystemHeader.tsx` | Planned: Preserved |
| P-12 | Desktop Sidebar grouped sections + Quick `New Booking` CTA | `SidebarNav.tsx:189-235` | `SidebarNav.tsx` | Planned: Preserved (`72px` tablet rail + `240px` desktop) |
| P-13 | Mobile bottom nav tabs + slide-over `More` navigation drawer | `MainLayout.tsx:127-205` | `MainLayout.tsx` | Planned: Preserved (5 tabs + `Bookings` in `More`/Floor header) |
| P-14 | PWA Install banner (iOS instructions / Android install prompt + dismiss) | `PWAInstallPrompt.tsx` | `PWAInstallPrompt.tsx` | Planned: Preserved (`44px` close) |
| P-15 | Toast notification alerts (Success/Error/Info/Warning + Dismiss) | `ToastContext.tsx` | `ToastContext.tsx` | Planned: Preserved (repositioned above nav) |
| P-16 | React ErrorBoundary crash recovery + JSON state backup download | `ErrorBoundary.tsx` | `ErrorBoundary.tsx` | Planned: Preserved |

---

## 3. Floor Command & Tables Arena (`dashboard`, `tables`)

| ID | Feature / Action / Field | Role | Baseline | Target Plan | Status |
|---|---|---|---|---|---|
| P-17 | KPI Cards (`Active Tables`, `Today/Overall Revenue`, `Open KOTs`, `Pool vs Snooker`) | Staff, Admin | `DashboardOverview.tsx` | `DashboardOverview.tsx` | Planned: Preserved |
| P-18 | Today / Overall KPI Period Switcher | Staff, Admin | `DashboardOverview.tsx` | `DashboardOverview.tsx` | Planned: Preserved |
| P-19 | Admin Dashboard View Tabs (`Floor`, `Table Hours & Ironing`, `Analytics`, `All`) | Admin | `DashboardOverview.tsx:323-365` | `DashboardOverview.tsx` | Planned: Preserved |
| P-20 | Cloth Care tracker (light/moderate/heavy wear bands, Log Ironing button, history) | Admin | `AdminTableUsageTracker.tsx` | `AdminTableUsageTracker.tsx` | Planned: Preserved |
| P-21 | Analytics Recharts (Revenue trend, Table utilization, Café categories, Hourly traffic, Date range filter) | Admin | `DashboardAnalyticsCharts.tsx` | `DashboardAnalyticsCharts.tsx` | Planned: Preserved |
| P-22 | Arena Table Filter Pills (`All`, `Pool`, `Snooker`) | Staff, Admin | `TableFloorPlan.tsx` | `TableFloorPlan.tsx` | Planned: Preserved (`>=8px` gap) |
| P-23 | Live Table Card: Name, Short Code, Rate/hr, Cloth color, Status badge, 1s live timer, Running charge, Start/End/Paused timestamps, Player name/phone, Previous session box | Staff, Admin | `TableCard.tsx` | `TableCard.tsx` | Planned: Preserved (compact mobile layout) |
| P-24 | `Start Game Session` + Customer autocomplete + 1–4 Player selector + Booking prefill + Notes (`StartSessionDialog`) | Staff, Admin | `StartSessionDialog.tsx` | `StartSessionDialog.tsx` | Planned: Preserved (`44px` pills) |
| P-25 | `Pause` / `Resume` active session (`pauseSession` / `resumeSession`) | Staff, Admin | `TableCard.tsx:331-352` | `TableCard.tsx` | Planned: Preserved |
| P-26 | `Shift` (Transfer active table + linked café orders via `TransferTableModal`) | Staff, Admin | `TransferTableModal.tsx` | `TransferTableModal.tsx` | Planned: Preserved |
| P-27 | `Café Items` modal (`TableCafeItemsModal`: view orders, qty `+/-`, remove item, add menu item, add custom off-menu item) | Staff, Admin | `TableCafeItemsModal.tsx` | `TableCafeItemsModal.tsx` (`Modal.tsx`) | Planned: Preserved (`44px` controls + `aria-label`) |
| P-28 | `Stop Timer & Preview Bill` (`onSettleBill` -> pauses active session -> `SettleBillModal`) | Staff, Admin | `TableCard.tsx:384-398` | `TableCard.tsx` | Planned: Preserved |
| P-29 | Soft-delete / Void active session (`AdminDeleteConfirmModal` + reason + Admin PIN) | Staff, Admin | `TableCard.tsx:155-163,433-449` | `TableCard.tsx` | Planned: Preserved |

---

## 4. Bookings, Café POS & Kitchen KOT (`bookings`, `cafe`, `kitchen`)

| ID | Feature / Action / Field | Role | Baseline | Target Plan | Status |
|---|---|---|---|---|---|
| P-30 | Create Booking (`tableId`, `date`, `startTime`, `duration`, `players`, `customerName/Phone`, `advanceDeposit`, `notes`, double-booking conflict check) | Staff, Admin | `BookingManager.tsx:647` | `BookingManager.tsx` (`Modal.tsx`) | Planned: Preserved |
| P-31 | Bookings Search, Status Filters (`All`, `Confirmed`, `Checked In`, `Cancelled`), KPI summary cards | Staff, Admin | `BookingManager.tsx` | `BookingManager.tsx` | Planned: Preserved |
| P-32 | Check-In Booking (starts live session cleanly), Cancel Booking, Clear All Bookings (Admin PIN/confirm) | Staff / Admin (Clear) | `BookingManager.tsx:223,248,491` | `BookingManager.tsx` (`ConfirmDialog`) | Planned: Preserved |
| P-33 | Export Bookings CSV & Print Bookings Audit PDF (`exportBookings.ts`) | Staff, Admin | `BookingManager.tsx` | `BookingManager.tsx` | Planned: Preserved |
| P-34 | Café POS Mode Switch (`Menu Catalog` vs `Active Bills`), Search & Category Pills (`MenuCatalog.tsx`) | Staff, Admin | `CafePOS.tsx`, `MenuCatalog.tsx` | `CafePOS.tsx` (+ mobile cart sheet) | Planned: Preserved |
| P-35 | Cart Destination (`Walk-In` vs Active Table), Guest AutoSuggest, Qty `+/-`/Remove, Notes, Dispatch KOT / Generate Direct Bill (`OrderCart.tsx`) | Staff, Admin | `OrderCart.tsx` | `OrderCart.tsx` | Planned: Preserved |
| P-36 | Settle Standalone Café Order (`SettleCafeBillModal`: customer, discount, split/single mode, wallet balance, invoice) | Staff, Admin | `SettleCafeBillModal.tsx` | `SettleCafeBillModal.tsx` | Planned: Preserved |
| P-37 | Admin Quick Add/Edit/Delete Menu Item directly in `MenuCatalog` | Admin | `MenuCatalog.tsx:160-285` | `MenuCatalog.tsx` (`Modal.tsx` + `ConfirmDialog`) | Planned: Preserved |
| P-38 | Kitchen KOT Board: 4 stages (`pending`, `cooking`, `ready`, `served`), Mobile Stage tabs, Advance button, Settle ready walk-in, Void KOT (`AdminDeleteConfirmModal`) | Staff, Admin | `KitchenOrdersView.tsx` | `KitchenOrdersView.tsx` | Planned: Preserved (`44px` buttons + `aria-label`) |

---

## 5. Billing, Settlement, Reports & CRM (`billing`, `reports`, `crm`)

| ID | Feature / Action / Field | Role | Baseline | Target Plan | Status |
|---|---|---|---|---|---|
| P-39 | `SettleBillModal`: Guest lookup, session charges preview, inline café qty `+/-`/remove/add/custom item, Discount (`₹` + reason), Tax/GST toggle, Split Payment (`Split Evenly` / multi-mode), Wallet deduction check, `Edit Bill` link, Confirm & Settle + Void session | Staff, Admin | `SettleBillModal.tsx` | `SettleBillModal.tsx` (Bottom Sheet + Sticky Footer) | Planned: Preserved |
| P-40 | `TransactionHistory`: Today/Overall KPIs, Search, Status/Mode filters, CSV export, Manual Notebook Entry trigger, View Receipt, Edit Bill (Admin), Delete/Void Bill (`AdminDeleteConfirmModal`), Clear All (`ConfirmDialog`) | Staff / Admin | `TransactionHistory.tsx` | `TransactionHistory.tsx` | Planned: Preserved |
| P-41 | `EditBillModal` & `EditBillAmountModal`: Full invoice edit (customer, timestamps, line items add/remove/price, tax/GST presets, discount, split shares, audit log entry) | Admin | `EditBillModal.tsx`, `EditBillAmountModal.tsx` | Same (`Modal.tsx` sticky footer) | Planned: Preserved |
| P-42 | `ManualNotebookEntryModal`: `Table` / `Café` / `Combined` tabs, table selector, duration presets (`30m..3h`), guest search, itemization, discount/payment modes/split/cashier notes | Staff, Admin | `ManualNotebookEntryModal.tsx` | Same (crisp icons + `44px` chips + sticky footer) | Planned: Preserved |
| P-43 | `InvoiceReceipt`: Visual preview + Print Thermal Receipt button (`printThermalReceipt`) | Staff, Admin | `InvoiceReceipt.tsx` | `InvoiceReceipt.tsx` | Planned: Preserved |
| P-44 | `RevenueReports`: Today/Week/Month/All/Custom date filters, Search, Gross/Collected/Avg/Void KPIs, Table vs Café split, Cash/UPI/Card/Wallet cards, Detailed ledger, CSV Export + Print | Admin | `RevenueReports.tsx` | `RevenueReports.tsx` | Planned: Preserved |
| P-45 | `CustomerList` & `CustomerDetailModal`: Search, Loyalty badges, Wallet Balance + Visits + Spent metrics, Add/Edit Customer, Top Up Wallet (`+100/500/1000` presets), Detailed History/Wallet Ledger, Delete Customer, Clear All (`ConfirmDialog`) | Admin | `CustomerList.tsx`, `CustomerDetailModal.tsx` | Same (`768px` overflow fixed) | Planned: Preserved |

---

## 6. Admin Studios & System Settings (`table-studio`, `cafe-studio`, `receipt-settings`, `database`, `security`)

| ID | Feature / Action / Field | Role | Baseline | Target Plan | Status |
|---|---|---|---|---|---|
| P-46 | `TableStudio`: Add/Edit/Delete table (`name`, `shortCode`, `type`, `size`, `clothColor`, `ratePerHour`, `description`), Toggle Maintenance, Quick Arena Presets | Admin | `TableStudio.tsx` | Same (`Modal.tsx`, `ConfirmDialog`, `aria-label`s) | Planned: Preserved |
| P-47 | `CafeMenuStudio`: Quick-add bar, Search, Category/Veg/Availability filters, Stock toggle, Add/Edit Modal, Delete/Reset Menu | Admin | `CafeMenuStudio.tsx` | Same (`Modal.tsx`, `ConfirmDialog`, `44px` toggles) | Planned: Preserved |
| P-48 | `ReceiptSettings`: Store name/tagline/address/cashier/footer fields, `58mm`/`80mm` width pills, 4 visibility toggles (`StartEndTime`, `Cashier`, `PaymentMode`, `CustomerName`), Save & Reset (`ConfirmDialog`), Live HTML Receipt Preview | Admin | `ReceiptSettings.tsx` | Same (`44px` full-row toggle checkboxes) | Planned: Preserved |
| P-49 | `DatabaseSettings`: Live Supabase Project URL & Anon Key fields, Test Latency, Save Override, Wipe Local Data (`ConfirmDialog`), Schema SQL editor quick link | Admin | `DatabaseSettings.tsx` | Same | Planned: Preserved |
| P-50 | `SecuritySettings`: Inspect/Reveal Admin & Staff current PINs, Current Admin PIN verify + Change Admin/Staff PIN inputs + Confirm inputs, Save PINs, Restore Default Passcodes (`ConfirmDialog`) | Admin | `SecuritySettings.tsx` | Same (`0` overflow at `320px`) | Planned: Preserved |
