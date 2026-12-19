/* Brex Design System – High Contrast, Geometric Inter, Action Orange (#FF5900), Solid Surfaces */

import React, { useState, useMemo, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  PieChart,
  Pie,
} from 'recharts';
import { useBilling } from '../../context/BillingContext';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  formatINR,
  getBillDateString,
  getLocalDateString,
  formatFriendlyDate,
} from '../../utils/formatters';
import {
  accumulatePaymentChannels,
  accumulateSourceBreakdown,
  resolveBillTableType,
} from '../../utils/tableType';
import {
  exportRevenueReportToCSV,
  exportRevenueReportToPDF,
} from '../../utils/exportReports';
import { CountUpNumber } from '../../components/ui/CountUpNumber';
import {
  CreditCard,
  Banknote,
  QrCode,
  Wallet,
  Printer,
  ShieldCheck,
  Calendar,
  Coffee,
  Clock,
  Layers,
  Search,
  Download,
  Calculator,
  TrendingUp,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Bill } from '../../types/billing.types';

type DatePreset = 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom';

interface DailyRevenueRecord {
  dateStr: string;
  isToday: boolean;
  totalGross: number;
  collectedTotal: number;
  pendingTotal: number;
  tableRevenue: number;
  cafeRevenue: number;
  poolRevenue: number;
  snookerRevenue: number;
  discounts: number;
  billCount: number;
  cashTotal: number;
  upiTotal: number;
  cardTotal: number;
  walletTotal: number;
  bills: Bill[];
}

function getDateBounds(preset: DatePreset, customStart: string, customEnd: string): {
  startStr: string;
  endStr: string;
  label: string;
} {
  const now = new Date();
  const todayStr = getLocalDateString(now);

  if (preset === 'today') {
    return { startStr: todayStr, endStr: todayStr, label: 'Today' };
  }
  if (preset === 'yesterday') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const yStr = getLocalDateString(y);
    return { startStr: yStr, endStr: yStr, label: 'Yesterday' };
  }
  if (preset === 'week') {
    const w = new Date(now);
    const day = w.getDay();
    const diffToMon = day === 0 ? 6 : day - 1;
    w.setDate(w.getDate() - diffToMon);
    return { startStr: getLocalDateString(w), endStr: todayStr, label: 'This Week' };
  }
  if (preset === 'month') {
    const m = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startStr: getLocalDateString(m), endStr: todayStr, label: 'This Month' };
  }
  if (preset === 'custom') {
    const start = customStart || todayStr;
    const end = customEnd || todayStr;
    return {
      startStr: start <= end ? start : end,
      endStr: start <= end ? end : start,
      label: `${formatFriendlyDate(start)} – ${formatFriendlyDate(end)}`,
    };
  }
  return { startStr: '', endStr: '', label: 'All Time' };
}

