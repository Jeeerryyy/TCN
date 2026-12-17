/* Brex & Thermal POS Design System – Exact Match to TCN Production Thermal Bill */

import React, { useState, useEffect } from 'react';
import { Bill } from '../../types/billing.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { formatINR, formatDateTime, formatTimeOnly } from '../../utils/formatters';
import { printThermalReceipt } from '../../utils/printReceipt';
import { getReceiptConfig, onReceiptConfigChange } from '../../utils/receiptStorage';
import { ReceiptConfig } from '../../types/receipt.types';
import { Printer, CheckCircle, Copy, Pencil } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { useToast } from '../../context/ToastContext';
import { EditBillModal } from './EditBillModal';

interface InvoiceReceiptProps {
  bill: Bill | null;
  isOpen: boolean;
  onClose: () => void;
}

export const InvoiceReceipt: React.FC<InvoiceReceiptProps> = ({
  bill,
  isOpen,
  onClose,
}) => {
  const [config, setConfig] = useState<ReceiptConfig>(getReceiptConfig);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const { bills } = useBilling();
  const { addToast } = useToast();

  // Keep live bill reference in case bill was updated
  const liveBill = bill ? bills.find((b) => b.id === bill.id) || bill : null;

  useEffect(() => {
    setConfig(getReceiptConfig());
    const unsubscribe = onReceiptConfigChange((updated) => setConfig(updated));
    return unsubscribe;
  }, []);

  if (!liveBill) return null;

  const currentBill = liveBill;

  const handlePrint = () => {
    printThermalReceipt(currentBill, config);
  };

  const copyReceiptSummary = async () => {
    const text = `${config.venueName}
Invoice: ${currentBill.invoiceNumber}
Date: ${formatDateTime(currentBill.settledAt || currentBill.createdAt)}
Customer: ${currentBill.customerName}${currentBill.customerPhone ? ` (${currentBill.customerPhone})` : ''}
Table: ${currentBill.tableName || 'N/A'}${
      currentBill.sessionStartTime
        ? `\nStart Time: ${formatTimeOnly(currentBill.sessionStartTime)}\nEnd Time: ${formatTimeOnly(currentBill.sessionEndTime || currentBill.settledAt)}`
        : ''
    }
Total Paid: ${formatINR(currentBill.finalTotal)} via ${currentBill.paymentMethod.toUpperCase()}
${config.footerMessage1}`;

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(text);
      addToast({ type: 'success', title: 'Copied', message: 'Invoice details copied to clipboard' });
    } catch {
      addToast({
        type: 'warning',
        title: 'Clipboard Unavailable',
        message: 'Could not copy automatically. Please copy the receipt text manually.',
      });
    }
  };

  const startTimeStr = currentBill.sessionStartTime ? formatTimeOnly(currentBill.sessionStartTime) : null;
  const endTimeStr = currentBill.sessionEndTime
    ? formatTimeOnly(currentBill.sessionEndTime)
    : currentBill.settledAt
    ? formatTimeOnly(currentBill.settledAt)
    : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Settlement Complete"
      subtitle={`Invoice #${currentBill.invoiceNumber} finalized successfully`}
      maxWidth="md"
    >
      <div className="space-y-4">
        {/* Status Banner */}
        <div
          className={`rounded-[6px] p-3 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden ${
            currentBill.status === 'voided'
              ? 'bg-[#FFF1F0] border border-[#CF1322]/30 text-[#CF1322]'
              : currentBill.status === 'pending'
              ? 'bg-[#FFF4ED] border border-[#FF5900]/30 text-[#C44200]'
              : 'bg-[#D1F4D2] border border-[#096B1A]/30 text-[#096B1A]'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {currentBill.status === 'voided'
                ? 'Invoice marked voided'
                : currentBill.status === 'pending'
                ? 'Payment marked pending'
                : 'Settled invoice'}
            </span>
          </div>
          {currentBill.updatedAt && (
            <span className="text-[12px] font-mono tabular-nums">
              Updated: {formatDateTime(currentBill.updatedAt)}
            </span>
          )}
        </div>

        {/* Thermal Receipt Paper Card */}
        <div
          id="tcn-thermal-receipt-card"
          className="bg-[#FFFFFF] text-[#15191E] border border-[#B9BBC6] rounded-[8px] p-5 sm:p-7 font-mono text-xs shadow-[0px_4px_16px_rgba(0,0,0,0.06)] space-y-3.5 max-w-[380px] mx-auto print:border-none print:shadow-none print:p-0 print:m-0 print:w-full"
        >
          {/* Brand Header */}
          <div className="text-center space-y-1">
            <h2 className="text-base font-medium text-[#000000] font-sans tracking-wide uppercase">
              {config.venueName}
            </h2>
            {config.tagline && (
              <div className="text-[11px] text-[#555555]">
                {config.tagline}
              </div>
            )}
            {config.addressLine && (
              <div className="text-[10px] text-[#666666]">
                {config.addressLine}
              </div>
            )}
          </div>

          {/* Dashed Divider */}
          <div className="border-b border-dashed border-[#888888]" />

          {/* Metadata Section */}
          <div className="space-y-1 text-[11px] text-[#222222]">
            <div className="flex justify-between items-baseline">
              <span className="text-[#444444]">Invoice No:</span>
              <span className="font-bold text-[#000000]">{currentBill.invoiceNumber}</span>
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-[#444444]">Date & Time:</span>
              <span className="text-[#111111]">{formatDateTime(currentBill.settledAt || currentBill.createdAt)}</span>
            </div>
            {config.showCustomerName && currentBill.customerName && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Customer:</span>
                <span className="font-bold text-[#000000]">{currentBill.customerName}</span>
              </div>
            )}
            {currentBill.customerPhone && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Phone:</span>
                <span className="font-bold text-[#000000]">{currentBill.customerPhone}</span>
              </div>
            )}
            {currentBill.tableName && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Table:</span>
                <span className="text-[#111111]">{currentBill.tableName}</span>
              </div>
            )}
            {config.showStartEndTime && startTimeStr && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Start Time:</span>
                <span className="font-bold text-[#000000]">{startTimeStr}</span>
              </div>
            )}
            {config.showStartEndTime && endTimeStr && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">End Time:</span>
                <span className="font-bold text-[#000000]">{endTimeStr}</span>
              </div>
            )}
            {config.showCashier && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Cashier:</span>
                <span className="text-[#111111]">
                  {currentBill.settledByStaff || config.defaultCashierName || 'Duty Cashier'}
                </span>
              </div>
            )}
          </div>

          {/* Dashed Divider */}
          <div className="border-b border-dashed border-[#888888]" />

          {/* Items Table */}
          <div className="space-y-2">
            <div className="flex justify-between font-bold text-[11px] text-[#000000] pb-1">
              <span>Description</span>
              <span>Amt (₹)</span>
            </div>

            {currentBill.items.map((item, idx) => (
              <div key={idx} className="text-[11px] text-[#15191E] space-y-0.5">
                <div className="flex justify-between items-baseline">
                  <span className="pr-2 font-medium">
                    {item.quantity > 1 ? `${item.quantity}x ` : ''}
                    {item.title}
                  </span>
                  <span className="font-semibold text-[#000000]">{item.totalPrice}</span>
                </div>
                {item.subtitle && (
                  <div className="text-[10px] text-[#666666] pl-2 font-mono">
                    {item.subtitle}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Dashed Divider */}
          <div className="border-b border-dashed border-[#888888]" />

          {/* Totals Section */}
          <div className="space-y-1.5 text-[11px] text-[#222222]">
            <div className="flex justify-between">
              <span className="text-[#444444]">Subtotal:</span>
              <span className="font-medium">₹ {currentBill.subtotal}</span>
            </div>

            {currentBill.discountAmount > 0 && (
              <div className="flex justify-between text-[#096B1A] font-medium">
                <span>Discount ({currentBill.discountReason || 'Promo'}):</span>
                <span className="tabular-nums">- ₹ {currentBill.discountAmount}</span>
              </div>
            )}

            {currentBill.taxGstAmount > 0 && (
              <div className="flex justify-between text-[#444444]">
                <span>Tax / GST:</span>
                <span className="font-medium tabular-nums">+ ₹ {currentBill.taxGstAmount}</span>
              </div>
            )}

            <div className="flex justify-between text-sm font-medium text-[#000000] pt-1.5 font-sans items-baseline">
              <span>{currentBill.status === 'pending' ? 'TOTAL DUE:' : currentBill.status === 'voided' ? 'VOIDED:' : 'TOTAL PAID:'}</span>
              <span className="font-mono tabular-nums font-bold text-[#C44200] text-base">₹{currentBill.finalTotal}</span>
            </div>

            {config.showPaymentMode && (
              <div className="flex justify-between text-[10px] text-[#555555] pt-0.5">
                <span>Payment Mode:</span>
                <span className="uppercase font-medium text-[#111111]">
                  {currentBill.paymentMethod} · {currentBill.status}
                </span>
              </div>
            )}
            {currentBill.notes && (
              <div className="text-[10px] text-[#555555] pt-1 border-t border-dashed border-[#B9BBC6]">
                Note: {currentBill.notes}
              </div>
            )}
            {currentBill.updatedAt && (
              <div className="flex justify-between text-[10px] text-[#666666] pt-0.5">
                <span>Last Updated:</span>
                <span>{formatDateTime(currentBill.updatedAt)}</span>
              </div>
            )}
          </div>

          {/* Dashed Divider */}
          <div className="border-b border-dashed border-[#888888]" />

          {/* Footer Messages */}
          <div className="text-center text-[10px] text-[#555555] space-y-0.5 pt-0.5">
            {config.footerMessage1 && <div>{config.footerMessage1}</div>}
            {config.footerMessage2 && (
              <div className="text-[10px] text-[#60646C]">{config.footerMessage2}</div>
            )}
          </div>
        </div>

        {/* Modal Action Buttons (Hidden when printing) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-3 border-t border-[#B9BBC6] print:hidden">
          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="md"
              onClick={copyReceiptSummary}
              className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5"
            >
              <Copy className="w-4 h-4 text-[#60646C]" aria-hidden="true" />
              <span>Copy</span>
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={() => setIsEditModalOpen(true)}
              className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 border-[#FF5900]/40 text-[#C44200] [@media(hover:hover)]:hover:bg-[#FFF4ED]"
            >
              <Pencil className="w-4 h-4" aria-hidden="true" />
              <span>Edit</span>
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="md"
              onClick={onClose}
              className="min-h-[44px] w-full sm:w-auto"
            >
              Done
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={handlePrint}
              className="min-h-[44px] w-full sm:w-auto flex items-center justify-center gap-2 bg-[#C44200] [@media(hover:hover)]:hover:bg-[#B84100] text-white"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Print</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Full Invoice Editor Modal */}
      {isEditModalOpen && (
        <EditBillModal
          bill={currentBill}
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
        />
      )}
    </Modal>
  );
};
