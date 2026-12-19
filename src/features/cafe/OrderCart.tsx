/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState, useMemo } from 'react';
import { useCafe } from '../../context/CafeContext';
import { useTables } from '../../context/TableContext';
import { Button } from '../../components/ui/Button';
import { formatINR } from '../../utils/formatters';
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Send,
  UtensilsCrossed,
  AlertCircle,
  Receipt,
  Coffee,
  Grid,
  Phone,
  User,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { SettleCafeBillModal } from './SettleCafeBillModal';

export const OrderCart: React.FC = () => {
  const {
    cart,
    removeFromCart,
    updateCartQuantity,
    clearCart,
    cartDestination,
    setCartDestination,
    selectedTableId,
    setSelectedTableId,
    cartCustomerName,
    setCartCustomerName,
    cartCustomerPhone,
    setCartCustomerPhone,
    submitCartOrder,
  } = useCafe();

  const { tables, activeSessionsMap } = useTables();
  const { warning, success } = useToast();
  const [orderSentMessage, setOrderSentMessage] = useState<string | null>(null);
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [isSendingKOT, setIsSendingKOT] = useState(false);

  const mappedCartItems = useMemo(
    () =>
      cart.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        price: i.price,
        notes: i.notes,
      })),
    [cart]
  );

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  // Filter occupied tables eligible to receive table orders
  const occupiedTables = tables.filter((t) => t.status === 'occupied' || t.status === 'paused');

  const isStandalone = cartDestination === 'counter' || cartDestination === 'takeaway';

  const handleSendKOT = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (cart.length === 0 || isSendingKOT) return;

    if (cartDestination === 'table' && !selectedTableId) {
      warning('Please select an active table to link this order.', 'Table Required');
      return;
    }

    setIsSendingKOT(true);
    try {
      const res = await submitCartOrder();
      if (res.ok && res.order) {
        success(`KOT #${res.order.orderNumber} sent to kitchen.`, 'Order Dispatched');
        setOrderSentMessage(`KOT #${res.order.orderNumber} dispatched to Kitchen.`);
        setTimeout(() => setOrderSentMessage(null), 4000);
      } else {
        warning(res.error || 'Insufficient stock or empty cart — could not dispatch order.', 'Order Blocked');
      }
    } finally {
      setIsSendingKOT(false);
    }
  };

  const handleOpenSettle = () => {
    if (cart.length === 0) {
      warning('Add items to order before generating bill.', 'Cart Empty');
      return;
    }
    setIsSettleModalOpen(true);
  };

  return (
    <>
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-5 sm:p-6 flex flex-col h-full shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#B9BBC6]">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#FF5900]" />
            <h3 className="text-sm font-medium text-[#000000]">Active POS Order</h3>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="min-h-[44px] px-2.5 rounded-[6px] text-xs text-[#60646C] hover:text-[#CF1322] hover:bg-[#FFF1F0] transition-colors font-medium"
            >
              Clear All
            </button>
          )}
        </div>

        {orderSentMessage && (
          <div className="mt-3 p-3 bg-[#D1F4D2] border border-[#096B1A]/30 rounded-[6px] text-xs text-[#096B1A] font-semibold">
            {orderSentMessage}
          </div>
        )}

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto py-3 space-y-2 max-h-[300px]">
          {cart.length === 0 ? (
            <div className="h-36 flex flex-col items-center justify-center text-center text-[#60646C] space-y-1">
              <UtensilsCrossed className="w-8 h-8 text-[#60646C] stroke-1" aria-hidden="true" />
              <p className="text-xs font-medium text-[#15191E]">No items in order</p>
              <p className="text-[12px] text-[#60646C]">Select items from menu to start order</p>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.id}
                className="bg-[#F3F3F7] border border-[#B9BBC6] rounded-[6px] p-3 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex-1 min-w-0 pr-1">
                  <div className="font-medium text-xs text-[#000000] truncate">{item.name}</div>
                  <div className="text-[12px] text-[#60646C] font-mono tabular-nums mt-0.5">
                    {formatINR(item.price)} each
                  </div>
                </div>

                {/* Quantity Adjusters */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center bg-[#FFFFFF] border border-[#B9BBC6] rounded-[6px] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                      aria-label={`Decrease ${item.name} quantity`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#15191E]/[0.05] text-[#15191E] transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="w-7 text-center font-mono tabular-nums font-semibold text-[#15191E] text-xs">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!updateCartQuantity(item.id, item.quantity + 1)) {
                          warning(`Only available stock can be added for ${item.name}.`, 'Stock Limit');
                        }
                      }}
                      aria-label={`Increase ${item.name} quantity`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#15191E]/[0.05] text-[#15191E] transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeFromCart(item.id)}
                    aria-label={`Remove ${item.name} from order`}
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

        {/* Customer Type / Destination Config */}
        <div className="pt-3 border-t border-[#B9BBC6] space-y-3">
          {/* Order Type Toggle: Separate Snacks & Drinks vs Table Tab */}
          <div>
            <label className="block text-xs font-semibold text-[#60646C] uppercase tracking-wider mb-1.5">
              Order Type
            </label>
            <div className="grid grid-cols-2 gap-1.5 bg-[#F3F3F7] border border-[#B9BBC6] p-1 rounded-[6px]">
              <button
                type="button"
                onClick={() => setCartDestination('counter')}
                className={`min-h-[44px] py-1.5 px-2.5 rounded-[4px] text-xs transition-colors duration-150 flex items-center justify-center gap-1.5 text-center leading-tight ${
                  isStandalone
                    ? 'bg-[#C44200] text-white font-medium'
                    : 'text-[#60646C] hover:text-[#15191E] font-normal'
                }`}
              >
                <Coffee className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Counter Order</span>
              </button>
              <button
                type="button"
                onClick={() => setCartDestination('table')}
                className={`min-h-[44px] py-1.5 px-2.5 rounded-[4px] text-xs transition-colors duration-150 flex items-center justify-center gap-1.5 text-center leading-tight ${
                  cartDestination === 'table'
                    ? 'bg-[#C44200] text-white font-medium'
                    : 'text-[#60646C] hover:text-[#15191E] font-normal'
                }`}
              >
                <Grid className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Table Tab</span>
              </button>
            </div>
          </div>

          {/* Standalone Customer Details (No Table required) */}
          {isStandalone && (
            <div className="space-y-2.5 bg-[#FFF4ED]/60 border border-[#FF5900]/25 rounded-[6px] p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#C44200] flex items-center gap-1">
                  <Coffee className="w-3.5 h-3.5" aria-hidden="true" /> Separate Customer
                </span>
                {/* Counter vs Takeaway toggle */}
                <div className="flex gap-2 bg-[#FFFFFF] border border-[#B9BBC6] rounded-[4px] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setCartDestination('counter')}
                    className={`min-h-[44px] px-2.5 py-1 rounded-[3px] font-medium transition-colors ${
                      cartDestination === 'counter'
                        ? 'bg-[#C44200] text-white'
                        : 'text-[#60646C]'
                    }`}
                  >
                    Dine-in
                  </button>
                  <button
                    type="button"
                    onClick={() => setCartDestination('takeaway')}
                    className={`min-h-[44px] px-2.5 py-1 rounded-[3px] font-medium transition-colors ${
                      cartDestination === 'takeaway'
                        ? 'bg-[#C44200] text-white'
                        : 'text-[#60646C]'
                    }`}
                  >
                    Takeaway
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <input
                    id="cart-customer-name"
                    type="text"
                    autoComplete="name"
                    value={cartCustomerName}
                    onChange={(e) => setCartCustomerName(e.target.value)}
                    placeholder="Customer Name (Optional)"
                    aria-label="Customer Name (Optional)"
                    className="tcn-input pl-9 pr-3"
                  />
                  <User className="w-4 h-4 text-[#60646C] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                </div>

                <div className="relative">
                  <input
                    id="cart-customer-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={cartCustomerPhone}
                    onChange={(e) => setCartCustomerPhone(e.target.value)}
                    placeholder="Phone Number (for SMS & Invoice)"
                    aria-label="Customer Phone Number"
                    className="tcn-input pl-9 pr-3 font-mono tabular-nums"
                  />
                  <Phone className="w-4 h-4 text-[#60646C] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                </div>
              </div>
            </div>
          )}

          {/* Table Selector (if destination is Table) */}
          {cartDestination === 'table' && (
            <div>
              <label htmlFor="cart-active-table-select" className="block text-xs font-medium text-[#15191E] mb-1">
                Select Active Game Table
              </label>
              {occupiedTables.length === 0 ? (
                <div className="p-3 bg-[#FFF8E6] border border-[#FFA500]/40 rounded-[6px] text-xs text-[#15191E] flex flex-col gap-1 font-medium">
                  <div className="flex items-center gap-1.5 text-[#875200]">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#875200]" aria-hidden="true" />
                    <span>No tables currently playing.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCartDestination('counter')}
                    className="min-h-[44px] text-left text-xs text-[#C44200] underline font-semibold"
                  >
                    Switch to Counter Order
                  </button>
                </div>
              ) : (
                <select
                  id="cart-active-table-select"
                  value={selectedTableId}
                  onChange={(e) => setSelectedTableId(e.target.value)}
                  required
                  className="tcn-input"
                >
                  <option value="" disabled>Select a table</option>
                  {occupiedTables.map((t) => {
                    const sess = activeSessionsMap[t.id];
                    return (
                      <option key={t.id} value={t.id}>
                        {t.name} ({sess ? sess.primaryCustomerName : 'Guest'})
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
          )}

          {/* Subtotal Display */}
          <div className="flex items-center justify-between text-xs pt-1">
            <span className="text-[#60646C] font-normal">Order Subtotal</span>
            <span className="text-base font-mono tabular-nums font-bold text-[#C44200]">{formatINR(subtotal)}</span>
          </div>

          {/* Action Buttons */}
          {isStandalone ? (
            <div className="space-y-2">
              {/* Primary Direct Billing & Settlement CTA */}
              <Button
                variant="primary"
                size="md"
                className="w-full font-semibold"
                type="button"
                onClick={handleOpenSettle}
                disabled={cart.length === 0}
                icon={<Receipt className="w-4 h-4" aria-hidden="true" />}
              >
                Settle & Generate Bill ({formatINR(subtotal)})
              </Button>

              {/* Secondary Send KOT to Kitchen (Pay Later) */}
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                type="button"
                onClick={handleSendKOT}
                disabled={cart.length === 0 || isSendingKOT}
                icon={<Send className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                {isSendingKOT ? 'Sending KOT...' : 'Send KOT to Kitchen (Pay Later)'}
              </Button>
            </div>
          ) : (
            <Button
              variant="primary"
              size="md"
              className="w-full"
              type="button"
              onClick={handleSendKOT}
              disabled={cart.length === 0 || !selectedTableId || isSendingKOT}
              icon={<Send className="w-4 h-4" aria-hidden="true" />}
            >
              {isSendingKOT ? 'Sending KOT...' : 'Send KOT & Charge Table'}
            </Button>
          )}
        </div>
      </div>

      {/* Settle Modal for Separate Snack/Drink Customer */}
      <SettleCafeBillModal
        isOpen={isSettleModalOpen}
        onClose={() => setIsSettleModalOpen(false)}
        cartItems={mappedCartItems}
        initialCustomerName={cartCustomerName}
        initialCustomerPhone={cartCustomerPhone}
        initialDestination={cartDestination === 'takeaway' ? 'takeaway' : 'counter'}
        onSuccess={() => {
          clearCart();
        }}
      />
    </>
  );
};

