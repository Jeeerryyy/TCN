/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState } from 'react';
import { useBilling } from '../../context/BillingContext';
import { useAuth } from '../../context/AuthContext';
import { SearchInput } from '../../components/ui/SearchInput';
import { formatINR, formatDateTime, getBillDateString, getLocalDateString } from '../../utils/formatters';
import { Bill, PaymentMethod, SplitPaymentShare } from '../../types/billing.types';
import { InvoiceReceipt } from './InvoiceReceipt';
import { ManualNotebookEntryModal } from './ManualNotebookEntryModal';
import { EditBillModal } from './EditBillModal';
import { AdminDeleteConfirmModal } from '../../components/ui/AdminDeleteConfirmModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { SplitPaymentEditor } from '../../components/ui/SplitPaymentEditor';
import { useToast } from '../../context/ToastContext';
import { Receipt, Eye, CreditCard, Banknote, QrCode, Wallet, Split, Trash2, RefreshCw, BookOpen, Phone, Pencil, Clock, CheckCircle2 } from 'lucide-react';
import { TransactionHistorySkeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';
import { useIsDesktop } from '../../hooks/useMediaQuery';

const BILLS_PAGE_SIZE = 25;
type BillStatusFilter = 'all' | 'settled' | 'pending' | 'voided';

function hasPendingBalance(bill: Bill): boolean {
  if (bill.status === 'voided' || bill.isDeleted) return false;
  if (bill.status === 'pending' || bill.paymentMethod === 'pending') return true;
  return Boolean(bill.paymentMethod === 'split' && bill.splitDetails?.some((s) => s.method === 'pending' && s.amount > 0));
}

function getPendingAmount(bill: Bill): number {
  if (bill.paymentMethod === 'split' && bill.splitDetails) {
    const p = bill.splitDetails
      .filter((s) => s.method === 'pending')
      .reduce((sum, s) => sum + s.amount, 0);
    if (p > 0) return p;
  }
  return bill.finalTotal;
}

export const TransactionHistory: React.FC = () => {
  const {
    bills,
    softDeleteBill,
    clearAllBills,
    refreshBills,
    collectPendingBillPayment,
    hasMoreBills,
    totalCloudBillsCount,
    isLoadingMoreBills,
    loadOlderBills,
    isLoading,
  } = useBilling();
  const { isAdmin, currentUser } = useAuth();
  const { success, warning } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BillStatusFilter>('all');
  const [previewBill, setPreviewBill] = useState<Bill | null>(null);
  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [adminRevenueFilter, setAdminRevenueFilter] = useState<'per_day' | 'overall'>('per_day');
  const [currentPage, setCurrentPage] = useState(1);
  const isDesktop = useIsDesktop();

  // Credit Collection Modal State
  const [collectingBill, setCollectingBill] = useState<Bill | null>(null);
  const [collectMethod, setCollectMethod] = useState<Exclude<PaymentMethod, 'pending'>>('upi');
  const [collectSplitShares, setCollectSplitShares] = useState<SplitPaymentShare[]>([]);
  const [collectNote, setCollectNote] = useState('');
  const [isCollecting, setIsCollecting] = useState(false);

  // Soft delete bill state (Admin)
  const [deletingBill, setDeletingBill] = useState<Bill | null>(null);

  if (isLoading && bills.length === 0) {
    return <TransactionHistorySkeleton />;
  }

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshBills();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const pendingCreditBills = bills.filter(hasPendingBalance);
  const totalPendingCreditAmount = pendingCreditBills.reduce((sum, b) => sum + getPendingAmount(b), 0);

  const filteredBills = bills.filter((b) => {
    if (b.isDeleted) return false;
    if (statusFilter === 'pending' && !hasPendingBalance(b)) return false;
    if (statusFilter === 'settled' && (b.status !== 'settled' || hasPendingBalance(b))) return false;
    if (statusFilter === 'voided' && b.status !== 'voided') return false;
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      b.invoiceNumber.toLowerCase().includes(q) ||
      b.customerName.toLowerCase().includes(q) ||
      (b.customerPhone && b.customerPhone.includes(q)) ||
      (b.tableName && b.tableName.toLowerCase().includes(q))
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredBills.length / BILLS_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedBills = filteredBills.slice(
    (safePage - 1) * BILLS_PAGE_SIZE,
    safePage * BILLS_PAGE_SIZE
  );

  const getMethodIcon = (method: string) => {
    switch (method) {
      case 'upi':
        return <QrCode className="w-3.5 h-3.5 text-[#0D9926]" />;
      case 'cash':
        return <Banknote className="w-3.5 h-3.5 text-[#FF5900]" />;
      case 'card':
        return <CreditCard className="w-3.5 h-3.5 text-[#006EF5]" />;
      case 'wallet':
        return <Wallet className="w-3.5 h-3.5 text-[#3C16D5]" />;
      case 'split':
        return <Split className="w-3.5 h-3.5 text-[#15191E]" />;
      case 'pending':
        return <Clock className="w-3.5 h-3.5 text-[#875200]" />;
      default:
        return null;
    }
  };

  const todayStr = getLocalDateString();
  const todayBills = bills.filter((b) => !b.isDeleted && getBillDateString(b) === todayStr && b.status !== 'voided');
  const todaySettledRevenue = todayBills.reduce((sum, b) => sum + b.finalTotal, 0);

  const overallBills = bills.filter((b) => !b.isDeleted && b.status !== 'voided');
  const totalSettledRevenue = overallBills.reduce((sum, b) => sum + b.finalTotal, 0);

  return (
    <div className="space-y-6">
      {/* Header & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#000000] flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#C44200]" aria-hidden="true" /> Billing &amp; Invoice Register
          </h2>
          <p className="text-[12px] sm:text-[13px] text-[#60646C] mt-0.5">
            Audit history of all settled table folios, counter sales, and tax receipts
          </p>
        </div>

        <div className="flex flex-wrap items-stretch sm:items-center gap-2.5">
          {/* Revenue Summary (Admin only) */}
          {isAdmin && (
            <div className="w-full sm:w-auto bg-[#FFFFFF] border border-[#B9BBC6] px-3.5 py-2.5 rounded-[8px] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="text-[12px] text-[#60646C] font-medium">
                  {adminRevenueFilter === 'per_day' ? "Today's Revenue" : 'Overall Revenue'}
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-base font-mono tabular-nums font-bold text-[#C44200]">
                    {formatINR(adminRevenueFilter === 'per_day' ? todaySettledRevenue : totalSettledRevenue)}
                  </span>
                  <span className="text-[12px] text-[#60646C] tabular-nums">
                    ({adminRevenueFilter === 'per_day' ? `${todayBills.length} today` : `${overallBills.length} total`})
                  </span>
                </div>
              </div>

              <div className="inline-flex p-1 bg-[#F3F3F7] border border-[#B9BBC6] rounded-[8px] gap-2 text-[12px]">
                <button
                  type="button"
                  onClick={() => setAdminRevenueFilter('per_day')}
                  aria-pressed={adminRevenueFilter === 'per_day'}
                  className={`min-h-[44px] px-3.5 rounded-[6px] transition-colors ${
                    adminRevenueFilter === 'per_day'
                      ? 'bg-[#FFFFFF] text-[#C44200] font-semibold shadow-tcn-sm'
                      : 'text-[#60646C] [@media(hover:hover)]:hover:text-[#15191E]'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setAdminRevenueFilter('overall')}
                  aria-pressed={adminRevenueFilter === 'overall'}
                  className={`min-h-[44px] px-3.5 rounded-[6px] transition-colors ${
                    adminRevenueFilter === 'overall'
                      ? 'bg-[#FFFFFF] text-[#C44200] font-semibold shadow-tcn-sm'
                      : 'text-[#60646C] [@media(hover:hover)]:hover:text-[#15191E]'
                  }`}
                >
                  Overall
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button
              variant="primary"
              size="md"
              onClick={() => setIsManualModalOpen(true)}
              icon={<BookOpen className="w-4 h-4" aria-hidden="true" />}
              className="min-h-[44px]"
            >
              Notebook Entry
            </Button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="min-h-[44px] px-3.5 bg-[#FFFFFF] border border-[#B9BBC6] [@media(hover:hover)]:hover:bg-[#F3F3F7] rounded-[8px] text-[13px] font-medium text-[#15191E] inline-flex items-center gap-1.5 transition-colors"
              title="Sync latest register from cloud database"
            >
              <RefreshCw className={`w-4 h-4 text-[#C44200] ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Sync</span>
            </button>

            {isAdmin && bills.length > 0 && (
              <button
                type="button"
                onClick={() => setIsClearConfirmOpen(true)}
                className="min-h-[44px] px-3.5 bg-[#FFF1F0] border border-[#CF1322]/30 [@media(hover:hover)]:hover:bg-[#CF1322] [@media(hover:hover)]:hover:text-[#FFFFFF] rounded-[8px] text-[13px] font-semibold text-[#CF1322] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                title="Clear all invoices from register"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search invoice, guest, phone, table..."
          className="w-full sm:w-96"
        />

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: 'all', label: 'All Bills' },
              { id: 'settled', label: 'Settled' },
              {
                id: 'pending',
                label: `Pending Credit (${pendingCreditBills.length}${isAdmin && totalPendingCreditAmount > 0 ? ` · ${formatINR(totalPendingCreditAmount)}` : ''})`,
              },
              { id: 'voided', label: 'Voided' },
            ] as { id: BillStatusFilter; label: string }[]
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => {
                setStatusFilter(pill.id);
                setCurrentPage(1);
              }}
              className={`min-h-[44px] px-3.5 rounded-[8px] text-[12px] font-medium border whitespace-nowrap transition-colors ${
                statusFilter === pill.id
                  ? 'bg-[#C44200] text-white border-[#C44200]'
                  : pill.id === 'pending' && pendingCreditBills.length > 0
                  ? 'bg-[#FFF8E6] text-[#875200] border-[#FFA500]/50'
                  : 'bg-[#FFFFFF] text-[#15191E] border-[#B9BBC6] hover:bg-[#F3F3F7]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bills Container (Responsive Single DOM Branch) */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] overflow-hidden shadow-[0px_2px_8px_rgba(0,0,0,0.06)]">
        {!isDesktop ? (
          <div className="divide-y divide-[#B9BBC6]">
            {paginatedBills.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#60646C]">
                No matching invoices found in register.
              </div>
            ) : (
              paginatedBills.map((bill) => (
              <div key={bill.id} className="p-4 space-y-3 text-[13px] text-[#15191E]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono tabular-nums text-[13px] font-semibold text-[#15191E]">
                      {bill.invoiceNumber}
                    </div>
                    <div className="text-[12px] text-[#60646C] font-mono tabular-nums">
                      {formatDateTime(bill.settledAt || bill.createdAt)}
                    </div>
                    {bill.updatedAt && (
                      <div className="text-[12px] text-[#096B1A] font-mono tabular-nums">
                        Updated: {formatDateTime(bill.updatedAt)}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="font-mono tabular-nums text-[15px] font-semibold text-[#15191E]">
                      {formatINR(bill.finalTotal)}
                    </div>
                    <div className="text-[12px] uppercase text-[#60646C]">
                      {bill.paymentMethod} · {bill.status}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="font-medium text-[#15191E]">{bill.customerName}</div>
                  {bill.customerPhone && (
                    <div className="text-[12px] text-[#0052CC] font-mono tabular-nums flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" aria-hidden="true" /> {bill.customerPhone}
                    </div>
                  )}
                  <div className="text-[12px] text-[#60646C] tabular-nums">
                    {bill.tableName ? `${bill.tableName} · ` : ''}
                    Table: {formatINR(bill.tableCharge)} · Café: {formatINR(bill.cafeCharge)}
                    {bill.taxGstAmount > 0 ? ` · Tax: ${formatINR(bill.taxGstAmount)}` : ''}
                    {bill.discountAmount > 0 ? ` · Disc: -${formatINR(bill.discountAmount)}` : ''}
                  </div>
                  {bill.notes && (
                    <div className="text-[12px] text-[#60646C]">{bill.notes}</div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {hasPendingBalance(bill) && (
                    <button
                      type="button"
                      onClick={() => {
                        const pendingAmt = getPendingAmount(bill);
                        const half = Math.round(pendingAmt / 2);
                        setCollectingBill(bill);
                        setCollectMethod('upi');
                        setCollectSplitShares([
                          { method: 'cash', amount: half },
                          { method: 'upi', amount: Math.max(0, pendingAmt - half) },
                        ]);
                        setCollectNote('');
                      }}
                      className="flex-1 min-h-[44px] px-3 rounded-[6px] bg-[#D1F4D2] border border-[#096B1A]/30 text-[#096B1A] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Collect {formatINR(getPendingAmount(bill))}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingBill(bill)}
                    className="flex-1 min-h-[44px] px-3 rounded-[6px] bg-[#FFF4ED] border border-[#FF5900]/35 text-[#C44200] [@media(hover:hover)]:hover:bg-[#C44200] [@media(hover:hover)]:hover:text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewBill(bill)}
                    className="flex-1 min-h-[44px] px-3 rounded-[6px] bg-[#F3F3F7] border border-[#B9BBC6] text-[#15191E] [@media(hover:hover)]:hover:bg-[#FFFFFF] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingBill(bill)}
                    className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#FFF1F0] border border-[#CF1322]/30 text-[#CF1322] [@media(hover:hover)]:hover:bg-[#CF1322] [@media(hover:hover)]:hover:text-white inline-flex items-center justify-center transition-colors"
                    title="Delete invoice"
                    aria-label={`Delete invoice ${bill.invoiceNumber}`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))
          )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-[13px]">
            <thead className="bg-[#F3F3F7] text-[#60646C] font-semibold border-b border-[#B9BBC6] text-[12px]">
              <tr>
                <th className="p-4">Invoice</th>
                <th className="p-4">Date &amp; Time</th>
                <th className="p-4">Customer / Table</th>
                <th className="p-4">Breakdown</th>
                <th className="p-4">Payment</th>
                <th className="p-4 text-right">Total</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#B9BBC6] text-[#15191E]">
              {paginatedBills.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[#60646C]">
                    No matching invoices found in register.
                  </td>
                </tr>
              ) : (
                paginatedBills.map((bill) => (
                  <tr key={bill.id} className="[@media(hover:hover)]:hover:bg-[#15191E]/[0.02] transition-colors">
                    <td className="p-4 font-mono tabular-nums font-medium text-[#15191E]">
                      <div>{bill.invoiceNumber}</div>
                      {bill.status !== 'settled' && (
                        <span className="text-[12px] uppercase text-[#CF1322] font-sans font-semibold">
                          {bill.status}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-[#60646C] font-mono tabular-nums text-[12px]">
                      <div>{formatDateTime(bill.settledAt || bill.createdAt)}</div>
                      {bill.updatedAt && (
                        <div className="text-[12px] text-[#096B1A] mt-0.5">
                          Updated: {formatDateTime(bill.updatedAt)}
                        </div>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-[#15191E]">{bill.customerName}</div>
                      {bill.customerPhone && (
                        <div className="mt-0.5 inline-flex items-center gap-1 font-mono tabular-nums text-[12px] text-[#0052CC]">
                          <Phone className="w-3 h-3 text-[#0052CC]" aria-hidden="true" />
                          {bill.customerPhone}
                        </div>
                      )}
                      {bill.tableName && (
                        <div className="text-[12px] text-[#60646C] mt-0.5">{bill.tableName}</div>
                      )}
                      {bill.notes && (
                        <div className="text-[12px] text-[#60646C] truncate max-w-[200px]" title={bill.notes}>
                          {bill.notes}
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-[12px] tabular-nums">
                      <div className="text-[#60646C]">
                        Table: {formatINR(bill.tableCharge)} | Café: {formatINR(bill.cafeCharge)}
                      </div>
                      {bill.taxGstAmount > 0 && (
                        <div className="text-[12px] text-[#60646C]">
                          Tax / GST: +{formatINR(bill.taxGstAmount)}
                        </div>
                      )}
                      {bill.discountAmount > 0 && (
                        <div className="text-[12px] text-[#096B1A]">
                          Discount: -{formatINR(bill.discountAmount)}
                        </div>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-1.5 capitalize text-[#15191E] text-[12px] whitespace-nowrap">
                        {getMethodIcon(bill.paymentMethod)}
                        <span>{bill.paymentMethod === 'pending' ? 'Pending Credit' : bill.paymentMethod}</span>
                      </div>
                      {bill.paymentMethod === 'split' && bill.splitDetails && bill.splitDetails.length > 0 && (
                        <div className="text-[11px] text-[#60646C] font-mono tabular-nums mt-0.5">
                          {bill.splitDetails.map((s) => `${s.method.toUpperCase()} ₹${s.amount}`).join(' · ')}
                        </div>
                      )}
                      {bill.creditSettledAt && (
                        <div className="text-[11px] text-[#096B1A] mt-0.5">
                          Credit collected {formatDateTime(bill.creditSettledAt)}
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-right font-mono tabular-nums font-semibold text-sm text-[#15191E]">
                      <div>{formatINR(bill.finalTotal)}</div>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {hasPendingBalance(bill) && (
                          <button
                            type="button"
                            onClick={() => {
                              const pendingAmt = getPendingAmount(bill);
                              const half = Math.round(pendingAmt / 2);
                              setCollectingBill(bill);
                              setCollectMethod('upi');
                              setCollectSplitShares([
                                { method: 'cash', amount: half },
                                { method: 'upi', amount: Math.max(0, pendingAmt - half) },
                              ]);
                              setCollectNote('');
                            }}
                            className="min-h-[44px] px-3 rounded-[6px] bg-[#D1F4D2] border border-[#096B1A]/30 hover:bg-[#096B1A] hover:text-white inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#096B1A] transition-colors whitespace-nowrap"
                            title="Collect pending credit balance"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Collect</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingBill(bill)}
                          className="min-h-[44px] px-3 rounded-[6px] bg-[#FFF4ED] border border-[#FF5900]/35 [@media(hover:hover)]:hover:bg-[#C44200] [@media(hover:hover)]:hover:text-white inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#C44200] transition-colors whitespace-nowrap"
                          title="Edit all invoice fields"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewBill(bill)}
                          className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#F3F3F7] border border-[#B9BBC6] [@media(hover:hover)]:hover:bg-[#FFFFFF] inline-flex items-center justify-center text-[#60646C] hover:text-[#15191E] transition-colors"
                          title="View & Re-print Receipt"
                          aria-label={`View receipt for ${bill.invoiceNumber}`}
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingBill(bill)}
                          className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#FFF1F0] border border-[#CF1322]/30 [@media(hover:hover)]:hover:bg-[#CF1322] [@media(hover:hover)]:hover:text-[#FFFFFF] inline-flex items-center justify-center text-[#CF1322] transition-colors"
                          title="Delete invoice"
                          aria-label={`Delete invoice ${bill.invoiceNumber}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        )}

        {(filteredBills.length > BILLS_PAGE_SIZE || hasMoreBills) && (
          <div className="px-4 sm:px-6 py-3 border-t border-[#B9BBC6] bg-[#FCFCFD] flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px]">
            <span className="text-[#60646C]">
              Showing {(safePage - 1) * BILLS_PAGE_SIZE + 1}–{Math.min(safePage * BILLS_PAGE_SIZE, filteredBills.length)} of {filteredBills.length} loaded invoices
              {totalCloudBillsCount && totalCloudBillsCount > bills.length ? ` (${totalCloudBillsCount} total in cloud)` : ''}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {hasMoreBills && (
                <button
                  type="button"
                  disabled={isLoadingMoreBills}
                  onClick={() => void loadOlderBills()}
                  className="min-h-[44px] px-3 rounded-[4px] border border-[#FF5900]/40 bg-[#FFF4ED] hover:bg-[#FFE8D9] disabled:opacity-50 font-medium text-[#C44200]"
                >
                  {isLoadingMoreBills ? 'Loading Older...' : 'Load Older from Cloud'}
                </button>
              )}
              {filteredBills.length > BILLS_PAGE_SIZE && (
                <>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className="min-h-[44px] px-3 rounded-[4px] border border-[#B9BBC6] bg-[#FFFFFF] hover:bg-[#F3F3F7] disabled:opacity-40 disabled:cursor-not-allowed font-normal text-[#15191E]"
                  >
                    Previous
                  </button>
                  <span className="text-[#60646C] font-mono tabular-nums px-1">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                    className="min-h-[44px] px-3 rounded-[4px] border border-[#B9BBC6] bg-[#FFFFFF] hover:bg-[#F3F3F7] disabled:opacity-40 disabled:cursor-not-allowed font-normal text-[#15191E]"
                  >
                    Next
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Invoice Modal Preview */}
      <InvoiceReceipt
        bill={previewBill}
        isOpen={!!previewBill}
        onClose={() => setPreviewBill(null)}
      />

      {/* Full Invoice Editor Modal */}
      {editingBill && (
        <EditBillModal
          bill={editingBill}
          isOpen={!!editingBill}
          onClose={() => setEditingBill(null)}
          onSaved={(updated) => setEditingBill(updated)}
        />
      )}

      {/* Soft Delete Bill Modal (Admin) */}
      {deletingBill && (
        <AdminDeleteConfirmModal
          isOpen={!!deletingBill}
          onClose={() => setDeletingBill(null)}
          title={`Delete Invoice #${deletingBill.invoiceNumber}`}
          entityType="bill"
          itemDetails={`Invoice #${deletingBill.invoiceNumber} · ${deletingBill.customerName} · ${formatINR(deletingBill.finalTotal)}`}
          onConfirm={async (reason, pin) => {
            return await softDeleteBill(
              deletingBill.id,
              reason,
              pin,
              currentUser?.name || 'Administrator'
            );
          }}
        />
      )}

      {/* Manual / Notebook Entry Modal */}
      <ManualNotebookEntryModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        onSuccess={(billId, createdBill) => {
          const created = createdBill || bills.find((b) => b.id === billId);
          if (created) {
            setPreviewBill(created);
          }
        }}
      />

      {/* Danger Typed Confirmation for Clearing All Invoices */}
      <ConfirmDialog
        isOpen={isClearConfirmOpen}
        onClose={() => setIsClearConfirmOpen(false)}
        onConfirm={() => clearAllBills()}
        title="Clear All Invoices"
        message="This will permanently clear all invoices from the local register and synced database across devices. Export CSV first if needed."
        confirmLabel="Clear All Invoices"
        variant="danger"
        requireTypedText="CLEAR"
      />

      {/* Collect Pending / Credit Payment Modal */}
      {collectingBill && (
        <Modal
          isOpen={Boolean(collectingBill)}
          onClose={() => setCollectingBill(null)}
          title={`Collect Credit Payment · #${collectingBill.invoiceNumber}`}
          subtitle={`${collectingBill.customerName} · Due Balance: ${formatINR(getPendingAmount(collectingBill))}`}
          maxWidth="md"
          footer={
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 w-full">
              <Button variant="secondary" size="md" type="button" onClick={() => setCollectingBill(null)} className="sm:flex-1">
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                type="submit"
                form="collect-credit-form"
                disabled={isCollecting}
                icon={<CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
                className="sm:flex-[2] font-semibold bg-[#096B1A] hover:bg-[#075514] border-none"
              >
                {isCollecting ? 'Recording Payment...' : `Mark ${formatINR(getPendingAmount(collectingBill))} Collected`}
              </Button>
            </div>
          }
        >
          <form
            id="collect-credit-form"
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!collectingBill || isCollecting) return;
              const pendingAmt = getPendingAmount(collectingBill);
              if (collectMethod === 'split') {
                const sum = collectSplitShares.reduce((s, sh) => s + sh.amount, 0);
                if (Math.abs(sum - pendingAmt) > 0.5) {
                  warning(`Split shares (${formatINR(sum)}) must equal due balance (${formatINR(pendingAmt)}).`, 'Split Mismatch');
                  return;
                }
              }
              setIsCollecting(true);
              try {
                const res = await collectPendingBillPayment(
                  collectingBill.id,
                  collectMethod,
                  collectMethod === 'split' ? collectSplitShares.filter((s) => s.amount > 0) : undefined,
                  collectNote
                );
                if (res.success && res.bill) {
                  success(`Credit #${res.bill.invoiceNumber} settled cleanly.`, 'Payment Collected');
                  setCollectingBill(null);
                  setPreviewBill(res.bill);
                } else if (res.error) {
                  warning(res.error, 'Collection Failed');
                }
              } finally {
                setIsCollecting(false);
              }
            }}
          >
            <div>
              <label className="block text-xs font-semibold text-[#60646C] uppercase mb-2">
                Collection Payment Mode
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'upi', label: 'UPI / QR', icon: <QrCode className="w-4 h-4 text-[#096B1A]" /> },
                    { id: 'cash', label: 'Cash', icon: <Banknote className="w-4 h-4 text-[#C44200]" /> },
                    { id: 'card', label: 'Card POS', icon: <CreditCard className="w-4 h-4 text-[#0052CC]" /> },
                    ...(collectingBill.customerId
                      ? [{ id: 'wallet', label: 'Member Wallet', icon: <Wallet className="w-4 h-4 text-[#3C16D5]" /> }]
                      : []),
                    { id: 'split', label: 'Split Pay', icon: <Split className="w-4 h-4 text-[#15191E]" /> },
                  ] as { id: Exclude<PaymentMethod, 'pending'>; label: string; icon: React.ReactNode }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCollectMethod(opt.id)}
                    className={`min-h-[44px] px-3 rounded-[8px] border text-xs font-semibold flex items-center gap-2 ${
                      collectMethod === opt.id
                        ? 'border-2 border-[#FF5900] bg-[#FFF4ED] text-[#C44200]'
                        : 'border-[#B9BBC6] bg-[#FFFFFF] text-[#15191E]'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {collectMethod === 'split' && (
              <SplitPaymentEditor
                totalAmount={getPendingAmount(collectingBill)}
                shares={collectSplitShares}
                onChange={setCollectSplitShares}
                allowWallet={Boolean(collectingBill.customerId)}
                allowPending={false}
                idPrefix="collect-credit-split"
              />
            )}

            <div>
              <label htmlFor="collect-credit-note" className="block text-xs font-medium text-[#15191E] mb-1">
                Reference / Note (Optional)
              </label>
              <input
                id="collect-credit-note"
                type="text"
                value={collectNote}
                onChange={(e) => setCollectNote(e.target.value)}
                placeholder="e.g. GPay ref #7721 or Cash Drawer"
                className="tcn-input"
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};



