/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState } from 'react';
import { MenuCatalog } from './MenuCatalog';
import { OrderCart } from './OrderCart';
import { Coffee, ShoppingBag, ArrowRight, Utensils, Receipt, Phone, User, CheckCircle2 } from 'lucide-react';
import { useCafe } from '../../context/CafeContext';
import { useBilling } from '../../context/BillingContext';
import { formatINR, formatDateTime } from '../../utils/formatters';
import { CafePOSSkeleton } from '../../components/ui/Skeleton';
import { SettleCafeBillModal } from './SettleCafeBillModal';
import { InvoiceReceipt } from '../billing/InvoiceReceipt';
import { CafeOrder } from '../../types/cafe.types';
import { Badge } from '../../components/ui/Badge';

export const CafePOS: React.FC = () => {
  const { cart, menu, orders, isLoading } = useCafe();
  const { activeBillModal, setActiveBillModal } = useBilling();
  
  const [activeView, setActiveView] = useState<'catalog' | 'active-bills'>('catalog');
  const [mobileTab, setMobileTab] = useState<'catalog' | 'cart'>('catalog');
  const [orderToSettle, setOrderToSettle] = useState<CafeOrder | null>(null);

  if (isLoading && menu.length === 0) {
    return <CafePOSSkeleton />;
  }

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  // Unbilled standalone orders for customers ordering ONLY snacks & drinks
  const unbilledStandaloneOrders = orders.filter(
    (o) => !o.isBilled && o.status !== 'cancelled' && (o.destination === 'counter' || o.destination === 'takeaway' || !o.tableId)
  );

  return (
    <div className="space-y-4 sm:space-y-6 pb-12 lg:pb-0">
      {/* View Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-medium text-[#000000] flex items-center gap-2">
            <Coffee className="w-5 h-5 text-[#FF5900]" /> Snacks & Drinks POS
          </h2>
          <p className="text-xs text-[#60646C] mt-0.5">
            Order food & beverages separately for walk-in lounge customers, or link tabs to playing tables
          </p>
        </div>

        {/* View Switcher: Menu Catalog vs Active Standalone Orders */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="bg-[#FFFFFF] border border-[#B9BBC6] p-1 rounded-[8px] flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveView('catalog');
                setMobileTab('catalog');
              }}
              className={`min-h-[44px] py-1.5 px-3 text-xs font-medium rounded-[5px] flex items-center gap-1.5 transition-colors ${
                activeView === 'catalog'
                  ? 'bg-[#C44200] text-white'
                  : 'text-[#60646C] hover:text-[#15191E]'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Menu Catalog</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('active-bills');
                setMobileTab('catalog');
              }}
              className={`min-h-[44px] py-1.5 px-3 text-xs font-medium rounded-[5px] flex items-center gap-1.5 transition-colors ${
                activeView === 'active-bills'
                  ? 'bg-[#C44200] text-white'
                  : 'text-[#60646C] hover:text-[#15191E]'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Active Bills</span>
              {unbilledStandaloneOrders.length > 0 && (
                <span
                  className={`ml-1 px-1.5 py-0.5 rounded-full text-[12px] font-mono tabular-nums font-semibold ${
                    activeView === 'active-bills' ? 'bg-white text-[#C44200]' : 'bg-[#C44200] text-white'
                  }`}
                >
                  {unbilledStandaloneOrders.length}
                </span>
              )}
            </button>
          </div>

          {/* Mobile Tab Toggle (visible on < lg screens) */}
          <div className="lg:hidden flex bg-[#FFFFFF] border border-[#B9BBC6] p-1 rounded-[6px]">
            <button
              type="button"
              onClick={() => setMobileTab('cart')}
              className={`min-h-[44px] py-1.5 px-3 text-xs font-medium rounded-[4px] flex items-center justify-center gap-1.5 transition-colors ${
                mobileTab === 'cart'
                  ? 'bg-[#C44200] text-white'
                  : 'text-[#60646C] hover:text-[#15191E]'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Order Cart ({cartItemCount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        {/* Left: Either Menu Catalog OR Active Standalone Bills */}
        <div className={`min-w-0 ${mobileTab === 'cart' ? 'hidden lg:block' : 'block'}`}>
          {activeView === 'catalog' ? (
            <MenuCatalog />
          ) : (
            /* Active Standalone Bills View */
            <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-5 sm:p-6 shadow-[0px_2px_8px_rgba(0,0,0,0.08)] space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#B9BBC6]">
                <div>
                  <h3 className="text-base font-semibold text-[#000000] flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#FF5900]" /> Active Standalone Café Orders
                  </h3>
                  <p className="text-xs text-[#60646C] mt-0.5">
                    Orders for guests who just ordered drinks & snacks without a game table. Click "Generate Bill" to settle and print.
                  </p>
                </div>
                <span className="text-xs font-mono font-bold px-2 py-0.5 bg-[#F3F3F7] border border-[#B9BBC6] rounded-[4px]">
                  {unbilledStandaloneOrders.length} unbilled
                </span>
              </div>

              {unbilledStandaloneOrders.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center text-center space-y-2 text-[#60646C]">
                  <CheckCircle2 className="w-10 h-10 text-[#096B1A] stroke-1" aria-hidden="true" />
                  <p className="text-sm font-medium text-[#15191E]">All standalone orders are settled!</p>
                  <p className="text-xs text-[#60646C] max-w-sm">
                    No open tabs for counter guests. Switch to Menu Catalog to take a new snacks & drinks order.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveView('catalog')}
                    className="mt-2 min-h-[44px] px-3 text-xs font-semibold text-[#C44200] underline"
                  >
                    Open Menu Catalog
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {unbilledStandaloneOrders.map((order) => {
                    const statusBadgeVariant: 'emerald' | 'amber' | 'blue' | 'slate' =
                      order.status === 'ready'
                        ? 'emerald'
                        : order.status === 'cooking'
                        ? 'amber'
                        : order.status === 'served'
                        ? 'blue'
                        : 'slate';

                    return (
                      <div
                        key={order.id}
                        className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 flex flex-col justify-between space-y-3 shadow-sm hover:border-[#FF5900] transition-colors"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-sm text-[#000000]">
                                  {order.orderNumber}
                                </span>
                                <Badge variant={statusBadgeVariant} size="sm">
                                  {order.status.toUpperCase()}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-1.5 text-xs text-[#15191E] font-medium mt-1">
                                <User className="w-3.5 h-3.5 text-[#FF5900]" />
                                <span>{order.customerName || 'Walk-in Guest'}</span>
                              </div>
                              {order.customerPhone && (
                                <div className="flex items-center gap-1.5 text-[12px] font-mono tabular-nums text-[#60646C]">
                                  <Phone className="w-3 h-3 text-[#60646C]" aria-hidden="true" />
                                  <span>{order.customerPhone}</span>
                                </div>
                              )}
                            </div>

                            <span className="text-[12px] text-[#60646C] font-mono tabular-nums">
                              {formatDateTime(order.createdAt).split(',')[1]}
                            </span>
                          </div>

                          {/* Items List */}
                          <div className="bg-[#F3F3F7] rounded-[6px] p-2.5 space-y-1 text-xs">
                            {order.items.map((i, idx) => (
                              <div key={idx} className="flex justify-between items-center text-[#15191E]">
                                <span>
                                  <strong className="font-mono text-[#000000]">{i.quantity}x</strong> {i.name}
                                </span>
                                <span className="font-mono tabular-nums text-[#60646C]">
                                  {formatINR(i.price * i.quantity)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Order Subtotal & Settlement Button */}
                        <div className="pt-2 border-t border-[#B9BBC6] flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[12px] text-[#60646C] uppercase font-semibold">Payable</span>
                            <div className="text-base font-mono tabular-nums font-bold text-[#C44200]">
                              {formatINR(order.subtotal)}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setOrderToSettle(order)}
                            className="min-h-[44px] px-3.5 rounded-[6px] bg-[#C44200] hover:bg-[#B84100] active:bg-[#9E3400] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
                          >
                            <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Generate Bill</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Order Cart & Checkout Drawer */}
        <div className={`min-w-0 sticky top-6 ${mobileTab === 'catalog' ? 'hidden lg:block' : 'block'}`}>
          <OrderCart />
        </div>
      </div>

      {/* Mobile Sticky Floating Cart Bar (when viewing catalog on mobile and cart has items) */}
      {mobileTab === 'catalog' && cartItemCount > 0 && (
        <div className="lg:hidden fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] left-3 right-3 z-30">
          <button
            type="button"
            onClick={() => setMobileTab('cart')}
            className="w-full min-h-[48px] bg-[#C44200] hover:bg-[#B84100] active:bg-[#9E3400] text-white rounded-[8px] px-4 flex items-center justify-between shadow-tcn-accent font-medium text-xs sm:text-sm transition-colors"
          >
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>{cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} in cart</span>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <span>{formatINR(cartTotal)}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </div>
          </button>
        </div>
      )}

      {/* Standalone Cafe Bill Settlement Modal */}
      {orderToSettle && (
        <SettleCafeBillModal
          isOpen={!!orderToSettle}
          onClose={() => setOrderToSettle(null)}
          order={orderToSettle}
          onSuccess={() => setOrderToSettle(null)}
        />
      )}

      {/* Final Settled Thermal Invoice Receipt */}
      <InvoiceReceipt
        bill={activeBillModal}
        isOpen={!!activeBillModal}
        onClose={() => setActiveBillModal(null)}
      />
    </div>
  );
};


