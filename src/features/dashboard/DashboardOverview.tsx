/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState } from 'react';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
import { useBilling } from '../../context/BillingContext';
import { useCustomers } from '../../context/CustomerContext';
import { useAuth } from '../../context/AuthContext';
import { TableCard } from '../tables/TableCard';
import { StartSessionDialog } from '../tables/StartSessionDialog';
import { TransferTableModal } from '../tables/TransferTableModal';
import { SettleBillModal } from '../billing/SettleBillModal';
import { InvoiceReceipt } from '../billing/InvoiceReceipt';
import { formatINR, getBillDateString, getLocalDateString } from '../../utils/formatters';
import { CountUpNumber } from '../../components/ui/CountUpNumber';
import { Table } from '../../types/table.types';
import {
  Banknote,
  Clock,
  Coffee,
  Users,
  Play,
  ArrowRight,
  TrendingUp,
  ChevronRight,
  Sliders,
  Calendar,
  CheckCircle2,
  Flame,
  Plus,
  Package,
} from 'lucide-react';
import { ActiveNavTab } from '../../components/layout/SidebarNav';
import { DashboardAnalyticsCharts } from './DashboardAnalyticsCharts';
import { AdminTableUsageTracker } from './AdminTableUsageTracker';
import { ErrorBoundary } from '../../components/ui/ErrorBoundary';

interface DashboardOverviewProps {
  onNavigate: (tab: ActiveNavTab) => void;
}