export const RevenueReports: React.FC = () => {
  const {
    bills,
    hasMoreBills,
    totalCloudBillsCount,
    isLoadingMoreBills,
    loadOlderBills,
    ensureBillsLoadedThrough,
  } = useBilling();
  const { tables } = useTables();
  const { menu, stockMovements } = useCafe();
  const { currentUser, isAdmin } = useAuth();
  const { success, warning } = useToast();

  const todayStr = getLocalDateString();
  const [preset, setPreset] = useState<DatePreset>('today');
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return getLocalDateString(d);
  });
  const [customEnd, setCustomEnd] = useState<string>(todayStr);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDayDetail, setSelectedDayDetail] = useState<string | null>(null);
  const [actualCashCounted, setActualCashCounted] = useState<string>('');
  const [isChartsReady, setIsChartsReady] = useState(false);

  useEffect(() => {
    setIsChartsReady(true);
  }, []);

  if (!isAdmin) {
    return (
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-8 text-center max-w-md mx-auto my-8 space-y-3">
        <Lock className="w-8 h-8 text-[#CF1322] mx-auto" aria-hidden="true" />
        <h3 className="text-base font-semibold text-[#15191E]">Admin Authorization Required</h3>
        <p className="text-xs text-[#60646C]">
          Revenue reports and profit insights are restricted to Club Administrators.
        </p>
      </div>
    );
  }

  const bounds = useMemo(
    () => getDateBounds(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  // Automatically fetch older cloud pages when user views broader ranges past initial 1000-bill page
  useEffect(() => {
    if (!isAdmin || !hasMoreBills) return;
    if (preset === 'all' || preset === 'month' || preset === 'custom' || preset === 'week') {
      void ensureBillsLoadedThrough(bounds.startStr);
    }
  }, [isAdmin, hasMoreBills, preset, bounds.startStr, ensureBillsLoadedThrough]);

  // Filter active bills inside chosen range
  const rangeBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bills.filter((b) => {
      if (b.isDeleted || b.status === 'voided') return false;
      const d = getBillDateString(b);
      if (bounds.startStr && d < bounds.startStr) return false;
      if (bounds.endStr && d > bounds.endStr) return false;
      if (!q) return true;
      return (
        b.invoiceNumber.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        (b.tableName || '').toLowerCase().includes(q)
      );
    });
  }, [bills, bounds.startStr, bounds.endStr, searchQuery]);

  const channels = useMemo(() => accumulatePaymentChannels(rangeBills), [rangeBills]);
  const sources = useMemo(() => accumulateSourceBreakdown(rangeBills, tables), [rangeBills, tables]);

  // Payment bar chart series
  const paymentChartData = useMemo(
    () => [
      { name: 'UPI / QR', amount: channels.upiTotal, color: '#0D9926' },
      { name: 'Cash', amount: channels.cashTotal, color: '#FF5900' },
      { name: 'Card POS', amount: channels.cardTotal, color: '#006EF5' },
      { name: 'Wallet', amount: channels.walletTotal, color: '#3C16D5' },
      { name: 'Credit Due', amount: channels.pendingTotal, color: '#FFA500' },
    ],
    [channels]
  );

  // Game Type & Source donut data
  const sourceChartData = useMemo(
    () =>
      [
        { name: 'Pool Tables', value: sources.poolTotalRevenue, color: '#FF5900' },
        { name: 'Snooker Tables', value: sources.snookerTotalRevenue, color: '#006EF5' },
        { name: 'Standalone Café', value: sources.standaloneCafeRevenue, color: '#096B1A' },
      ].filter((d) => d.value > 0),
    [sources]
  );

  // Top Selling Café Items & Margin Insights + Wastage/Purchases in range
  const cafeInsights = useMemo(() => {
    const itemStats = new Map<
      string,
      { name: string; qty: number; revenue: number; estimatedCost: number }
    >();
    const menuByName = new Map(menu.map((m) => [m.name.trim().toLowerCase(), m]));

    for (const b of rangeBills) {
      for (const li of b.items || []) {
        if (li.type !== 'cafe_item') continue;
        const key = li.title.trim().toLowerCase();
        const menuMatch = menuByName.get(key);
        const unitCost = menuMatch?.costPrice ?? 0;
        const prev = itemStats.get(key) || {
          name: li.title.trim(),
          qty: 0,
          revenue: 0,
          estimatedCost: 0,
        };
        prev.qty += li.quantity;
        prev.revenue += li.totalPrice;
        prev.estimatedCost += li.quantity * unitCost;
        itemStats.set(key, prev);
      }
    }

    const sortedItems = Array.from(itemStats.values()).sort((a, b) => b.revenue - a.revenue);

    let restockSpend = 0;
    let wastageLoss = 0;
    for (const mov of stockMovements) {
      if (bounds.startStr && mov.movementDate < bounds.startStr) continue;
      if (bounds.endStr && mov.movementDate > bounds.endStr) continue;
      const item = menu.find((m) => m.id === mov.menuItemId);
      const unitCost = mov.unitCost ?? item?.costPrice ?? 0;
      if (mov.movementType === 'restock') {
        restockSpend += mov.totalCost ?? Math.abs(mov.qtyDelta) * unitCost;
      } else if (
        mov.movementType === 'adjustment_wastage' ||
        mov.movementType === 'adjustment_damage'
      ) {
        wastageLoss += Math.abs(mov.qtyDelta) * unitCost;
      }
    }

    return {
      topItems: sortedItems.slice(0, 5),
      restockSpend,
      wastageLoss,
    };
  }, [rangeBills, menu, stockMovements, bounds.startStr, bounds.endStr]);

  // Day-by-Day grouped breakdown inside range
  const dailyRecords = useMemo<DailyRevenueRecord[]>(() => {
    const groups = new Map<string, Bill[]>();
    for (const b of rangeBills) {
      const dateStr = getBillDateString(b);
      if (!dateStr) continue;
      const list = groups.get(dateStr) || [];
      list.push(b);
      groups.set(dateStr, list);
    }

    return Array.from(groups.entries())
      .map(([dateStr, dayBills]) => {
        const ch = accumulatePaymentChannels(dayBills);
        const src = accumulateSourceBreakdown(dayBills, tables);
        return {
          dateStr,
          isToday: dateStr === todayStr,
          totalGross: src.grossTotal,
          collectedTotal: ch.collectedTotal,
          pendingTotal: ch.pendingTotal,
          tableRevenue: src.tableTimeRevenue,
          cafeRevenue: src.cafeRevenue,
          poolRevenue: src.poolTotalRevenue,
          snookerRevenue: src.snookerTotalRevenue,
          discounts: src.discountsTotal,
          billCount: dayBills.length,
          cashTotal: ch.cashTotal,
          upiTotal: ch.upiTotal,
          cardTotal: ch.cardTotal,
          walletTotal: ch.walletTotal,
          bills: [...dayBills].sort(
            (a, b) =>
              new Date(b.settledAt || b.createdAt).getTime() -
              new Date(a.settledAt || a.createdAt).getTime()
          ),
        };
      })
      .sort((a, b) => b.dateStr.localeCompare(a.dateStr));
  }, [rangeBills, tables, todayStr]);

  const parsedActualCash =
    actualCashCounted.trim() !== '' && Number.isFinite(Number(actualCashCounted))
      ? Number(actualCashCounted)
      : null;
  const cashVariance =
    parsedActualCash !== null ? Math.round((parsedActualCash - channels.cashTotal) * 100) / 100 : null;

  const pct = (part: number, whole: number) =>
    whole > 0 ? `${Math.round((part / whole) * 100)}%` : '0%';

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#000000] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#C44200]" aria-hidden="true" />
            Revenue &amp; Shift Reconciliation
          </h2>
          <p className="text-[12px] sm:text-[13px] text-[#60646C] mt-0.5">
            Split-aware payment modes, Pool vs Snooker breakdown, Credit receivables &amp; Cash reconciliation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            onClick={() => {
              exportRevenueReportToCSV({
                rangeLabel: bounds.label,
                bills: rangeBills,
                channels,
                sources,
              });
              success(`Exported CSV report for ${bounds.label}.`, 'CSV Downloaded');
            }}
            icon={<Download className="w-4 h-4 text-[#096B1A]" aria-hidden="true" />}
          >
            Export CSV
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              const res = exportRevenueReportToPDF({
                rangeLabel: bounds.label,
                bills: rangeBills,
                channels,
                sources,
                auditorName: currentUser?.name || 'Administrator',
              });
              if (!res.ok) {
                warning(res.error || 'Could not open PDF print preview.', 'Print Blocked');
              }
            }}
            icon={<Printer className="w-4 h-4" aria-hidden="true" />}
          >
            Print / PDF Report
          </Button>
        </div>
      </div>

      {/* Date Range Preset Pills + Search */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 space-y-3 shadow-[0px_2px_8px_rgba(0,0,0,0.05)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                { id: 'all', label: 'Overall' },
                { id: 'custom', label: 'Custom Range' },
              ] as { id: DatePreset; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`min-h-[44px] px-3.5 rounded-[6px] text-[12px] font-medium border transition-colors ${
                  preset === opt.id
                    ? 'bg-[#C44200] text-white border-[#C44200]'
                    : 'bg-[#F3F3F7] text-[#15191E] border-[#B9BBC6] hover:bg-[#FFFFFF]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-[#60646C] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter invoice, customer, table..."
              aria-label="Filter revenue records"
              className="tcn-input pl-9"
            />
          </div>
        </div>

        {(hasMoreBills || isLoadingMoreBills) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#B9BBC6] text-xs">
            <span className="text-[#60646C]">
              {isLoadingMoreBills
                ? 'Loading older bills from cloud history...'
                : `Loaded newest ${bills.length}${totalCloudBillsCount ? ` of ${totalCloudBillsCount}` : '+'} bills from cloud.`}
            </span>
            {hasMoreBills && !isLoadingMoreBills && (
              <button
                type="button"
                onClick={() => void loadOlderBills()}
                className="min-h-[36px] px-3 rounded-[6px] border border-[#B9BBC6] bg-[#F3F3F7] hover:bg-[#FFFFFF] text-[#15191E] font-medium"
              >
                Load Older History
              </button>
            )}
          </div>
        )}

        {preset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#B9BBC6]">
            <div>
              <label htmlFor="rev-start-date" className="block text-[11px] font-semibold text-[#60646C] uppercase mb-1">
                From Date
              </label>
              <input
                id="rev-start-date"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="tcn-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="rev-end-date" className="block text-[11px] font-semibold text-[#60646C] uppercase mb-1">
                To Date
              </label>
              <input
                id="rev-end-date"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="tcn-input font-mono"
              />
            </div>
          </div>
        )}
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 shadow-[0px_2px_8px_rgba(0,0,0,0.05)]">
          <div className="text-[12px] text-[#60646C] font-medium">Collected Revenue ({bounds.label})</div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#096B1A] mt-1">
            <CountUpNumber value={channels.collectedTotal} formatter={formatINR} />
          </div>
          <div className="text-[11px] text-[#60646C] mt-1 tabular-nums">
            Gross billed: {formatINR(sources.grossTotal)} · {rangeBills.length} bills
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 shadow-[0px_2px_8px_rgba(0,0,0,0.05)]">
          <div className="text-[12px] text-[#60646C] font-medium flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#875200]" aria-hidden="true" />
            <span>Pending / Credit Due</span>
          </div>
          <div className={`text-2xl font-mono tabular-nums font-bold mt-1 ${channels.pendingTotal > 0 ? 'text-[#CF1322]' : 'text-[#15191E]'}`}>
            {formatINR(channels.pendingTotal)}
          </div>
          <div className="text-[11px] text-[#60646C] mt-1">
            Collect in Billing Ledger once paid
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 shadow-[0px_2px_8px_rgba(0,0,0,0.05)]">
          <div className="text-[12px] text-[#60646C] font-medium flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-[#C44200]" aria-hidden="true" />
            <span>Pool vs Snooker</span>
          </div>
          <div className="mt-1 space-y-0.5 text-[13px] font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#C44200] font-semibold">Pool ({sources.poolBillCount})</span>
              <span className="font-bold text-[#15191E]">{formatINR(sources.poolTotalRevenue)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#0052CC] font-semibold">Snooker ({sources.snookerBillCount})</span>
              <span className="font-bold text-[#15191E]">{formatINR(sources.snookerTotalRevenue)}</span>
            </div>
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 shadow-[0px_2px_8px_rgba(0,0,0,0.05)]">
          <div className="text-[12px] text-[#60646C] font-medium flex items-center gap-1">
            <Coffee className="w-3.5 h-3.5 text-[#096B1A]" aria-hidden="true" />
            <span>Table Time vs Café</span>
          </div>
          <div className="mt-1 space-y-0.5 text-[13px] font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#60646C]">Table Time</span>
              <span className="font-bold text-[#15191E]">{formatINR(sources.tableTimeRevenue)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#60646C]">Café Sales</span>
              <span className="font-bold text-[#096B1A]">{formatINR(sources.cafeRevenue)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Payment Channel Cards (Split-Aware) */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold text-[#15191E]">
          {preset === 'all'
            ? 'All-Time Payment Channels Settlement'
            : `Payment Channels Settlement (${bounds.label})`}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          {
            label: 'Cash Drawer',
            val: channels.cashTotal,
            icon: Banknote,
            color: 'text-[#C44200]',
            bg: 'bg-[#FFF4ED]',
          },
          {
            label: 'UPI / QR',
            val: channels.upiTotal,
            icon: QrCode,
            color: 'text-[#096B1A]',
            bg: 'bg-[#D1F4D2]/60',
          },
          {
            label: 'Card POS',
            val: channels.cardTotal,
            icon: CreditCard,
            color: 'text-[#0052CC]',
            bg: 'bg-[#D5E8FB]/60',
          },
          {
            label: 'Member Wallet',
            val: channels.walletTotal,
            icon: Wallet,
            color: 'text-[#3C16D5]',
            bg: 'bg-[#E6E2FF]/60',
          },
          {
            label: 'Pending / Credit',
            val: channels.pendingTotal,
            icon: Clock,
            color: 'text-[#875200]',
            bg: 'bg-[#FFF8E6]',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-3.5 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[12px] text-[#60646C]">
                <span className="font-medium truncate">{card.label}</span>
                <span className={`w-7 h-7 rounded-[6px] flex items-center justify-center ${card.bg} ${card.color}`}>
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>
              <div className="text-lg font-mono tabular-nums font-bold text-[#15191E]">
                {formatINR(card.val)}
              </div>
              <div className="text-[11px] font-mono text-[#60646C]">
                {pct(card.val, sources.grossTotal)} of gross
              </div>
            </div>
          );
        })}
        </div>
      </div>

      {/* Interactive Recharts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#15191E]">Revenue by Payment Mode (Split-Aware)</h3>
            {channels.splitBillCount > 0 && (
              <span className="text-[11px] font-mono bg-[#F3F3F7] px-2 py-0.5 rounded-[4px] border border-[#B9BBC6] text-[#60646C]">
                {channels.splitBillCount} split bills allocated
              </span>
            )}
          </div>
          <div className="h-56 w-full">
            {isChartsReady && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#60646C' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#60646C' }} />
                  <Tooltip
                    formatter={(value: number) => [formatINR(value), 'Amount']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #B9BBC6',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                    {paymentChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#15191E]">Pool vs Snooker vs Standalone Café</h3>
          {sourceChartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[#60646C]">
              No revenue recorded in selected period.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="h-52 w-full">
                {isChartsReady && (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={sourceChartData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={45}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {sourceChartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: number) => formatINR(val)} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="space-y-2.5 text-xs">
                {sourceChartData.map((row) => (
                  <div key={row.name} className="flex items-center justify-between gap-2 bg-[#F3F3F7] p-2.5 rounded-[6px]">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: row.color }} />
                      <span className="font-medium text-[#15191E]">{row.name}</span>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-[#15191E]">{formatINR(row.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Operational Insights Row: End-of-Day Cash Drawer + Café Profit/Wastage */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Cash Reconciliation */}
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#15191E] flex items-center gap-1.5">
              <Calculator className="w-4 h-4 text-[#C44200]" aria-hidden="true" />
              End-of-Day Cash Drawer Check
            </h3>
            <span className="text-[11px] font-mono text-[#60646C]">{bounds.label}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-[#F3F3F7] p-3 rounded-[6px]">
              <span className="text-[#60646C] block">Expected System Cash</span>
              <span className="text-lg font-mono tabular-nums font-bold text-[#15191E]">
                {formatINR(channels.cashTotal)}
              </span>
            </div>

            <div>
              <label htmlFor="eod-cash-counted" className="block text-[11px] font-semibold text-[#60646C] uppercase mb-1">
                Physical Cash Counted (₹)
              </label>
              <input
                id="eod-cash-counted"
                type="number"
                min="0"
                step="any"
                value={actualCashCounted}
                onChange={(e) => setActualCashCounted(e.target.value)}
                placeholder="Enter drawer total"
                className="tcn-input font-mono tabular-nums font-bold"
              />
            </div>
          </div>

          {cashVariance !== null && (
            <div
              className={`p-3 rounded-[6px] text-xs font-semibold flex items-center justify-between border ${
                Math.abs(cashVariance) < 1
                  ? 'bg-[#D1F4D2] text-[#096B1A] border-[#096B1A]/30'
                  : cashVariance > 0
                  ? 'bg-[#D5E8FB] text-[#0052CC] border-[#006EF5]/30'
                  : 'bg-[#FFF1F0] text-[#CF1322] border-[#CF1322]/30'
              }`}
            >
              <span>
                {Math.abs(cashVariance) < 1
                  ? 'Cash Drawer Balanced Exactly'
                  : cashVariance > 0
                  ? 'Cash Excess in Drawer'
                  : 'Cash Shortage Detected'}
              </span>
              <span className="font-mono tabular-nums">
                {cashVariance >= 0 ? `+${formatINR(cashVariance)}` : formatINR(cashVariance)}
              </span>
            </div>
          )}
        </div>

        {/* Café Top Items, Purchase Spend & Wastage Cost */}
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#15191E] flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-[#096B1A]" aria-hidden="true" />
              Café Sales, Cost &amp; Wastage
            </h3>
            <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
              <span className="text-[#096B1A]">Purchases: {formatINR(Math.round(cafeInsights.restockSpend))}</span>
              {cafeInsights.wastageLoss > 0 && (
                <span className="text-[#CF1322] flex items-center gap-0.5">
                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                  Loss: {formatINR(Math.round(cafeInsights.wastageLoss))}
                </span>
              )}
            </div>
          </div>

          {cafeInsights.topItems.length === 0 ? (
            <p className="text-xs text-[#60646C] py-4">No itemized café sales recorded in this range.</p>
          ) : (
            <div className="space-y-1.5 text-xs">
              {cafeInsights.topItems.map((it) => {
                const margin = it.estimatedCost > 0 ? it.revenue - it.estimatedCost : null;
                return (
                  <div
                    key={it.name}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#F3F3F7] rounded-[6px]"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#15191E] truncate">{it.name}</span>
                      <span className="text-[#60646C] font-mono ml-2">×{it.qty}</span>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <span className="font-bold text-[#15191E]">{formatINR(it.revenue)}</span>
                      {margin !== null && (
                        <span className="ml-2 text-[11px] text-[#096B1A]">
                          (Profit {formatINR(Math.round(margin))})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Day-by-Day Expandable Register */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] overflow-hidden shadow-[0px_2px_8px_rgba(0,0,0,0.06)]">
        <div className="p-4 border-b border-[#B9BBC6] bg-[#F3F3F7] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#15191E] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#C44200]" aria-hidden="true" />
            Daily Revenue Summary ({dailyRecords.length} day{dailyRecords.length === 1 ? '' : 's'})
          </h3>
          <span className="text-[12px] text-[#60646C]">Tap any day to inspect invoices</span>
        </div>

        {dailyRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#60646C]">
            No bills match the selected date filter.
          </div>
        ) : (
          <div className="divide-y divide-[#B9BBC6]">
            {dailyRecords.map((day) => {
              const isExpanded = selectedDayDetail === day.dateStr;
              return (
                <div key={day.dateStr}>
                  <button
                    type="button"
                    onClick={() => setSelectedDayDetail(isExpanded ? null : day.dateStr)}
                    className="w-full p-4 text-left hover:bg-[#F3F3F7]/60 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#15191E]">
                          {day.isToday ? 'Today · ' : ''}
                          {formatFriendlyDate(day.dateStr)}
                        </span>
                        <span className="text-[11px] font-mono bg-[#F3F3F7] px-2 py-0.5 rounded-[4px] border border-[#B9BBC6] text-[#60646C]">
                          {day.billCount} bills
                        </span>
                      </div>
                      <div className="text-[12px] text-[#60646C] font-mono tabular-nums mt-0.5">
                        Cash {formatINR(day.cashTotal)} · UPI {formatINR(day.upiTotal)} · Card {formatINR(day.cardTotal)} · Pool {formatINR(day.poolRevenue)} · Snooker {formatINR(day.snookerRevenue)}
                        {day.pendingTotal > 0 ? ` · Due ${formatINR(day.pendingTotal)}` : ''}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-base font-bold text-[#096B1A]">{formatINR(day.collectedTotal)} collected</div>
                      {day.totalGross !== day.collectedTotal && (
                        <div className="text-[11px] text-[#875200]">Gross {formatINR(day.totalGross)}</div>
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="bg-[#F3F3F7]/70 px-4 pb-4 pt-2 border-t border-[#B9BBC6]/70 space-y-2">
                      {day.bills.map((b) => {
                        const tType = resolveBillTableType(b, tables);
                        return (
                          <div
                            key={b.id}
                            className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[6px] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-[#15191E]">{b.invoiceNumber}</span>
                              <span className="mx-1.5 text-[#60646C]">·</span>
                              <span className="font-medium text-[#15191E]">{b.customerName}</span>
                              <span className="mx-1.5 text-[#60646C]">·</span>
                              <span className="text-[#60646C]">
                                {b.tableName || 'Café'}
                                {tType ? ` (${tType.toUpperCase()})` : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 font-mono tabular-nums">
                              <span className="uppercase text-[11px] text-[#60646C]">
                                {b.paymentMethod === 'split' && b.splitDetails
                                  ? b.splitDetails.map((s) => `${s.method} ₹${s.amount}`).join(' + ')
                                  : b.paymentMethod}
                              </span>
                              <span className={`font-bold ${b.status === 'pending' ? 'text-[#CF1322]' : 'text-[#15191E]'}`}>
                                {formatINR(b.finalTotal)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
