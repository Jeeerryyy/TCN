/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState, useEffect, useRef } from 'react';
import { CafeOrder } from '../../types/cafe.types';
import { PaymentMethod, SplitPaymentShare } from '../../types/billing.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useBilling } from '../../context/BillingContext';
import { useCustomers } from '../../context/CustomerContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatINR } from '../../utils/formatters';
import { SplitPaymentEditor } from '../../components/ui/SplitPaymentEditor';
import {
  CreditCard,
  Banknote,
  QrCode,
  Split,
  Tag,
  Plus,
  Minus,
  Trash2,
  User,
  Phone,
  Coffee,
  Check,
  ShoppingBag,
  KeyRound,
  Wallet,
  Clock,
} from 'lucide-react';

interface EditableItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  notes?: string;
}

interface SettleCafeBillModalProps {
  isOpen: boolean;
  onClose: () => void;
  // If settling an existing CafeOrder (e.g. from Kitchen or Active Standalone list)
  order?: CafeOrder | null;
  // If settling directly from active cart
  cartItems?: { name: string; quantity: number; price: number; notes?: string }[];
  initialCustomerName?: string;
  initialCustomerPhone?: string;
  initialDestination?: 'counter' | 'takeaway';
  onSuccess?: () => void;
}

export const SettleCafeBillModal: React.FC<SettleCafeBillModalProps> = ({
  isOpen,
  onClose,
  order,
  cartItems,
  initialCustomerName = '',
  initialCustomerPhone = '',
  initialDestination = 'counter',
  onSuccess,
}) => {
  const { settleStandaloneCafeBill } = useBilling();
  const { customers } = useCustomers();
  const { currentUser, isAdmin, pins } = useAuth();
  const { success, warning } = useToast();

  const [items, setItems] = useState<EditableItem[]>([]);
  const [customerName, setCustomerName] = useState(initialCustomerName);
  const [customerPhone, setCustomerPhone] = useState(initialCustomerPhone);
  const [destination, setDestination] = useState<'counter' | 'takeaway'>(initialDestination);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState<string>('');
  const [discountAdminPin, setDiscountAdminPin] = useState<string>('');
  const [cashReceived, setCashReceived] = useState<number | ''>('');
  const [splitShares, setSplitShares] = useState<SplitPaymentShare[]>([
    { method: 'cash', amount: 0 },
    { method: 'upi', amount: 0 },
  ]);
  const [isSettling, setIsSettling] = useState(false);

  const wasOpenRef = useRef(false);
  const lastOrderIdRef = useRef<string | undefined>(undefined);

  // Sync form state only when modal transitions open or target order switches
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }

    const currentOrderId = order?.id;
    const isOpening = !wasOpenRef.current;
    const orderChanged = currentOrderId !== lastOrderIdRef.current;
    if (!isOpening && !orderChanged) return;

    wasOpenRef.current = true;
    lastOrderIdRef.current = currentOrderId;

    if (order) {
      setItems(
        order.items.map((i, idx) => ({
          id: `item_${idx}_${Date.now()}`,
          name: i.name,
          price: i.price,
          quantity: i.quantity,
          notes: i.notes,
        }))
      );
      setCustomerName(order.customerName || '');
      setCustomerPhone(order.customerPhone || '');
      setDestination(order.destination === 'takeaway' ? 'takeaway' : 'counter');
    } else if (cartItems && cartItems.length > 0) {
      setItems(
        cartItems.map((i, idx) => ({
          id: `item_${idx}_${Date.now()}`,
          name: i.name,
          price: i.price,
          quantity: i.quantity,
          notes: i.notes,
        }))
      );
      setCustomerName(initialCustomerName || '');
      setCustomerPhone(initialCustomerPhone || '');
      setDestination(initialDestination);
    }
    setPaymentMethod('upi');
    setDiscountAmount(0);
    setDiscountReason('');
    setDiscountAdminPin('');
    setCashReceived('');
  }, [isOpen, order, cartItems, initialCustomerName, initialCustomerPhone, initialDestination]);

  // Handle phone auto-complete from CRM
  const handlePhoneChange = (val: string) => {
    setCustomerPhone(val);
    const cleaned = val.replace(/[\s-]/g, '');
    if (cleaned.length >= 10) {
      const match = customers.find(
        (c) => c.phone && c.phone.replace(/[\s-]/g, '') === cleaned
      );
      if (match && (!customerName || customerName === 'Walk-in Guest' || customerName === 'Counter Guest')) {
        setCustomerName(match.name);
      }
    }
  };

  const handleUpdateQty = (id: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.id === id) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as EditableItem[]
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const finalTotal = Math.max(0, subtotal - (discountAmount || 0));

  // Auto initialize split shares when switching to split
  useEffect(() => {
    if (paymentMethod === 'split') {
      const half = Math.round(finalTotal / 2);
      setSplitShares([
        { method: 'cash', amount: half },
        { method: 'upi', amount: Math.max(0, finalTotal - half) },
      ]);
    }
  }, [paymentMethod, finalTotal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSettling) return;
    if (items.length === 0) {
      warning('Please add at least one item to settle.', 'Empty Order');
      return;
    }

    if (!isAdmin && discountAmount > 0 && discountAdminPin.trim() !== pins.admin) {
      warning('Administrator PIN is required to apply a custom discount.', 'Admin PIN Required');
      return;
    }

    if (paymentMethod === 'pending' && !customerName.trim()) {
      warning('Please enter Customer Name to save as Pending / Credit.', 'Customer Name Required');
      return;
    }

    let validSplits: SplitPaymentShare[] | undefined = undefined;
    if (paymentMethod === 'split') {
      if (splitShares.length === 0 || splitShares.some((s) => !Number.isFinite(s.amount) || s.amount < 0)) {
        warning('Split payment shares cannot be negative.', 'Invalid Split');
        return;
      }
      const totalSplit = splitShares.reduce((sum, s) => sum + s.amount, 0);
      if (Math.abs(totalSplit - finalTotal) > 0.5) {
        warning(
          `Split shares (${formatINR(totalSplit)}) must match total (${formatINR(finalTotal)})`,
          'Split Mismatch'
        );
        return;
      }
      validSplits = splitShares.filter((s) => s.amount > 0);
    }

    setIsSettling(true);
    try {
      const settled = await settleStandaloneCafeBill({
        orderId: order?.id,
        customerName: customerName.trim() || 'Walk-in Guest',
        customerPhone: customerPhone.trim() || undefined,
        items: items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          price: i.price,
          notes: i.notes,
        })),
        subtotal,
        discountAmount: discountAmount || 0,
        discountReason: discountReason.trim() || undefined,
        paymentMethod,
        splitShares: validSplits,
        destination,
        cashierName: currentUser?.name || 'Café Cashier',
      });

      if (settled) {
        success(
          settled.status === 'pending'
            ? `Credit bill #${settled.invoiceNumber} saved as Pending.`
            : `Invoice #${settled.invoiceNumber} for ${formatINR(settled.finalTotal)} settled.`,
          settled.status === 'pending' ? 'Saved to Credit Ledger' : 'Bill Generated'
        );
        onSuccess?.();
        onClose();
      }
    } finally {
      setIsSettling(false);
    }
  };

  const cashChange =
    paymentMethod === 'cash' && typeof cashReceived === 'number' && cashReceived >= finalTotal
      ? cashReceived - finalTotal
      : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Settle Snacks & Drinks Bill"
      subtitle="Generate invoice and complete payment for separate café customer"
      maxWidth="lg"
      footer={
        <div className="w-full space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-xs sm:text-sm font-medium text-[#000000]">Net Amount to Collect</span>
            <span className="text-lg sm:text-xl font-mono tabular-nums font-bold text-[#C44200]">
              {formatINR(finalTotal)}
            </span>
          </div>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
            <Button
              variant="secondary"
              size="md"
              type="button"
              onClick={onClose}
              className="sm:flex-1"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              form="settle-cafe-bill-form"
              disabled={items.length === 0 || isSettling}
              className="sm:flex-[2] font-semibold"
              icon={<Check className="w-4 h-4" aria-hidden="true" />}
            >
              {isSettling ? 'Finalizing...' : `Collect ${formatINR(finalTotal)} & Print Invoice`}
            </Button>
          </div>
        </div>
      }
    >
      <form id="settle-cafe-bill-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Banner Tag */}
        <div className="bg-[#FFF4ED] border border-[#FF5900]/30 rounded-[6px] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#C44200] font-semibold">
            <Coffee className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Standalone Customer (No Table Game Tab)</span>
          </div>
          <span className="font-mono tabular-nums text-[12px] text-[#60646C]">
            {order ? order.orderNumber : 'Direct POS Checkout'}
          </span>
        </div>

        {/* Customer Details & Service Mode */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="cafe-settle-name" className="block text-xs font-medium text-[#15191E] mb-1">
              Customer Name
            </label>
            <div className="relative">
              <input
                id="cafe-settle-name"
                type="text"
                autoComplete="name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Guest"
                className="tcn-input pl-9 pr-3"
              />
              <User className="w-4 h-4 text-[#60646C] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            </div>
          </div>

          <div>
            <label htmlFor="cafe-settle-phone" className="block text-xs font-medium text-[#15191E] mb-1">
              Mobile Phone (Receipt / CRM)
            </label>
            <div className="relative">
              <input
                id="cafe-settle-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={customerPhone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="10-digit number"
                className="tcn-input pl-9 pr-3 font-mono tabular-nums"
              />
              <Phone className="w-4 h-4 text-[#60646C] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#15191E] mb-1">
              Dining Mode
            </label>
            <div className="grid grid-cols-2 gap-2 bg-[#F3F3F7] border border-[#B9BBC6] p-1 rounded-[6px]">
              <button
                type="button"
                onClick={() => setDestination('counter')}
                className={`min-h-[44px] px-2 text-xs font-medium rounded-[4px] transition-colors ${
                  destination === 'counter'
                    ? 'bg-[#C44200] text-white shadow-sm'
                    : 'text-[#60646C] hover:text-[#15191E]'
                }`}
              >
                Dine-in / Lounge
              </button>
              <button
                type="button"
                onClick={() => setDestination('takeaway')}
                className={`min-h-[44px] px-2 text-xs font-medium rounded-[4px] transition-colors ${
                  destination === 'takeaway'
                    ? 'bg-[#C44200] text-white shadow-sm'
                    : 'text-[#60646C] hover:text-[#15191E]'
                }`}
              >
                Takeaway
              </button>
            </div>
          </div>
        </div>

        {/* Ordered Snacks & Drinks Items */}
        <div className="border border-[#B9BBC6] rounded-[6px] p-3 bg-[#FFFFFF] space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#15191E] border-b border-[#B9BBC6] pb-2">
            <span className="flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-[#FF5900]" aria-hidden="true" />
              Items to Settle ({items.length})
            </span>
            <span className="font-mono tabular-nums text-[#60646C]">Subtotal: {formatINR(subtotal)}</span>
          </div>

          <div className="max-h-48 overflow-y-auto space-y-2 py-1 pr-1">
            {items.length === 0 ? (
              <div className="text-center py-6 text-xs text-[#60646C]">
                No items in order
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#F3F3F7] border border-[#B9BBC6] rounded-[6px] p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex-1 min-w-0 pr-2">
                    <div className="font-medium text-[#15191E] truncate">{item.name}</div>
                    <div className="text-[12px] text-[#60646C] font-mono tabular-nums">
                      {formatINR(item.price)} each {item.notes ? `· (${item.notes})` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center bg-[#FFFFFF] border border-[#B9BBC6] rounded-[6px] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.id, -1)}
                        aria-label={`Decrease ${item.name} quantity`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#F3F3F7] text-[#15191E]"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-7 text-center font-mono tabular-nums font-bold text-xs">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.id, 1)}
                        aria-label={`Increase ${item.name} quantity`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#F3F3F7] text-[#15191E]"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <span className="font-mono tabular-nums font-bold text-[#15191E] w-16 text-right">
                      {formatINR(item.price * item.quantity)}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      aria-label={`Remove ${item.name} from bill`}
                      className="min-w-[44px] min-h-[44px] rounded-[6px] hover:bg-[#FFF1F0] flex items-center justify-center text-[#60646C] hover:text-[#CF1322] transition-colors"
                      title="Remove item"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Payment Method Selector */}
        <div>
          <label className="block text-xs font-semibold text-[#60646C] uppercase tracking-wider mb-2">
            Payment Method
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {[
              { id: 'upi' as PaymentMethod, label: 'UPI / QR', icon: QrCode, color: 'text-[#096B1A]' },
              { id: 'cash' as PaymentMethod, label: 'Cash', icon: Banknote, color: 'text-[#C44200]' },
              { id: 'card' as PaymentMethod, label: 'Card / POS', icon: CreditCard, color: 'text-[#0052CC]' },
              { id: 'wallet' as PaymentMethod, label: 'Member Wallet', icon: Wallet, color: 'text-[#3C16D5]' },
              { id: 'split' as PaymentMethod, label: 'Split Pay', icon: Split, color: 'text-[#15191E]' },
              { id: 'pending' as PaymentMethod, label: 'Pending / Credit', icon: Clock, color: 'text-[#875200]' },
            ].map((pm) => {
              const Icon = pm.icon;
              const isSelected = paymentMethod === pm.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setPaymentMethod(pm.id)}
                  className={`min-h-[44px] px-3 rounded-[6px] border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                    isSelected
                      ? 'border-[#FF5900] bg-[#FFF4ED] text-[#C44200] shadow-[0px_2px_8px_rgba(255,89,0,0.15)] ring-1 ring-[#FF5900]'
                      : 'border-[#B9BBC6] bg-[#FFFFFF] text-[#15191E] hover:bg-[#F3F3F7]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isSelected ? 'text-[#C44200]' : pm.color}`} aria-hidden="true" />
                  <span>{pm.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#C44200] ml-auto shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cash Tender & Change Calculator (if Cash chosen) */}
        {paymentMethod === 'cash' && (
          <div className="p-3 bg-[#F3F3F7] border border-[#B9BBC6] rounded-[6px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex-1">
              <label htmlFor="cafe-settle-cash-received" className="block text-[12px] font-semibold text-[#60646C] uppercase mb-1">
                Cash Tendered / Received
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-[#15191E]" aria-hidden="true">₹</span>
                <input
                  id="cafe-settle-cash-received"
                  type="number"
                  min={finalTotal}
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder={`Exact (${finalTotal})`}
                  className="tcn-input w-32 sm:w-36 font-mono tabular-nums font-bold"
                />
                <button
                  type="button"
                  onClick={() => setCashReceived(finalTotal)}
                  className="min-h-[44px] px-3 py-1 bg-[#FFFFFF] border border-[#B9BBC6] rounded-[6px] text-xs font-medium hover:bg-[#15191E]/[0.05] whitespace-nowrap"
                >
                  Exact
                </button>
              </div>
            </div>

            {cashChange !== null && (
              <div className="text-right sm:border-l sm:border-[#B9BBC6] sm:pl-4">
                <span className="text-[12px] text-[#60646C] uppercase font-semibold">Change to Return</span>
                <div className="text-base font-mono tabular-nums font-bold text-[#096B1A]">
                  {formatINR(cashChange)}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Split Details (if Split chosen) */}
        {paymentMethod === 'split' && (
          <SplitPaymentEditor
            totalAmount={finalTotal}
            shares={splitShares}
            onChange={setSplitShares}
            allowWallet={true}
            allowPending={true}
            idPrefix="cafe-settle-split"
          />
        )}

        {paymentMethod === 'pending' && (
          <div className="p-3 bg-[#FFF8E6] border border-[#FFA500]/40 rounded-[6px] text-xs text-[#875200] font-medium">
            This bill will be recorded as <strong>Pending Credit</strong> under{' '}
            <strong>{customerName.trim() || 'entered customer name'}</strong>. You can collect it later in the Billing Ledger.
          </div>
        )}

        {/* Optional Discount */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label htmlFor="cafe-settle-discount-amt" className="block text-xs font-medium text-[#15191E] mb-1 flex items-center gap-1">
              <Tag className="w-3.5 h-3.5 text-[#60646C]" aria-hidden="true" /> Discount Amount (Optional)
            </label>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs text-[#60646C]" aria-hidden="true">₹</span>
              <input
                id="cafe-settle-discount-amt"
                type="number"
                min={0}
                max={subtotal}
                value={discountAmount || ''}
                onChange={(e) => setDiscountAmount(Math.min(subtotal, Math.max(0, Number(e.target.value) || 0)))}
                placeholder="0"
                className="tcn-input font-mono tabular-nums font-semibold"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cafe-settle-discount-reason" className="block text-xs font-medium text-[#15191E] mb-1">
              Discount Reason
            </label>
            <input
              id="cafe-settle-discount-reason"
              type="text"
              value={discountReason}
              onChange={(e) => setDiscountReason(e.target.value)}
              placeholder="e.g. Happy Hour / Friend & Family"
              disabled={!discountAmount}
              className="tcn-input disabled:bg-[#F3F3F7]"
            />
          </div>
        </div>

        {!isAdmin && discountAmount > 0 && (
          <div className="bg-[#FFF4ED] border border-[#FF5900]/30 rounded-[6px] p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label
              htmlFor="cafe-settle-discount-pin"
              className="text-[12px] font-semibold text-[#C44200] flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Admin PIN required for custom discount</span>
            </label>
            <input
              id="cafe-settle-discount-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              aria-label="Admin PIN to authorize custom discount"
              value={discountAdminPin}
              onChange={(e) => setDiscountAdminPin(e.target.value.replace(/\D/g, ''))}
              placeholder="4-digit Admin PIN"
              className="tcn-input w-full sm:w-44 text-center tracking-[0.4em] font-mono tabular-nums font-bold"
            />
          </div>
        )}

        {/* Financial Summary */}
        <div className="border-t border-[#B9BBC6] pt-3 space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-[#60646C]">Total Snacks & Drinks</span>
            <span className="font-mono tabular-nums font-semibold text-xs text-[#15191E]">{formatINR(subtotal)}</span>
          </div>

          {discountAmount > 0 && (
            <div className="flex items-baseline justify-between text-xs text-[#096B1A] font-semibold">
              <span>Discount {discountReason ? `(${discountReason})` : ''}</span>
              <span className="font-mono tabular-nums">- {formatINR(discountAmount)}</span>
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
};
