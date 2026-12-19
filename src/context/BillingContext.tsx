import React, { useContext, useState, useEffect, useRef } from 'react';
import { createHmrContext } from '../utils/hmrContext';
import { Bill, BillLineItem, BillAuditEntry, PaymentMethod, SplitPaymentShare, UpdateBillInput } from '../types/billing.types';
import { INITIAL_BILLS } from '../data/mockBills';
import { loadFromStorage, saveToStorage, clearBillsStorage } from '../utils/storage';
import { useTables } from './TableContext';
import { useCafe } from './CafeContext';
import { useCustomers } from './CustomerContext';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { calculateElapsedSeconds, calculateSessionCharge } from '../utils/timer';
import { formatTimeOnly, getLocalDateString, getBillDateString, generateEntityId, computeNextInvoiceNumber } from '../utils/formatters';
import { resolveBillTableType } from '../utils/tableType';
import { MEMBERSHIP_BENEFITS } from '../data/initialCustomers';
import { dbService, mergeRemoteWithPending, getAdaptivePollMs } from '../services/db';

export interface SettleSessionOptions {
  tableId: string;
  paymentMethod: PaymentMethod;
  splitShares?: SplitPaymentShare[];
  customDiscountAmount?: number;
  discountReason?: string;
  cashierName?: string;
  customerName?: string;
  customerPhone?: string;
  customItems?: { name: string; quantity: number; price: number }[];
  tableChargeOverride?: number;
  finalTotalOverride?: number;
  editAuditEntry?: BillAuditEntry;
}

export interface SettleCafeBillOptions {
  orderId?: string; // If settling an existing CafeOrder
  customerName?: string;
  customerPhone?: string;
  customerId?: string;
  items: { name: string; quantity: number; price: number; notes?: string }[];
  subtotal?: number;
  discountAmount?: number;
  discountReason?: string;
  paymentMethod: PaymentMethod;
  splitShares?: SplitPaymentShare[];
  destination?: 'counter' | 'takeaway';
  cashierName?: string;
  notes?: string;
}

export interface ManualBillInput {
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  durationMinutes?: number;
  entryType: 'table' | 'cafe' | 'both';
  tableId?: string;
  tableName?: string;
  ratePerHour?: number;
  tableCharge: number;
  cafeCharge: number;
  discountAmount?: number;
  discountReason?: string;
  finalTotal: number;
  paymentMethod: PaymentMethod;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  shouldCreateOrUpdateCustomer?: boolean;
  notes?: string;
  cashierName?: string;
}

interface BillingContextType {
  bills: Bill[];
  settleTableBill: (options: SettleSessionOptions) => Promise<Bill | null>;
  settleQuickCafeBill: (orderId: string, paymentMethod: PaymentMethod) => Promise<Bill | null>;
  settleStandaloneCafeBill: (options: SettleCafeBillOptions) => Promise<Bill | null>;
  collectPendingBillPayment: (
    billId: string,
    paymentMethod: Exclude<PaymentMethod, 'pending'>,
    splitShares?: SplitPaymentShare[],
    notes?: string
  ) => Promise<{ success: boolean; bill?: Bill; error?: string }>;
  addManualBill: (input: ManualBillInput) => Bill;
  editBillAmount: (
    billId: string,
    newAmount: number,
    reason: string,
    adminPin: string,
    staffName: string
  ) => Promise<{ success: boolean; error?: string }>;
  softDeleteBill: (
    billId: string,
    reason: string,
    adminPin: string,
    staffName: string
  ) => Promise<{ success: boolean; error?: string }>;
  deleteBill: (billId: string) => Promise<void>;
  clearAllBills: () => Promise<void>;
  refreshBills: () => Promise<void>;
  updateBillDetails: (
    billId: string,
    updates: { customerName?: string; customerPhone?: string; notes?: string }
  ) => Promise<void>;
  updateBill: (
    billId: string,
    updates: UpdateBillInput,
    options?: { changedBy?: string; reason?: string; adminPin?: string }
  ) => Promise<{ success: boolean; bill?: Bill; queuedOffline?: boolean; error?: string }>;
  getPendingFolioForTable: (tableId: string) => {
    tableCharge: number;
    billedMinutes: number;
    billedHours: number;
    ratePerMinute: number;
    elapsedSeconds: number;
    cafeCharge: number;
    cafeItems: { name: string; quantity: number; price: number }[];
    subtotal: number;
    tierDiscountAmount: number;
    suggestedGst: number;
    estimatedTotal: number;
  } | null;
  activeBillModal: Bill | null;
  setActiveBillModal: (bill: Bill | null) => void;
  totalCloudBillsCount: number | null;
  hasMoreBills: boolean;
  isLoadingMoreBills: boolean;
  loadOlderBills: () => Promise<number>;
  ensureBillsLoadedThrough: (minDateStr: string) => Promise<void>;
  isLoading: boolean;
  isSyncing: boolean;
}

const BillingContext = createHmrContext<BillingContextType>('BillingContext');

