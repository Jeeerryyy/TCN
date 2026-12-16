/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState } from 'react';
import { useBilling } from '../../context/BillingContext';
import { useAuth } from '../../context/AuthContext';
import { SearchInput } from '../../components/ui/SearchInput';
import { formatINR, formatDateTime, getBillDateString, getLocalDateString } from '../../utils/formatters';
import { Bill } from '../../types/billing.types';
import { InvoiceReceipt } from './InvoiceReceipt';
import { ManualNotebookEntryModal } from './ManualNotebookEntryModal';
import { EditBillModal } from './EditBillModal';
import { AdminDeleteConfirmModal } from '../../components/ui/AdminDeleteConfirmModal';
import { Receipt, Eye, CreditCard, Banknote, QrCode, Wallet, Split, Trash2, RefreshCw, BookOpen, Phone, Pencil } from 'lucide-react';
import { TransactionHistorySkeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';

export const TransactionHistory: React.FC = () => {
  const { bills, softDeleteBill, clearAllBills, refreshBills, isLoading } = useBilling();
  const { isAdmin, currentUser } = useAuth();
  const [search, setSearch] = useState('');
  const [previewBill, setPreviewBill] = useState<Bill | null>(null);
  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [adminRevenueFilter, setAdminRevenueFilter] = useState<'per_day' | 'overall'>('per_day');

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

  const filteredBills = bills.filter((b) => {
    if (b.isDeleted) return false;
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      b.invoiceNumber.toLowerCase().includes(q) ||
      b.customerName.toLowerCase().includes(q) ||
      (b.customerPhone && b.customerPhone.includes(q)) ||
      (b.tableName && b.tableName.toLowerCase().includes(q))
    );
  });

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
          <h2 className="text-xl font-medium text-[#000000] flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#FF5900]" /> Billing & Invoice Register
          </h2>
          <p className="text-xs text-[#60646C] mt-0.5">
            Audit history of all settled table folios, counter sales, and tax receipts
          </p>
        </div>

        <div className="flex flex-wrap items-stretch sm:items-center gap-2.5">
          {/* Revenue Summary (Admin only) */}
          {isAdmin && (
            <div className="w-full sm:w-auto bg-[#FFFFFF] border border-[#B9BBC6] px-3.5 py-2.5 rounded-[8px] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="text-[11px] text-[#60646C] font-medium">
                  {adminRevenueFilter === 'per_day' ? "Today's Revenue" : 'Overall Revenue'}
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-base font-mono font-medium text-[#FF5900]">
                    {formatINR(adminRevenueFilter === 'per_day' ? todaySettledRevenue : totalSettledRevenue)}
                  </span>
                  <span className="text-[11px] text-[#8B8D98]">
                    ({adminRevenueFilter === 'per_day' ? `${todayBills.length} today` : `${overallBills.length} total`})
                  </span>
                </div>
              </div>

              <div className="inline-flex p-0.5 bg-[#F3F3F7] border border-[#B9BBC6] rounded-[6px] text-[12px]">
                <button
                  type="button"
                  onClick={() => setAdminRevenueFilter('per_day')}
                  className={`min-h-[44px] px-3 py-1 rounded-[4px] transition-colors ${
                    adminRevenueFilter === 'per_day'
                      ? 'bg-[#FFFFFF] text-[#FF5900] font-medium'
                      : 'text-[#60646C] hover:text-[#15191E]'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setAdminRevenueFilter('overall')}
                  className={`min-h-[44px] px-3 py-1 rounded-[4px] transition-colors ${
                    adminRevenueFilter === 'overall'
                      ? 'bg-[#FFFFFF] text-[#FF5900] font-medium'
                      : 'text-[#60646C] hover:text-[#15191E]'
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
              icon={<BookOpen className="w-4 h-4" />}
              className="min-h-[44px]"
            >
              Notebook Entry
            </Button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="min-h-[44px] px-3.5 bg-[#FFFFFF] border border-[#B9BBC6] hover:bg-[#F3F3F7] rounded-[8px] text-[13px] font-normal text-[#15191E] inline-flex items-center gap-1.5 transition-colors"
              title="Sync latest register from cloud database"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FF5900] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>

            {isAdmin && bills.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Are you sure you want to clear all invoices from the database and all devices?')) {
                    clearAllBills();
                  }
                }}
                className="min-h-[44px] px-3.5 bg-[#FFF1F0] border border-[#FFCCC7] hover:bg-[#FF4D4F] hover:text-[#FFFFFF] rounded-[8px] text-[13px] font-normal text-[#CF1322] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                title="Clear all invoices from register"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex items-center justify-between gap-4">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search"
          className="w-full sm:w-96"
        />
      </div>

      {/* Bills Container (Mobile Cards + Desktop Table) */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] overflow-hidden shadow-[0px_2px_8px_rgba(0,0,0,0.06)]">
        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-[#B9BBC6]">
          {filteredBills.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#8B8D98]">
              No matching invoices found in register.
            </div>
          ) : (
            filteredBills.map((bill) => (
              <div key={bill.id} className="p-4 space-y-3 text-[13px] text-[#15191E]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[13px] font-medium text-[#15191E]">
                      {bill.invoiceNumber}
                    </div>
                    <div className="text-[12px] text-[#60646C] font-mono">
                      {formatDateTime(bill.settledAt || bill.createdAt)}
                    </div>
                    {bill.updatedAt && (
                      <div className="text-[11px] text-[#0D9926] font-mono">
                        Updated: {formatDateTime(bill.updatedAt)}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-[15px] font-medium text-[#15191E]">
                      {formatINR(bill.finalTotal)}
                    </div>
                    <div className="text-[11px] uppercase text-[#60646C]">
                      {bill.paymentMethod} · {bill.status}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="font-medium text-[#15191E]">{bill.customerName}</div>
                  {bill.customerPhone && (
                    <div className="text-[12px] text-[#006EF5] font-mono flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {bill.customerPhone}
                    </div>
                  )}
                  <div className="text-[12px] text-[#60646C]">
                    {bill.tableName ? `${bill.tableName} · ` : ''}
                    Table: {formatINR(bill.tableCharge)} · Café: {formatINR(bill.cafeCharge)}
                    {bill.taxGstAmount > 0 ? ` · Tax: ${formatINR(bill.taxGstAmount)}` : ''}
                    {bill.discountAmount > 0 ? ` · Disc: -${formatINR(bill.discountAmount)}` : ''}
                  </div>
                  {bill.notes && (
                    <div className="text-[12px] text-[#60646C]">{bill.notes}</div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingBill(bill)}
                    className="flex-1 min-h-[44px] px-3 rounded-[6px] bg-[#FFF4ED] border border-[#FF5900]/40 text-[#FF5900] hover:bg-[#FF5900] hover:text-white text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewBill(bill)}
                    className="flex-1 min-h-[44px] px-3 rounded-[6px] bg-[#F3F3F7] border border-[#B9BBC6] text-[#15191E] hover:bg-[#EAEBF0] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingBill(bill)}
                    className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#FFF1F0] border border-[#FFCCC7] text-[#CF1322] hover:bg-[#FF4D4F] hover:text-white inline-flex items-center justify-center transition-colors"
                    title="Delete invoice"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-[13px]">
            <thead className="bg-[#F3F3F7] text-[#60646C] font-medium border-b border-[#B9BBC6] text-[12px]">
              <tr>
                <th className="p-4">Invoice</th>
                <th className="p-4">Date & Time</th>
                <th className="p-4">Customer / Table</th>
                <th className="p-4">Breakdown</th>
                <th className="p-4">Payment</th>
                <th className="p-4 text-right">Total</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#B9BBC6] text-[#15191E]">
              {filteredBills.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[#8B8D98]">
                    No matching invoices found in register.
                  </td>
                </tr>
              ) : (
                filteredBills.map((bill) => (
                  <tr key={bill.id} className="hover:bg-[#15191E]/[0.02] transition-colors">
                    <td className="p-4 font-mono font-medium text-[#15191E]">
                      <div>{bill.invoiceNumber}</div>
                      {bill.status !== 'settled' && (
                        <span className="text-[11px] uppercase text-[#FF3D00] font-sans">
                          {bill.status}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-[#60646C] font-mono text-[12px]">
                      <div>{formatDateTime(bill.settledAt || bill.createdAt)}</div>
                      {bill.updatedAt && (
                        <div className="text-[11px] text-[#0D9926] mt-0.5">
                          Updated: {formatDateTime(bill.updatedAt)}
                        </div>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-[#15191E]">{bill.customerName}</div>
                      {bill.customerPhone && (
                        <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[12px] text-[#006EF5]">
                          <Phone className="w-3 h-3 text-[#006EF5]" />
                          {bill.customerPhone}
                        </div>
                      )}
                      {bill.tableName && (
                        <div className="text-[12px] text-[#60646C] mt-0.5">{bill.tableName}</div>
                      )}
                      {bill.notes && (
                        <div className="text-[11px] text-[#8B8D98] truncate max-w-[200px]" title={bill.notes}>
                          {bill.notes}
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-[12px]">
                      <div className="text-[#60646C]">
                        Table: {formatINR(bill.tableCharge)} | Café: {formatINR(bill.cafeCharge)}
                      </div>
                      {bill.taxGstAmount > 0 && (
                        <div className="text-[11px] text-[#60646C]">
                          Tax / GST: +{formatINR(bill.taxGstAmount)}
                        </div>
                      )}
                      {bill.discountAmount > 0 && (
                        <div className="text-[11px] text-[#0D9926]">
                          Discount: -{formatINR(bill.discountAmount)}
                        </div>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-1.5 capitalize text-[#15191E] text-[12px]">
                        {getMethodIcon(bill.paymentMethod)}
                        <span>{bill.paymentMethod}</span>
                      </div>
                    </td>
                    <td className="p-4 text-right font-mono font-medium text-sm text-[#15191E]">
                      <div>{formatINR(bill.finalTotal)}</div>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingBill(bill)}
                          className="min-h-[44px] px-3 rounded-[6px] bg-[#FFF4ED] border border-[#FF5900]/30 hover:bg-[#FF5900] hover:text-white inline-flex items-center gap-1.5 text-[12px] font-medium text-[#FF5900] transition-colors"
                          title="Edit all invoice fields"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewBill(bill)}
                          className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#F3F3F7] border border-[#B9BBC6] hover:bg-[#FFFFFF] inline-flex items-center justify-center text-[#60646C] hover:text-[#15191E] transition-colors"
                          title="View & Re-print Receipt"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingBill(bill)}
                          className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#FFF1F0] border border-[#FFCCC7] hover:bg-[#FF4D4F] hover:text-[#FFFFFF] inline-flex items-center justify-center text-[#CF1322] transition-colors"
                          title="Delete invoice"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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
        onSuccess={(billId) => {
          const created = bills.find((b) => b.id === billId);
          if (created) {
            setPreviewBill(created);
          }
        }}
      />
    </div>
  );
};