type DashboardViewMode = 'floor' | 'cloth_care' | 'analytics' | 'all';

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({ onNavigate }) => {
  const { tables, sessions, openNewBookingModal } = useTables();
  const { orders, activeKitchenOrders, lowStockItems, setSelectedTableId, setCartDestination } = useCafe();
  const { bills, activeBillModal, setActiveBillModal } = useBilling();
  const { customers } = useCustomers();
  const { isAdmin } = useAuth();

  const [sessionModalTable, setSessionModalTable] = useState<Table | null>(null);
  const [transferModalTable, setTransferModalTable] = useState<Table | null>(null);
  const [settleModalState, setSettleModalState] = useState<{ table: Table; autoPaused: boolean } | null>(null);
  const [adminRevenueMode, setAdminRevenueMode] = useState<'per_day' | 'overall'>('per_day');
  const [viewMode, setViewMode] = useState<DashboardViewMode>('floor');

  // Live KPI Calculations
  const occupiedTables = tables.filter((t) => t.status === 'occupied' || t.status === 'paused');
  const availableTables = tables.filter((t) => t.status === 'available');

  // Running Tables counts (Pool vs Snooker)
  const poolTables = tables.filter((t) => t.type === 'pool');
  const snookerTables = tables.filter((t) => t.type === 'snooker');
  const runningPoolCount = poolTables.filter((t) => t.status === 'occupied' || t.status === 'paused').length;
  const runningSnookerCount = snookerTables.filter((t) => t.status === 'occupied' || t.status === 'paused').length;
  const totalPoolCount = poolTables.length || 3;
  const totalSnookerCount = snookerTables.length || 3;

  const todayStr = getLocalDateString();
  const todayBills = bills.filter((b) => getBillDateString(b) === todayStr && !b.isDeleted && b.status !== 'voided');
  const todayRevenue = todayBills.reduce((sum, b) => sum + b.finalTotal, 0);

  const overallBills = bills.filter((b) => !b.isDeleted && b.status !== 'voided');
  const overallRevenue = overallBills.reduce((sum, b) => sum + b.finalTotal, 0);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header & Quick Shift Summary */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-[0px_2px_8px_rgba(0,0,0,0.06)]">
        <div className="min-w-0">
          <h1 className="text-[20px] sm:text-[24px] font-medium text-[#000000] tracking-[-0.02em] leading-[1.2]">
            Floor Command & Live Operations
          </h1>
          <p className="text-[13px] text-[#60646C] mt-1 max-w-xl">
            Real-time billiard timers, kitchen ticket sync, and table folios.
          </p>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onNavigate('bookings');
              openNewBookingModal();
            }}
            className="min-h-[44px] px-4 rounded-[6px] bg-[#C44200] hover:bg-[#B84100] active:bg-[#9E3400] text-white text-[13px] font-medium transition-colors flex items-center gap-1.5 border border-[#42578A]/15 shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> New Booking
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('floor');
              onNavigate('tables');
            }}
            className="min-h-[44px] px-3.5 rounded-[6px] bg-[#FFFFFF] hover:bg-[#F3F3F7] text-[#15191E] border border-[#B9BBC6] text-[13px] font-normal transition-colors flex items-center gap-1.5 shrink-0"
          >
            <Play className="w-3.5 h-3.5 text-[#0052CC]" aria-hidden="true" /> Manage Floor
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('table-studio')}
              className="min-h-[44px] px-3.5 rounded-[6px] bg-[#FFFFFF] hover:bg-[#F3F3F7] text-[#15191E] border border-[#B9BBC6] text-[13px] font-normal transition-colors flex items-center gap-1.5 shrink-0"
            >
              <Sliders className="w-3.5 h-3.5 text-[#0052CC]" aria-hidden="true" /> Table Studio
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSelectedTableId('');
              setCartDestination('counter');
              onNavigate('cafe');
            }}
            className="min-h-[44px] px-3.5 rounded-[6px] bg-[#FFFFFF] hover:bg-[#F3F3F7] text-[#15191E] border border-[#B9BBC6] text-[13px] font-normal transition-colors flex items-center gap-1.5 shrink-0"
            title="Order snacks & drinks separately for walk-in customer"
          >
            <Coffee className="w-3.5 h-3.5 text-[#875200]" aria-hidden="true" /> Café Bill
          </button>
        </div>
      </div>

      {/* Low Stock Operational Alert (Visible to Admin & Staff) */}
      {lowStockItems.length > 0 && (
        <div className="bg-[#FFF8E6] border border-[#FFA500]/50 rounded-[8px] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex items-center gap-2 text-[#875200] font-semibold">
            <Package className="w-4 h-4 text-[#C44200] shrink-0" aria-hidden="true" />
            <span>
              Low / Out of Stock Alert ({lowStockItems.length} item{lowStockItems.length > 1 ? 's' : ''}):{' '}
              {lowStockItems
                .slice(0, 4)
                .map((m) => `${m.name} (${m.currentStock ?? 0})`)
                .join(', ')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="min-h-[44px] px-3 rounded-[6px] bg-[#FFFFFF] border border-[#FFA500]/50 text-[#C44200] font-semibold hover:bg-[#FFF4ED] whitespace-nowrap"
          >
            View Stock →
          </button>
        </div>
      )}

      {/* Live Running Tables Status Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 tcn-stagger">
        {/* Pool Running */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-4 bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] shadow-[0px_2px_10px_rgba(21,25,30,0.06)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#FFF4ED] text-[#C44200] flex items-center justify-center font-medium text-sm border border-[#FF5900]/30 shrink-0">
              P
            </div>
            <div>
              <h3 className="text-[14px] font-medium text-[#15191E]">Pool Tables</h3>
              <div className="text-[12px] text-[#60646C] tabular-nums">
                {totalPoolCount - runningPoolCount} of {totalPoolCount} tables vacant
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-mono tabular-nums font-medium bg-[#FFF4ED] text-[#C44200] border border-[#FF5900]/30 whitespace-nowrap">
            <span className={`w-2 h-2 rounded-full ${runningPoolCount > 0 ? 'bg-[#FF5900]' : 'bg-[#B9BBC6]'}`} aria-hidden="true" />
            {runningPoolCount} / {totalPoolCount} active
          </span>
        </div>

        {/* Snooker Running */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-4 bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] shadow-[0px_2px_10px_rgba(21,25,30,0.06)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#D5E8FB] text-[#0052CC] flex items-center justify-center font-medium text-sm border border-[#006EF5]/30 shrink-0">
              S
            </div>
            <div>
              <h3 className="text-[14px] font-medium text-[#15191E]">Snooker Tables</h3>
              <div className="text-[12px] text-[#60646C] tabular-nums">
                {totalSnookerCount - runningSnookerCount} of {totalSnookerCount} tables vacant
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-mono tabular-nums font-medium bg-[#D5E8FB] text-[#0052CC] border border-[#006EF5]/30 whitespace-nowrap">
            <span className={`w-2 h-2 rounded-full ${runningSnookerCount > 0 ? 'bg-[#006EF5]' : 'bg-[#B9BBC6]'}`} aria-hidden="true" />
            {runningSnookerCount} / {totalSnookerCount} active
          </span>
        </div>
      </div>

      {/* 4 Primary Operational Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tcn-stagger">
        {/* KPI 1 */}
        {isAdmin ? (
          <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] p-4 space-y-2 shadow-[0px_2px_10px_rgba(21,25,30,0.06)] flex flex-col justify-between text-[13px]">
            <div>
              <div className="flex items-center justify-between text-[#60646C]">
                <span className="text-[12px] font-medium text-[#60646C]">
                  {adminRevenueMode === 'per_day' ? "Today's Revenue" : 'Overall Revenue'}
                </span>
                <div className="w-7 h-7 rounded-[6px] bg-[#D1F4D2] text-[#096B1A] flex items-center justify-center border border-[#096B1A]/20">
                  <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              </div>

              {/* Segmented Mode Switcher */}
              <div className="mt-2 inline-flex p-0.5 bg-[#F3F3F7] border border-[#B9BBC6] rounded-[8px] text-[12px]">
                <button
                  type="button"
                  onClick={() => setAdminRevenueMode('per_day')}
                  className={`min-h-[44px] px-3 py-1.5 rounded-[6px] whitespace-nowrap transition-colors ${
                    adminRevenueMode === 'per_day'
                      ? 'bg-[#FFFFFF] text-[#C44200] font-medium'
                      : 'text-[#60646C] hover:text-[#000000]'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setAdminRevenueMode('overall')}
                  className={`min-h-[44px] px-3 py-1.5 rounded-[6px] whitespace-nowrap transition-colors ${
                    adminRevenueMode === 'overall'
                      ? 'bg-[#FFFFFF] text-[#C44200] font-medium'
                      : 'text-[#60646C] hover:text-[#000000]'
                  }`}
                >
                  Overall
                </button>
              </div>

              <div className="text-2xl font-mono tabular-nums slashed-zero font-medium text-[#000000] mt-2 tracking-[-0.02em]">
                <CountUpNumber
                  value={adminRevenueMode === 'per_day' ? todayRevenue : overallRevenue}
                  formatter={formatINR}
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#F3F3F7] flex items-center justify-between text-[12px]">
              <div className="text-[#096B1A] font-medium flex items-center gap-1 tabular-nums">
                <TrendingUp className="w-3 h-3" aria-hidden="true" />
                {adminRevenueMode === 'per_day'
                  ? `${todayBills.length} bills today`
                  : `${overallBills.length} total bills`}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="min-h-[44px] px-2 text-[12px] font-medium text-[#0052CC] hover:underline whitespace-nowrap flex items-center"
              >
                Reports →
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] p-4 space-y-2 shadow-[0px_2px_10px_rgba(21,25,30,0.06)] text-[13px]">
            <div className="flex items-center justify-between text-[#60646C]">
              <span className="text-[12px] font-medium">Vacant Tables</span>
              <div className="w-8 h-8 rounded-[8px] bg-[#D1F4D2] text-[#096B1A] flex items-center justify-center border border-[#096B1A]/20">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
            <div className="text-2xl font-mono tabular-nums slashed-zero font-medium text-[#000000] tracking-[-0.02em]">
              <CountUpNumber value={availableTables.length} /> / {tables.length}
            </div>
            <div className="text-[12px] text-[#096B1A] font-medium">
              Ready for immediate game
            </div>
          </div>
        )}

        {/* KPI 2 */}
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] p-4 space-y-2 shadow-[0px_2px_10px_rgba(21,25,30,0.06)] text-[13px]">
          <div className="flex items-center justify-between text-[#60646C]">
            <span className="text-[12px] font-medium">Occupied Tables</span>
            <div className="w-8 h-8 rounded-[8px] bg-[#FFA500]/15 text-[#C44200] flex items-center justify-center border border-[#FFA500]/30">
              <Clock className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="text-2xl font-mono tabular-nums slashed-zero font-medium text-[#C44200] tracking-[-0.02em]">
            <CountUpNumber value={occupiedTables.length} /> / {tables.length}
          </div>
          <div className="text-[12px] text-[#60646C] tabular-nums">
            {availableTables.length} tables vacant
          </div>
        </div>

        {/* KPI 3 */}
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] p-4 space-y-2 shadow-[0px_2px_10px_rgba(21,25,30,0.06)] text-[13px]">
          <div className="flex items-center justify-between text-[#60646C]">
            <span className="text-[12px] font-medium">Pending KOTs</span>
            <div className="w-8 h-8 rounded-[8px] bg-[#D5E8FB] text-[#0052CC] flex items-center justify-center border border-[#006EF5]/20">
              <Coffee className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="text-2xl font-mono tabular-nums slashed-zero font-medium text-[#000000] tracking-[-0.02em]">
            <CountUpNumber value={activeKitchenOrders.length} />
          </div>
          <div className="text-[12px] text-[#0052CC] font-medium flex items-center justify-between">
            <span>In preparation</span>
            {activeKitchenOrders.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('kitchen')}
                className="min-h-[44px] px-2 hover:underline flex items-center text-[12px] font-medium text-[#0052CC] whitespace-nowrap"
              >
                View KOT <ChevronRight className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* KPI 4 */}
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] p-4 space-y-2 shadow-[0px_2px_10px_rgba(21,25,30,0.06)] text-[13px]">
          <div className="flex items-center justify-between text-[#60646C]">
            <span className="text-[12px] font-medium">Club Members</span>
            <div className="w-8 h-8 rounded-[8px] bg-[#E6E2FF] text-[#3C16D5] flex items-center justify-center border border-[#3C16D5]/20">
              <Users className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="text-2xl font-mono tabular-nums slashed-zero font-medium text-[#000000] tracking-[-0.02em]">
            <CountUpNumber value={customers.length} />
          </div>
          <div className="text-[12px] text-[#60646C] tabular-nums">
            {customers.filter((c) => c.tier !== 'standard').length} VIP members
          </div>
        </div>
      </div>

      {/* View Mode Switcher (Responsive wrapping on mobile) */}
      {isAdmin && (
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[10px] p-2 sm:p-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2 shadow-[0px_2px_8px_rgba(21,25,30,0.05)]">
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setViewMode('floor')}
              className={`min-h-[44px] px-3 py-1.5 rounded-[8px] text-[12px] whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                viewMode === 'floor'
                  ? 'bg-[#C44200] text-white font-medium shadow-[0px_2px_8px_rgba(255,89,0,0.20)]'
                  : 'bg-[#F3F3F7] text-[#60646C] hover:text-[#000000]'
              }`}
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Floor &amp; Live Boards</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('cloth_care')}
              className={`min-h-[44px] px-3 py-1.5 rounded-[8px] text-[12px] whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                viewMode === 'cloth_care'
                  ? 'bg-[#C44200] text-white font-medium shadow-[0px_2px_8px_rgba(255,89,0,0.20)]'
                  : 'bg-[#F3F3F7] text-[#60646C] hover:text-[#000000]'
              }`}
            >
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Table Hours &amp; Ironing</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('analytics')}
              className={`min-h-[44px] px-3 py-1.5 rounded-[8px] text-[12px] whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                viewMode === 'analytics'
                  ? 'bg-[#0052CC] text-white font-medium'
                  : 'bg-[#F3F3F7] text-[#60646C] hover:text-[#000000]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Analytics</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`min-h-[44px] px-3 py-1.5 rounded-[6px] text-[12px] whitespace-nowrap transition-colors ${
                viewMode === 'all'
                  ? 'bg-[#15191E] text-white font-medium'
                  : 'bg-[#F3F3F7] text-[#60646C] hover:text-[#000000]'
              }`}
            >
              All Views
            </button>
          </div>

          <div className="text-[12px] text-[#60646C] pr-2 hidden lg:flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#0D9926]" aria-hidden="true" />
            <span>{tables.length} tables active</span>
          </div>
        </div>
      )}

      {/* Admin Table Usage & Daily Cloth Ironing Tracker (All 6 Tables) */}
      {isAdmin && (viewMode === 'cloth_care' || viewMode === 'all') && (
        <ErrorBoundary fallbackTitle="Table Usage & Ironing Tracker">
          <AdminTableUsageTracker />
        </ErrorBoundary>
      )}

      {/* Admin Analytics Recharts Section (Performance Graphs) */}
      {isAdmin && (viewMode === 'analytics' || viewMode === 'all') && (
        <ErrorBoundary fallbackTitle="Analytics Charts">
          <DashboardAnalyticsCharts
            bills={bills}
            sessions={sessions}
            orders={orders}
          />
        </ErrorBoundary>
      )}

      {/* Active Floor Plan Real-Time Grid */}
      {(viewMode === 'floor' || viewMode === 'all' || !isAdmin) && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-[16px] font-medium text-[#000000]">
                Active Playing Floor
              </h3>
              <span className="text-[12px] font-mono text-[#60646C]">
                ({tables.length} Pool & Snooker Boards)
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('tables')}
              className="min-h-[44px] px-2 text-[14px] font-medium text-[#0052CC] hover:underline flex items-center gap-1 transition-colors"
            >
              Full Floor View <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {tables.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] p-10 text-center space-y-3 shadow-[0px_2px_8px_rgba(0,0,0,0.06)]">
              <p className="text-sm font-medium text-[#15191E]">No playing tables configured yet.</p>
              <p className="text-xs text-[#60646C] max-w-md mx-auto">
                {isAdmin
                  ? 'Add Snooker or Pool tables in Table Studio to start live session clocks and billing.'
                  : 'Ask your Club Administrator to configure tables in Table Studio.'}
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('table-studio')}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-[8px] bg-[#C44200] hover:bg-[#B84100] text-white text-xs font-medium transition-colors"
                >
                  <Sliders className="w-4 h-4" aria-hidden="true" />
                  <span>Open Table Studio</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
              {tables.map((table) => (
                <TableCard
                  key={table.id}
                  table={table}
                  onStartSession={(tbl) => setSessionModalTable(tbl)}
                  onTransfer={(tbl) => setTransferModalTable(tbl)}
                  onAddCafeOrder={() => onNavigate('cafe')}
                  onSettleBill={(tbl, wasPaused) => setSettleModalState({ table: tbl, autoPaused: Boolean(wasPaused) })}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Quick Executive Bottom Action Bar */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-[0px_2px_8px_rgba(0,0,0,0.04)]">
        <div className="flex items-center gap-2 text-[13px] text-[#60646C]">
          <span className="w-2 h-2 rounded-full bg-[#0D9926] shrink-0" aria-hidden="true" />
          <span>{tables.length} tables active · {occupiedTables.length} playing · {activeKitchenOrders.length} kitchen tickets</span>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-[6px] bg-[#FFFFFF] hover:bg-[#F3F3F7] text-[#15191E] border border-[#B9BBC6] text-[12px] font-medium transition-colors flex items-center justify-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5 text-[#0052CC]" aria-hidden="true" />
            <span>View Bookings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('bookings');
              openNewBookingModal();
            }}
            className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-[6px] bg-[#C44200] hover:bg-[#B84100] active:bg-[#9E3400] text-white text-[12px] font-medium transition-colors flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Booking</span>
          </button>
        </div>
      </div>

      {/* Dialogs */}
      <StartSessionDialog
        table={sessionModalTable}
        isOpen={!!sessionModalTable}
        onClose={() => setSessionModalTable(null)}
      />

      <TransferTableModal
        sourceTable={transferModalTable}
        isOpen={!!transferModalTable}
        onClose={() => setTransferModalTable(null)}
      />

      <SettleBillModal
        table={settleModalState?.table || null}
        isOpen={!!settleModalState}
        autoPausedForPreview={Boolean(settleModalState?.autoPaused)}
        onClose={() => setSettleModalState(null)}
      />

      <InvoiceReceipt
        bill={activeBillModal}
        isOpen={!!activeBillModal}
        onClose={() => setActiveBillModal(null)}
      />
    </div>
  );
};