export const BillingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { tables, activeSessionsMap, endSession, bookings } = useTables();
  const { orders, markOrdersBilled, reconcileItemsStockDelta } = useCafe();
  const { customers, deductWallet, updateCustomer, addCustomer } = useCustomers();
  const { isAdmin, pins, currentUser } = useAuth();
  const { warning } = useToast();

  const authorizePaymentSettlement = async (
    paymentMethod: PaymentMethod,
    customerId: string | undefined,
    totalAmount: number,
    billId: string,
    splitShares?: SplitPaymentShare[],
    customerName?: string
  ): Promise<boolean> => {
    if (paymentMethod === 'pending') {
      if (!customerId && !(customerName && customerName.trim())) {
        warning('Enter customer name for Pending / Credit receivable.', 'Customer Required');
        return false;
      }
      return true;
    }

    if (paymentMethod === 'split') {
      if (!Array.isArray(splitShares) || splitShares.length === 0) {
        warning('Provide valid split payment amounts before settling.');
        return false;
      }
      if (splitShares.some((s) => !Number.isFinite(s.amount) || s.amount < 0)) {
        warning('Split payment shares cannot be negative.');
        return false;
      }
      const splitTotal = splitShares.reduce((sum, s) => sum + s.amount, 0);
      if (Math.abs(splitTotal - totalAmount) > 0.5) {
        warning('Split payment breakdown must equal the final total.');
        return false;
      }
      const walletShare = splitShares
        .filter((s) => s.method === 'wallet')
        .reduce((sum, s) => sum + s.amount, 0);
      if (walletShare > 0) {
        if (!customerId) {
          warning('Select or link a registered member before charging Member Wallet.');
          return false;
        }
        const txnId = generateEntityId('wtx');
        const safeRes = await dbService.deductWalletSafe(
          customerId,
          walletShare,
          billId,
          txnId,
          `Split payment for Bill #${billId}`,
          currentUser?.name || 'Operator'
        );
        if (safeRes && !safeRes.ok) {
          warning(safeRes.error || 'Insufficient wallet credit for wallet split share.');
          return false;
        }
        if (
          !deductWallet(customerId, walletShare, billId, {
            serverNewBalance: safeRes?.newBalance,
            txnId,
          })
        ) {
          warning('Insufficient wallet credit for wallet split share.');
          return false;
        }
      }
      return true;
    }

    if (paymentMethod === 'wallet') {
      if (!customerId) {
        warning('Select or link a registered member before charging Member Wallet.');
        return false;
      }
      const txnId = generateEntityId('wtx');
      const safeRes = await dbService.deductWalletSafe(
        customerId,
        totalAmount,
        billId,
        txnId,
        `Payment for Bill #${billId}`,
        currentUser?.name || 'Operator'
      );
      if (safeRes && !safeRes.ok) {
        warning(safeRes.error || 'Insufficient wallet credit. Please select an alternate payment method or top up.');
        return false;
      }
      if (
        !deductWallet(customerId, totalAmount, billId, {
          serverNewBalance: safeRes?.newBalance,
          txnId,
        })
      ) {
        warning('Insufficient wallet credit. Please select an alternate payment method or top up.');
        return false;
      }
    }
    return true;
  };
  const inFlightSettlementsRef = useRef<Set<string>>(new Set());
  const inFlightCollectionsRef = useRef<Set<string>>(new Set());
  const inFlightOrderSettlesRef = useRef<Set<string>>(new Set());
  const bookingsRef = useRef(bookings);
  bookingsRef.current = bookings;
  const customersRef = useRef(customers);
  customersRef.current = customers;

  // Helper to ensure customer phone numbers from bookings & CRM are synced to bills
  const reconcileBillsWithBookings = (rawBills: Bill[]): Bill[] => {
    const currentBookings = bookingsRef.current;
    const currentCustomers = customersRef.current;
    return rawBills.map((b) => {
      if (!b.customerPhone || b.customerPhone.trim() === '') {
        const trimmedName = b.customerName.toLowerCase().trim();
        // Check matching booking
        const matchedBkg = currentBookings.find(
          (bk) => bk.customerPhone && bk.customerName.toLowerCase().trim() === trimmedName
        );
        if (matchedBkg && matchedBkg.customerPhone) {
          return { ...b, customerPhone: matchedBkg.customerPhone };
        }
        // Check CRM customer
        const matchedCust = currentCustomers.find(
          (c) =>
            (b.customerId && c.id === b.customerId && c.phone) ||
            (c.phone && c.name.toLowerCase().trim() === trimmedName)
        );
        if (matchedCust && matchedCust.phone) {
          return { ...b, customerPhone: matchedCust.phone };
        }
      }
      return b;
    });
  };

  const [bills, setBills] = useState<Bill[]>(() =>
    loadFromStorage('bills', INITIAL_BILLS)
  );
  const billsRef = useRef<Bill[]>(bills);
  billsRef.current = bills;

  const [activeBillModal, setActiveBillModal] = useState<Bill | null>(null);
  const [totalCloudBillsCount, setTotalCloudBillsCount] = useState<number | null>(null);
  const [hasMoreBills, setHasMoreBills] = useState<boolean>(false);
  const [isLoadingMoreBills, setIsLoadingMoreBills] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const BILLS_PAGE_SIZE = 1000;

  const mergeHeadWithOlderPages = (
    remoteHead: Bill[],
    prevBills: Bill[],
    pending: { upserts: Set<string>; deletes: Set<string> }
  ): Bill[] => {
    const mergedHead = mergeRemoteWithPending(
      remoteHead,
      prevBills,
      pending,
      (local, rb) =>
        Boolean(
          local.updatedAt &&
            (!rb.updatedAt || new Date(local.updatedAt).getTime() > new Date(rb.updatedAt).getTime())
        )
    );
    const seenIds = new Set(mergedHead.map((b) => b.id));
    const oldestHeadTime = remoteHead.length > 0 ? remoteHead[remoteHead.length - 1].createdAt : '';
    const preservedOlder = prevBills.filter(
      (b) =>
        !seenIds.has(b.id) &&
        !pending.deletes.has(b.id) &&
        oldestHeadTime &&
        (b.createdAt || '') <= oldestHeadTime
    );
    return [...mergedHead, ...preservedOlder];
  };

  useEffect(() => {
    if (!currentUser) {
      setIsLoading(false);
      setIsSyncing(false);
      return;
    }
    const syncBillsFromCloud = () => {
      setIsSyncing(true);
      dbService
        .fetchBillsPage(0, BILLS_PAGE_SIZE)
        .then((res) => {
          if (res !== null) {
            const pending = dbService.getPendingEntityIds('bill');
            if (res.totalCount !== null) setTotalCloudBillsCount(res.totalCount);
            setBills((prev) => {
              const combined = mergeHeadWithOlderPages(res.bills, prev, pending);
              const reconciled = reconcileBillsWithBookings(combined);
              saveToStorage('bills', reconciled);
              setHasMoreBills(
                res.totalCount !== null
                  ? reconciled.length < res.totalCount && res.bills.length >= BILLS_PAGE_SIZE
                  : res.bills.length >= BILLS_PAGE_SIZE
              );
              return reconciled;
            });
          }
        })
        .finally(() => {
          setIsLoading(false);
          setIsSyncing(false);
        });
    };

    // Initial fetch on mount
    syncBillsFromCloud();

    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNext = () => {
      pollTimer = setTimeout(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          syncBillsFromCloud();
        }
        scheduleNext();
      }, getAdaptivePollMs());
    };
    scheduleNext();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncBillsFromCloud();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    // Listen to live bill settlements and deletions (Staff POS settlements streaming to Admin)
    const unsubBill = dbService.onBillChange((bill, action) => {
      if (action === 'DELETE') {
        if (bill.id === '__ALL__') {
          setBills([]);
          clearBillsStorage();
          saveToStorage('bills', []);
        } else {
          setBills((prev) => {
            const next = prev.filter((b) => b.id !== bill.id);
            saveToStorage('bills', next);
            return next;
          });
        }
      } else {
        setBills((prev) => {
          const idx = prev.findIndex((b) => b.id === bill.id);
          let next: Bill[];
          if (idx > -1) {
            next = [...prev];
            next[idx] = bill;
          } else {
            next = [bill, ...prev];
          }
          const reconciled = reconcileBillsWithBookings(next);
          saveToStorage('bills', reconciled);
          return reconciled;
        });
      }
    });

    return () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibility);
      unsubBill();
    };
  }, [currentUser?.id]);

  useEffect(() => {
    saveToStorage('bills', bills);
  }, [bills]);

  /**
   * Previews current live table charges and attached cafe orders before committing
   */
  const getPendingFolioForTable = (tableId: string) => {
    const table = tables.find((t) => t.id === tableId);
    const session = activeSessionsMap[tableId];
    if (!table || !session) return null;

    const elapsedSeconds = calculateElapsedSeconds(session);
    const { billedMinutes, billedHours, ratePerMinute, amount: tableCharge } = calculateSessionCharge(
      elapsedSeconds,
      session.ratePerHour,
      table.minMinutes,
      session.ratePerMinute
    );

    // Collect only active, unbilled cafe orders explicitly linked to this live session
    const linkedOrders = orders.filter(
      (o) =>
        !o.isBilled &&
        !o.isDeleted &&
        o.status !== 'cancelled' &&
        Boolean(session.linkedCafeOrderIds && session.linkedCafeOrderIds.includes(o.id))
    );
    const cafeCharge = linkedOrders.reduce((sum, o) => sum + o.subtotal, 0);

    const cafeItems = linkedOrders.flatMap((o) =>
      o.items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        price: i.price,
      }))
    );

    const subtotal = tableCharge + cafeCharge;

    // Membership tier discount check
    let tierDiscountAmount = 0;
    if (session.customerId) {
      const customer = customers.find((c) => c.id === session.customerId);
      if (customer && customer.tier) {
        const benefit = MEMBERSHIP_BENEFITS[customer.tier];
        if (benefit) {
          const tableDisc = (tableCharge * benefit.tableDiscountPercent) / 100;
          const cafeDisc = (cafeCharge * benefit.cafeDiscountPercent) / 100;
          tierDiscountAmount = Math.round(tableDisc + cafeDisc);
        }
      }
    }

    const netBeforeTax = Math.max(0, subtotal - tierDiscountAmount);
    const suggestedGst = 0; // GST removed per operational standard
    const estimatedTotal = netBeforeTax;

    return {
      tableCharge,
      billedMinutes,
      billedHours,
      ratePerMinute,
      elapsedSeconds,
      cafeCharge,
      cafeItems,
      subtotal,
      tierDiscountAmount,
      suggestedGst,
      estimatedTotal,
    };
  };

  const settleTableBill = async (options: SettleSessionOptions): Promise<Bill | null> => {
    const table = tables.find((t) => t.id === options.tableId);
    const session = activeSessionsMap[options.tableId];
    if (!table || !session) return null;
    if (inFlightSettlementsRef.current.has(session.id)) return null;
    inFlightSettlementsRef.current.add(session.id);
    try {
      const folio = getPendingFolioForTable(options.tableId);
      if (!folio) return null;

      const effectiveTableCharge =
        options.tableChargeOverride !== undefined ? options.tableChargeOverride : folio.tableCharge;

      const cafeItemsToBill =
        options.customItems !== undefined
          ? options.customItems
          : folio.cafeItems;

      const effectiveCafeCharge = cafeItemsToBill.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      );

      const subtotal = effectiveTableCharge + effectiveCafeCharge;
      const discount = (options.customDiscountAmount || 0) + folio.tierDiscountAmount;
      const finalTotal = Math.max(0, subtotal - discount);
      const effectiveFinalTotal =
        options.finalTotalOverride !== undefined ? options.finalTotalOverride : finalTotal;

      const finalCustomerName =
        (options.customerName && options.customerName.trim()) ||
        session.primaryCustomerName ||
        'Walk-in Guest';
      const finalCustomerPhone =
        options.customerPhone !== undefined
          ? options.customerPhone.trim() || undefined
          : session.primaryCustomerPhone;

      const newBillId = generateEntityId('bill');
      const invoiceNumber = await dbService.getNextInvoiceNumber(new Date().getFullYear(), bills);

      // Reconcile only the delta between already-ordered KOT items and checkout edits
      if (options.customItems !== undefined) {
        const stockRes = await reconcileItemsStockDelta({
          prevItems: folio.cafeItems,
          nextItems: cafeItemsToBill,
          referenceId: newBillId,
          mode: 'bill_edit',
          reasonPrefix: `Table checkout adjustment (${table.name} #${invoiceNumber})`,
          movementKeySuffix: 'settle_adj',
          enforceStock: true,
        });
        if (!stockRes.ok) {
          warning(stockRes.error || 'Insufficient inventory stock for selected item.', 'Out of Stock');
          return null;
        }
      }

      // Validate payment & deduct wallet credit (never settle for free if unlinked)
      if (
        !(await authorizePaymentSettlement(
          options.paymentMethod,
          session.customerId,
          effectiveFinalTotal,
          newBillId,
          options.splitShares,
          finalCustomerName
        ))
      ) {
        return null;
      }

      const sessionEndTime = session.endTime || session.pausedAt || new Date().toISOString();
      const effectiveRatePerMinute =
        session.ratePerMinute ?? folio.ratePerMinute ?? Number((session.ratePerHour / 60).toFixed(2));

      // Line items
      const lineItems: BillLineItem[] = [
        {
          id: generateEntityId('li_tbl'),
          type: 'table_time',
          title: `${table.name} (${folio.billedMinutes} mins)`,
          subtitle: `Time: ${formatTimeOnly(session.startTime)} – ${formatTimeOnly(sessionEndTime)} (${folio.billedMinutes}m @ ₹${effectiveRatePerMinute.toFixed(2)}/min · ₹${session.ratePerHour}/hr)`,
          quantity: 1,
          unitPrice: effectiveTableCharge,
          totalPrice: effectiveTableCharge,
        },
        ...cafeItemsToBill.map((item) => ({
          id: generateEntityId('li_cafe'),
          type: 'cafe_item' as const,
          title: item.name,
          quantity: item.quantity,
          unitPrice: item.price,
          totalPrice: item.price * item.quantity,
        })),
      ];

      const isPurePending =
        options.paymentMethod === 'pending' ||
        (options.paymentMethod === 'split' &&
          Boolean(options.splitShares?.length) &&
          options.splitShares!.every((s) => s.method === 'pending' || s.amount <= 0));

      const settledBill: Bill = {
        id: newBillId,
        invoiceNumber,
        sessionId: session.id,
        tableId: table.id,
        tableName: table.name,
        tableType: table.type,
        sessionStartTime: session.startTime,
        sessionEndTime: sessionEndTime,
        customerId: session.customerId,
        customerName: finalCustomerName,
        customerPhone: finalCustomerPhone,
        items: lineItems,
        tableCharge: effectiveTableCharge,
        cafeCharge: effectiveCafeCharge,
        subtotal,
        discountAmount: discount,
        discountReason: options.discountReason || (folio.tierDiscountAmount > 0 ? 'Member Tier Privilege' : undefined),
        taxGstAmount: 0,
        finalTotal: effectiveFinalTotal,
        status: isPurePending ? 'pending' : 'settled',
        paymentMethod: options.paymentMethod,
        splitDetails: options.splitShares,
        createdAt: session.startTime,
        settledAt: new Date().toISOString(),
        settledByStaff: options.cashierName || 'Floor Manager',
        auditLog: options.editAuditEntry ? [options.editAuditEntry] : undefined,
      };

      // Update customer stats using effectiveFinalTotal
      if (session.customerId) {
        const cust = customersRef.current.find((c) => c.id === session.customerId);
        if (cust) {
          updateCustomer(cust.id, {
            totalVisits: cust.totalVisits + 1,
            totalSpent: cust.totalSpent + (isPurePending ? 0 : effectiveFinalTotal),
            lastVisit: getLocalDateString(),
            phone: finalCustomerPhone || cust.phone,
          });
        }
      }

      // Mark linked cafe orders as served & billed in local state and Supabase
      const linkedOrders = orders.filter(
        (o) =>
          !o.isBilled &&
          !o.isDeleted &&
          o.status !== 'cancelled' &&
          Boolean(session.linkedCafeOrderIds && session.linkedCafeOrderIds.includes(o.id))
      );
      if (linkedOrders.length > 0) {
        markOrdersBilled(
          linkedOrders.map((o) => o.id),
          settledBill.id
        );
      }

      // Finalize session & free up table
      endSession(options.tableId);

      // Save bill
      setBills((prev) => [settledBill, ...prev]);
      setActiveBillModal(settledBill);
      dbService.syncBill(settledBill);

      return settledBill;
    } finally {
      setTimeout(() => inFlightSettlementsRef.current.delete(session.id), 1500);
    }
  };

  const updateBillDetails = async (
    billId: string,
    updates: { customerName?: string; customerPhone?: string; notes?: string }
  ) => {
    if (!isAdmin) return;
    const existing = bills.find((b) => b.id === billId);
    if (!existing) return;

    const updatedBill: Bill = {
      ...existing,
      customerName: updates.customerName !== undefined ? updates.customerName.trim() : existing.customerName,
      customerPhone: updates.customerPhone !== undefined ? (updates.customerPhone.trim() || undefined) : existing.customerPhone,
      notes: updates.notes !== undefined ? (updates.notes.trim() || undefined) : existing.notes,
      updatedAt: new Date().toISOString(),
    };

    setBills((prev) => {
      const next = prev.map((b) => (b.id === billId ? updatedBill : b));
      saveToStorage('bills', next);
      return next;
    });
    setActiveBillModal((prev) => (prev && prev.id === billId ? updatedBill : prev));
    await dbService.syncBill(updatedBill);
  };

  const updateBill = async (
    billId: string,
    updates: UpdateBillInput,
    options?: { changedBy?: string; reason?: string; adminPin?: string }
  ): Promise<{ success: boolean; bill?: Bill; queuedOffline?: boolean; error?: string }> => {
    if (!isAdmin && options?.adminPin?.trim() !== pins.admin) {
      return { success: false, error: 'Admin authorization PIN is required to edit a settled invoice.' };
    }
    const targetBill = bills.find((b) => b.id === billId);
    if (!targetBill) {
      return { success: false, error: 'Saved bill not found in ledger.' };
    }

    const trimmedName = updates.customerName.trim();
    if (!trimmedName) {
      return { success: false, error: 'Customer name is required.' };
    }

    if (!updates.createdAt || Number.isNaN(new Date(updates.createdAt).getTime())) {
      return { success: false, error: 'Please enter a valid invoice date and time.' };
    }

    if (!Array.isArray(updates.items) || updates.items.length === 0) {
      return { success: false, error: 'Add at least one line item to the invoice.' };
    }

    for (const item of updates.items) {
      if (!item.title.trim()) {
        return { success: false, error: 'Every line item must have a name or description.' };
      }
      if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
        return { success: false, error: `Quantity must be greater than 0 for "${item.title.trim()}".` };
      }
      if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
        return { success: false, error: `Price cannot be negative for "${item.title.trim()}".` };
      }
    }

    if (!Number.isFinite(updates.discountAmount) || updates.discountAmount < 0) {
      return { success: false, error: 'Discount cannot be negative.' };
    }
    if (!Number.isFinite(updates.taxGstAmount) || updates.taxGstAmount < 0) {
      return { success: false, error: 'Tax / GST amount cannot be negative.' };
    }
    if (!Number.isFinite(updates.finalTotal) || updates.finalTotal < 0) {
      return { success: false, error: 'Grand total cannot be negative.' };
    }

    if (updates.paymentMethod === 'split') {
      const shares = updates.splitDetails || [];
      if (shares.length === 0) {
        return { success: false, error: 'Add at least one split payment entry.' };
      }
      const hasInvalidShare = shares.some((s) => !Number.isFinite(s.amount) || s.amount < 0);
      if (hasInvalidShare) {
        return { success: false, error: 'Split payment amounts cannot be negative.' };
      }
      const splitSum = shares.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
      if (Math.abs(splitSum - updates.finalTotal) > 0.5) {
        return {
          success: false,
          error: `Split amounts (₹${splitSum.toFixed(2)}) must equal Grand Total (₹${updates.finalTotal.toFixed(2)}).`,
        };
      }
    }

    const normalizedItems: BillLineItem[] = updates.items.map((item) => {
      const qty = Math.round(item.quantity * 100) / 100;
      const price = Math.round(item.unitPrice * 100) / 100;
      return {
        id: item.id || generateEntityId('li_edit'),
        type: item.type,
        title: item.title.trim(),
        subtitle: item.subtitle?.trim() || undefined,
        quantity: qty,
        unitPrice: price,
        totalPrice: Math.round(qty * price * 100) / 100,
      };
    });

    const nowIso = new Date().toISOString();
    const auditEntry: BillAuditEntry = {
      id: generateEntityId('audit'),
      action: 'full_edit',
      originalAmount: targetBill.finalTotal,
      newAmount: Math.round(updates.finalTotal * 100) / 100,
      changedBy: options?.changedBy?.trim() || updates.settledByStaff.trim() || 'Manager',
      timestamp: nowIso,
      reason: options?.reason?.trim() || 'Invoice updated',
    };

    const updatedBill: Bill = {
      ...targetBill,
      customerName: trimmedName,
      customerPhone: updates.customerPhone?.trim() || undefined,
      tableName: updates.tableName?.trim() || undefined,
      settledByStaff: updates.settledByStaff.trim() || targetBill.settledByStaff,
      createdAt: updates.createdAt,
      settledAt: updates.settledAt || (updates.status === 'settled' ? updates.createdAt : targetBill.settledAt),
      updatedAt: nowIso,
      items: normalizedItems,
      tableCharge: Math.round(updates.tableCharge * 100) / 100,
      cafeCharge: Math.round(updates.cafeCharge * 100) / 100,
      subtotal: Math.round(updates.subtotal * 100) / 100,
      discountAmount: Math.round(updates.discountAmount * 100) / 100,
      discountReason: updates.discountReason?.trim() || undefined,
      taxGstAmount: Math.round(updates.taxGstAmount * 100) / 100,
      finalTotal: Math.round(updates.finalTotal * 100) / 100,
      paymentMethod: updates.paymentMethod,
      splitDetails: updates.paymentMethod === 'split' ? updates.splitDetails : undefined,
      status: updates.status,
      notes: updates.notes?.trim() || undefined,
      auditLog: [auditEntry, ...(targetBill.auditLog || [])],
    };

    // Reconcile inventory delta on invoice edits / void-state transitions
    const toCafeItems = (b: Bill) =>
      (b.items || [])
        .filter((i) => i.type === 'cafe_item')
        .map((i) => ({ name: i.title, quantity: i.quantity }));

    const prevCafe = targetBill.status === 'voided' ? [] : toCafeItems(targetBill);
    const nextCafe = updatedBill.status === 'voided' ? [] : toCafeItems(updatedBill);

    const stockRes = await reconcileItemsStockDelta({
      prevItems: prevCafe,
      nextItems: nextCafe,
      referenceId: targetBill.id,
      mode: targetBill.status !== 'voided' && updatedBill.status === 'voided' ? 'bill_void' : 'bill_edit',
      reasonPrefix: `Bill edit #${targetBill.invoiceNumber}: ${options?.reason?.trim() || 'Invoice updated'}`,
      movementKeySuffix:
        targetBill.status !== 'voided' && updatedBill.status === 'voided'
          ? `void_${targetBill.id}`
          : `edit_${targetBill.id}_${nowIso.replace(/[^0-9]/g, '')}`,
      enforceStock: true,
    });
    if (!stockRes.ok) {
      return { success: false, error: stockRes.error || 'Insufficient stock for edited items.' };
    }

    setBills((prev) => {
      const next = prev.map((b) => (b.id === billId ? updatedBill : b));
      saveToStorage('bills', next);
      return next;
    });
    setActiveBillModal((prev) => (prev && prev.id === billId ? updatedBill : prev));

    const syncResult = await dbService.syncBillWithStatus(updatedBill);
    return {
      success: true,
      bill: updatedBill,
      queuedOffline: syncResult.queuedOffline,
      error: syncResult.error,
    };
  };

  /**
   * Settles standalone snacks & drinks cafe order for separate customers
   */
  const settleStandaloneCafeBill = async (options: SettleCafeBillOptions): Promise<Bill | null> => {
    if (!options.items || options.items.length === 0) return null;
    if (options.orderId && inFlightOrderSettlesRef.current.has(options.orderId)) {
      return null;
    }
    if (options.orderId) {
      inFlightOrderSettlesRef.current.add(options.orderId);
    }
    try {
      if (options.orderId) {
        const freshRemoteOrder = await dbService.fetchOrderById(options.orderId);
        if (freshRemoteOrder && (freshRemoteOrder.isBilled || freshRemoteOrder.isDeleted)) {
          warning('This café order was already billed or voided on another device.', 'Already Billed');
          markOrdersBilled([options.orderId], freshRemoteOrder.billId);
          return null;
        }
      }

      const newBillId = generateEntityId('bill_cafe');
      const invoiceNumber = await dbService.getNextInvoiceNumber(new Date().getFullYear(), bills);
      const subtotal =
        options.subtotal !== undefined
          ? options.subtotal
          : options.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const discount = options.discountAmount || 0;
      const finalTotal = Math.max(0, subtotal - discount);

      const existingOrder = options.orderId ? orders.find((o) => o.id === options.orderId) : null;

      // Validate & deduct inventory stock (delta only if settling from existing KOT)
      const stockRes = await reconcileItemsStockDelta({
        prevItems: existingOrder ? existingOrder.items : [],
        nextItems: options.items,
        referenceId: newBillId,
        mode: existingOrder ? 'bill_edit' : 'sale',
        reasonPrefix: `Café POS #${invoiceNumber}`,
        movementKeySuffix: existingOrder ? 'settle_adj' : 'pos_sale',
        enforceStock: true,
      });
      if (!stockRes.ok) {
        warning(stockRes.error || 'Out of stock — cannot generate bill.', 'Stock Unavailable');
        return null;
      }

      const lineItems: BillLineItem[] = options.items.map((item) => ({
        id: generateEntityId('li_cafe'),
        type: 'cafe_item' as const,
        title: item.name,
        subtitle: item.notes ? `Note: ${item.notes}` : undefined,
        quantity: item.quantity,
        unitPrice: item.price,
        totalPrice: item.price * item.quantity,
      }));

      const finalCustomerName =
        (options.customerName && options.customerName.trim()) || 'Walk-in Guest';
      const finalCustomerPhone = options.customerPhone
        ? options.customerPhone.trim() || undefined
        : undefined;

      // Resolve Customer CRM ID before payment check (so Member Wallet matches phone)
      let customerId = options.customerId;
      let matchedCust = customerId ? customers.find((c) => c.id === customerId) : undefined;
      if (!matchedCust && finalCustomerPhone) {
        const cleanPhone = finalCustomerPhone.replace(/[\s-]/g, '');
        matchedCust = customers.find(
          (c) => c.phone && c.phone.replace(/[\s-]/g, '') === cleanPhone
        );
        if (matchedCust) customerId = matchedCust.id;
      }

      // Validate payment & deduct wallet credit (never settle for free if unlinked)
      if (
        !(await authorizePaymentSettlement(
          options.paymentMethod,
          customerId,
          finalTotal,
          newBillId,
          options.splitShares,
          finalCustomerName
        ))
      ) {
        // Undo direct sale deduction cleanly if payment was rejected
        if (!existingOrder) {
          await reconcileItemsStockDelta({
            prevItems: options.items,
            nextItems: [],
            referenceId: newBillId,
            mode: 'order_edit',
            reasonPrefix: `Payment rejected revert #${invoiceNumber}`,
            movementKeySuffix: `revert_${newBillId}`,
          });
        }
        return null;
      }

      const isPurePending =
        options.paymentMethod === 'pending' ||
        (options.paymentMethod === 'split' &&
          Boolean(options.splitShares?.length) &&
          options.splitShares!.every((s) => s.method === 'pending' || s.amount <= 0));

      // Customer CRM stats / auto-creation after payment authorization
      if (finalCustomerPhone) {
        if (matchedCust) {
          updateCustomer(matchedCust.id, {
            totalVisits: (matchedCust.totalVisits || 1) + 1,
            totalSpent: (matchedCust.totalSpent || 0) + (isPurePending ? 0 : finalTotal),
            lastVisit: getLocalDateString(),
          });
        } else {
          const newCust = addCustomer({
            name: finalCustomerName,
            phone: finalCustomerPhone,
            notes: 'Customer created from snacks & drinks order',
          });
          customerId = newCust.id;
          updateCustomer(newCust.id, {
            totalSpent: isPurePending ? 0 : finalTotal,
            lastVisit: getLocalDateString(),
          });
        }
      }

      const settledBill: Bill = {
        id: newBillId,
        invoiceNumber,
        tableName: options.destination === 'takeaway' ? 'Takeaway Counter' : 'Café Lounge / Counter',
        customerId,
        customerName: finalCustomerName,
        customerPhone: finalCustomerPhone,
        items: lineItems,
        tableCharge: 0,
        cafeCharge: subtotal,
        subtotal,
        discountAmount: discount,
        discountReason: options.discountReason || (discount > 0 ? 'Promo Discount' : undefined),
        taxGstAmount: 0,
        finalTotal,
        status: isPurePending ? 'pending' : 'settled',
        paymentMethod: options.paymentMethod,
        splitDetails: options.splitShares,
        createdAt: existingOrder ? existingOrder.createdAt : new Date().toISOString(),
        settledAt: new Date().toISOString(),
        settledByStaff: options.cashierName || 'Café Cashier',
        notes: options.notes,
      };

      // If an existing orderId was passed, mark order as served and billed
      if (options.orderId) {
        markOrdersBilled([options.orderId], settledBill.id);
      }

      setBills((prev) => [settledBill, ...prev]);
      setActiveBillModal(settledBill);
      dbService.syncBill(settledBill);

      return settledBill;
    } finally {
      if (options.orderId) {
        setTimeout(() => inFlightOrderSettlesRef.current.delete(options.orderId!), 1500);
      }
    }
  };

  /**
   * Settles standalone counter cafe order immediately
   */
  const settleQuickCafeBill = async (orderId: string, paymentMethod: PaymentMethod): Promise<Bill | null> => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return null;

    return settleStandaloneCafeBill({
      orderId,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      items: order.items,
      subtotal: order.subtotal,
      paymentMethod,
      destination: order.destination === 'takeaway' ? 'takeaway' : 'counter',
    });
  };

  const collectPendingBillPayment = async (
    billId: string,
    collectedMethod: Exclude<PaymentMethod, 'pending'>,
    splitShares?: SplitPaymentShare[],
    notes?: string
  ): Promise<{ success: boolean; bill?: Bill; error?: string }> => {
    if (inFlightCollectionsRef.current.has(billId)) {
      return { success: false, error: 'Collection already in progress.' };
    }
    inFlightCollectionsRef.current.add(billId);
    try {
      // Check latest server status so 2 devices never double-collect the same Pending invoice
      const freshRemote = await dbService.fetchBillById(billId);
      const targetBill = freshRemote || billsRef.current.find((b) => b.id === billId);
      if (freshRemote) {
        setBills((prev) => {
          const exists = prev.some((b) => b.id === freshRemote.id);
          const next = exists ? prev.map((b) => (b.id === freshRemote.id ? freshRemote : b)) : [freshRemote, ...prev];
          saveToStorage('bills', next);
          return next;
        });
      }
      if (!targetBill || targetBill.isDeleted || targetBill.status === 'voided') {
        return { success: false, error: 'Bill not found or already voided.' };
      }

      const pendingAmount =
        targetBill.paymentMethod === 'split' && targetBill.splitDetails
          ? targetBill.splitDetails
              .filter((s) => s.method === 'pending')
              .reduce((sum, s) => sum + s.amount, 0)
          : targetBill.finalTotal;

      if (pendingAmount <= 0 && targetBill.status !== 'pending') {
        return { success: false, error: 'This invoice was already settled on another device.' };
      }

      const amountToCollect = pendingAmount > 0 ? pendingAmount : targetBill.finalTotal;

      const authorized = await authorizePaymentSettlement(
        collectedMethod,
        targetBill.customerId,
        amountToCollect,
        targetBill.id,
        splitShares,
        targetBill.customerName
      );
      if (!authorized) {
        return { success: false, error: 'Payment authorization failed.' };
      }

      const nowIso = new Date().toISOString();
      let nextPaymentMethod: PaymentMethod = collectedMethod;
      let nextSplitDetails: SplitPaymentShare[] | undefined =
        collectedMethod === 'split' ? splitShares : undefined;

      if (targetBill.paymentMethod === 'split' && targetBill.splitDetails) {
        const nonPendingShares = targetBill.splitDetails.filter((s) => s.method !== 'pending');
        const collectedReplacementShares: SplitPaymentShare[] =
          collectedMethod === 'split'
            ? splitShares || []
            : [{ method: collectedMethod, amount: amountToCollect }];
        nextPaymentMethod = 'split';
        nextSplitDetails = [...nonPendingShares, ...collectedReplacementShares];
      }

      const auditEntry: BillAuditEntry = {
        id: generateEntityId('audit'),
        action: 'collect_credit',
        originalAmount: targetBill.finalTotal,
        newAmount: targetBill.finalTotal,
        changedBy: currentUser?.name || 'Operator',
        timestamp: nowIso,
        reason:
          notes?.trim() ||
          `Pending credit ₹${amountToCollect} collected via ${collectedMethod.toUpperCase()}`,
      };

      const updatedBill: Bill = {
        ...targetBill,
        status: 'settled',
        paymentMethod: nextPaymentMethod,
        splitDetails: nextSplitDetails,
        creditSettledAt: nowIso,
        creditSettledMethod: collectedMethod !== 'split' ? collectedMethod : undefined,
        settledAt: nowIso,
        updatedAt: nowIso,
        auditLog: [auditEntry, ...(targetBill.auditLog || [])],
      };

      if (targetBill.customerId) {
        const cust = customersRef.current.find((c) => c.id === targetBill.customerId);
        if (cust) {
          updateCustomer(cust.id, {
            totalSpent: (cust.totalSpent || 0) + amountToCollect,
          });
        }
      }

      setBills((prev) => {
        const next = prev.map((b) => (b.id === billId ? updatedBill : b));
        saveToStorage('bills', next);
        return next;
      });
      setActiveBillModal((prev) => (prev && prev.id === billId ? updatedBill : prev));

      await dbService.syncBill(updatedBill);
      return { success: true, bill: updatedBill };
    } finally {
      setTimeout(() => inFlightCollectionsRef.current.delete(billId), 1500);
    }
  };

  /**
   * Records a manual / notebook backdated customer entry into the database & CRM
   */
  const addManualBill = (input: ManualBillInput): Bill => {
    const rawDate = input.date || getLocalDateString();
    const startTimeStr = input.startTime || '12:00';
    const endTimeStr = input.endTime || '13:00';

    let sessionStartTime: string;
    let sessionEndTime: string;
    try {
      sessionStartTime = new Date(`${rawDate}T${startTimeStr}:00`).toISOString();
    } catch {
      sessionStartTime = new Date().toISOString();
    }

    try {
      sessionEndTime = new Date(`${rawDate}T${endTimeStr}:00`).toISOString();
    } catch {
      sessionEndTime = sessionStartTime;
    }

    const year = new Date(rawDate).getFullYear() || new Date().getFullYear();
    const invoiceNumber = computeNextInvoiceNumber(bills, year, 'MAN');
    const newBillId = generateEntityId('bill_man');

    // Line items
    const lineItems: BillLineItem[] = [];

    if (input.tableCharge > 0 || input.entryType === 'table' || input.entryType === 'both') {
      const durationMins = input.durationMinutes || 60;
      const hrs = Number((durationMins / 60).toFixed(1));
      lineItems.push({
        id: generateEntityId('li_tbl'),
        type: 'table_time',
        title: `${input.tableName || 'Game Table'} (${hrs} hr${hrs > 1 ? 's' : ''})`,
        subtitle: `Notebook Record: ${startTimeStr} – ${endTimeStr} (${durationMins}m @ ₹${input.ratePerHour || 0}/hr)`,
        quantity: 1,
        unitPrice: input.tableCharge,
        totalPrice: input.tableCharge,
      });
    }

    if (input.cafeCharge > 0 || input.entryType === 'cafe' || input.entryType === 'both') {
      lineItems.push({
        id: generateEntityId('li_cafe'),
        type: 'cafe_item',
        title: 'Café & Snack Tab',
        subtitle: input.notes ? `Notebook Record: ${input.notes}` : 'Logged from paper notebook register',
        quantity: 1,
        unitPrice: input.cafeCharge,
        totalPrice: input.cafeCharge,
      });
    }

    if (lineItems.length === 0) {
      lineItems.push({
        id: generateEntityId('li_gen'),
        type: 'surcharge',
        title: 'Notebook Settlement Charge',
        subtitle: input.notes || 'Manual register backdated entry',
        quantity: 1,
        unitPrice: input.finalTotal,
        totalPrice: input.finalTotal,
      });
    }

    // Customer CRM management
    let customerId = input.customerId;
    if (input.shouldCreateOrUpdateCustomer !== false && input.customerName.trim()) {
      const cleanPhone = (input.customerPhone || '').trim();
      let matchedCust = customerId ? customers.find((c) => c.id === customerId) : undefined;
      if (!matchedCust && cleanPhone) {
        matchedCust = customers.find(
          (c) => c.phone.replace(/[\s-]/g, '') === cleanPhone.replace(/[\s-]/g, '')
        );
      }

      if (matchedCust) {
        customerId = matchedCust.id;
        updateCustomer(matchedCust.id, {
          totalVisits: (matchedCust.totalVisits || 1) + 1,
          totalSpent: (matchedCust.totalSpent || 0) + input.finalTotal,
          lastVisit: rawDate,
        });
      } else if (cleanPhone) {
        const newCust = addCustomer({
          name: input.customerName.trim(),
          phone: cleanPhone,
          notes: `Added from manual notebook backdated entry (${rawDate})`,
        });
        customerId = newCust.id;
        updateCustomer(newCust.id, {
          totalSpent: input.finalTotal,
          lastVisit: rawDate,
        });
      }
    }

    const resolvedManualTableType = resolveBillTableType(
      { tableId: input.tableId, tableName: input.tableName },
      tables
    );

    const manualBill: Bill = {
      id: newBillId,
      invoiceNumber,
      tableId: input.tableId,
      tableName: input.tableName || (input.entryType === 'cafe' ? 'Counter POS' : 'Table Session'),
      tableType: resolvedManualTableType || undefined,
      sessionStartTime,
      sessionEndTime,
      customerId,
      customerName: input.customerName.trim() || 'Walk-in Guest',
      customerPhone: input.customerPhone?.trim(),
      items: lineItems,
      tableCharge: input.tableCharge,
      cafeCharge: input.cafeCharge,
      subtotal: input.tableCharge + input.cafeCharge,
      discountAmount: input.discountAmount || 0,
      discountReason: input.discountReason || (input.notes ? `Notebook: ${input.notes}` : 'Manual Paper Register Entry'),
      taxGstAmount: 0,
      finalTotal: input.finalTotal,
      status: input.paymentMethod === 'pending' ? 'pending' : 'settled',
      paymentMethod: input.paymentMethod || 'cash',
      createdAt: sessionStartTime,
      settledAt: sessionEndTime,
      settledByStaff: input.cashierName || 'Staff Reconcile',
      isManualEntry: true,
      notes: input.notes,
    };

    setBills((prev) => {
      const next = [manualBill, ...prev];
      saveToStorage('bills', next);
      return next;
    });
    dbService.syncBill(manualBill);

    return manualBill;
  };

  const refreshBills = async () => {
    const res = await dbService.fetchBillsPage(0, BILLS_PAGE_SIZE);
    if (res !== null) {
      const pending = dbService.getPendingEntityIds('bill');
      if (res.totalCount !== null) setTotalCloudBillsCount(res.totalCount);
      setBills((prev) => {
        const merged = mergeHeadWithOlderPages(res.bills, prev, pending);
        const reconciled = reconcileBillsWithBookings(merged);
        saveToStorage('bills', reconciled);
        setHasMoreBills(
          res.totalCount !== null
            ? reconciled.length < res.totalCount && res.bills.length >= BILLS_PAGE_SIZE
            : res.bills.length >= BILLS_PAGE_SIZE
        );
        return reconciled;
      });
    }
  };

  const loadOlderBills = async (): Promise<number> => {
    if (isLoadingMoreBills || !hasMoreBills) return 0;
    setIsLoadingMoreBills(true);
    try {
      const currentOffset = billsRef.current.length;
      const res = await dbService.fetchBillsPage(currentOffset, BILLS_PAGE_SIZE);
      if (!res || res.bills.length === 0) {
        setHasMoreBills(false);
        return 0;
      }
      if (res.totalCount !== null) setTotalCloudBillsCount(res.totalCount);
      const pending = dbService.getPendingEntityIds('bill');
      let addedCount = 0;
      setBills((prev) => {
        const existingIds = new Set(prev.map((b) => b.id));
        const newOlder = res.bills.filter(
          (b) => !existingIds.has(b.id) && !pending.deletes.has(b.id)
        );
        addedCount = newOlder.length;
        const combined = reconcileBillsWithBookings([...prev, ...newOlder]);
        saveToStorage('bills', combined);
        setHasMoreBills(
          addedCount > 0 &&
            (res.totalCount !== null
              ? combined.length < res.totalCount
              : res.bills.length >= BILLS_PAGE_SIZE)
        );
        return combined;
      });
      return addedCount;
    } finally {
      setIsLoadingMoreBills(false);
    }
  };

  const ensureBillsLoadedThrough = async (minDateStr: string): Promise<void> => {
    let guard = 0;
    while (hasMoreBills && guard < 20) {
      guard += 1;
      const currentBills = billsRef.current;
      const oldestLoadedDate =
        currentBills.length > 0 ? getBillDateString(currentBills[currentBills.length - 1]) : '';
      if (minDateStr && oldestLoadedDate && oldestLoadedDate <= minDateStr) {
        break;
      }
      const added = await loadOlderBills();
      if (added === 0) break;
    }
  };

  const deleteBill = async (billId: string) => {
    if (!isAdmin) return;
    const targetBill = billsRef.current.find((b) => b.id === billId);
    setBills((prev) => {
      const next = prev.filter((b) => b.id !== billId);
      saveToStorage('bills', next);
      return next;
    });
    await dbService.deleteBillRemote(billId);
    if (targetBill && !targetBill.isDeleted && targetBill.status !== 'voided') {
      const cafeItems = (targetBill.items || [])
        .filter((i) => i.type === 'cafe_item')
        .map((i) => ({ name: i.title, quantity: i.quantity }));
      if (cafeItems.length > 0) {
        await reconcileItemsStockDelta({
          prevItems: cafeItems,
          nextItems: [],
          referenceId: targetBill.id,
          mode: 'bill_void',
          reasonPrefix: `Bill hard-deleted #${targetBill.invoiceNumber}`,
          movementKeySuffix: `harddel_${targetBill.id}`,
        });
      }
    }
  };

  const editBillAmount = async (
    billId: string,
    newAmount: number,
    reason: string,
    adminPin: string,
    staffName: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (adminPin.trim() !== pins.admin) {
      return { success: false, error: 'Invalid Admin authorization PIN.' };
    }
    if (isNaN(newAmount) || newAmount < 0) {
      return { success: false, error: 'Amount must be a valid positive number' };
    }
    if (!reason.trim()) {
      return { success: false, error: 'Reason is required for bill adjustment' };
    }

    const targetBill = bills.find((b) => b.id === billId);
    if (!targetBill) {
      return { success: false, error: 'Invoice not found in register' };
    }

    const nowIso = new Date().toISOString();
    const auditEntry: BillAuditEntry = {
      id: generateEntityId('audit'),
      action: 'edit_amount',
      originalAmount: targetBill.finalTotal,
      newAmount,
      changedBy: staffName || 'Manager (Admin)',
      timestamp: nowIso,
      reason: reason.trim(),
    };

    const updatedBill: Bill = {
      ...targetBill,
      finalTotal: newAmount,
      updatedAt: nowIso,
      auditLog: [auditEntry, ...(targetBill.auditLog || [])],
    };

    setBills((prev) => {
      const next = prev.map((b) => (b.id === billId ? updatedBill : b));
      saveToStorage('bills', next);
      return next;
    });
    setActiveBillModal((prev) => (prev && prev.id === billId ? updatedBill : prev));

    await dbService.syncBill(updatedBill);
    return { success: true };
  };

  const softDeleteBill = async (
    billId: string,
    reason: string,
    adminPin: string,
    staffName: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (adminPin.trim() !== pins.admin) {
      return { success: false, error: 'Invalid Admin authorization PIN.' };
    }
    const targetBill = bills.find((b) => b.id === billId);
    if (!targetBill) {
      return { success: false, error: 'Invoice not found' };
    }

    const auditEntry: BillAuditEntry = {
      id: generateEntityId('audit'),
      action: 'soft_delete',
      originalAmount: targetBill.finalTotal,
      newAmount: 0,
      changedBy: staffName || 'Manager (Admin)',
      timestamp: new Date().toISOString(),
      reason: reason.trim() || 'Soft-deleted by Admin',
    };

    const updatedBill: Bill = {
      ...targetBill,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: staffName || 'Manager (Admin)',
      deleteReason: reason.trim(),
      auditLog: [auditEntry, ...(targetBill.auditLog || [])],
    };

    setBills((prev) => {
      const next = prev.map((b) => (b.id === billId ? updatedBill : b));
      saveToStorage('bills', next);
      return next;
    });

    await dbService.syncBill(updatedBill);

    // Restore stock for café items on soft-deleted non-voided bills (idempotent via movementKeySuffix)
    if (!targetBill.isDeleted && targetBill.status !== 'voided') {
      const cafeItems = (targetBill.items || [])
        .filter((i) => i.type === 'cafe_item')
        .map((i) => ({ name: i.title, quantity: i.quantity }));
      if (cafeItems.length > 0) {
        await reconcileItemsStockDelta({
          prevItems: cafeItems,
          nextItems: [],
          referenceId: targetBill.id,
          mode: 'bill_void',
          reasonPrefix: `Bill deleted #${targetBill.invoiceNumber}: ${reason.trim() || 'Voided'}`,
          movementKeySuffix: `softdel_${targetBill.id}`,
        });
      }
    }

    return { success: true };
  };

  const clearAllBills = async () => {
    if (!isAdmin) return;
    setBills([]);
    clearBillsStorage();
    saveToStorage('bills', []);
    await dbService.clearAllBillsRemote();
  };

  return (
    <BillingContext.Provider
      value={{
        bills,
        settleTableBill,
        settleQuickCafeBill,
        settleStandaloneCafeBill,
        collectPendingBillPayment,
        addManualBill,
        editBillAmount,
        softDeleteBill,
        deleteBill,
        clearAllBills,
        refreshBills,
        updateBillDetails,
        updateBill,
        getPendingFolioForTable,
        activeBillModal,
        setActiveBillModal,
        totalCloudBillsCount,
        hasMoreBills,
        isLoadingMoreBills,
        loadOlderBills,
        ensureBillsLoadedThrough,
        isLoading,
        isSyncing,
      }}
    >
      {children}
    </BillingContext.Provider>
  );
};

export const useBilling = (): BillingContextType => {
  const context = useContext(BillingContext);
  if (!context) {
    throw new Error('useBilling must be used within a BillingProvider');
  }
  return context;
};
