/* Brex Design System – High-contrast Fintech, Inter typography, #FF5900 / #C44200 accents */

import React, { useMemo, useState } from 'react';
import {
  Package,
  AlertTriangle,
  PackagePlus,
  Wrench,
  History,
  Download,
  Search,
  ShoppingCart,
  ShieldCheck,
  TrendingUp,
  CheckCircle2,
  XCircle,
  Lock,
} from 'lucide-react';
import { useCafe } from '../../context/CafeContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  MenuItem,
  STOCK_UNIT_OPTIONS,
  StockMovement,
  StockMovementType,
  StockUnit,
} from '../../types/cafe.types';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { SearchInput } from '../../components/ui/SearchInput';
import { formatDateTime, formatINR, getLocalDateString } from '../../utils/formatters';
import { formatStockQuantity, isItemLowStock, isItemOutOfStock } from '../../utils/tableType';
import { exportStockAuditToCSV } from '../../utils/exportReports';
import { useIsDesktop } from '../../hooks/useMediaQuery';

type StockFilter = 'all' | 'tracked' | 'low' | 'out' | 'untracked';
type InventoryTab = 'catalog' | 'audit';
type ActiveActionModal =
  | { mode: 'opening'; item: MenuItem }
  | { mode: 'restock'; item: MenuItem }
  | { mode: 'adjust'; item: MenuItem }
  | null;

const MOVEMENT_BADGE_MAP: Record<StockMovementType, { label: string; badgeClass: string }> = {
  opening: { label: 'Opening Stock', badgeClass: 'bg-[#D5E8FB] text-[#0052CC] border-[#006EF5]/30' },
  restock: { label: 'Restock / Purchase', badgeClass: 'bg-[#D1F4D2] text-[#096B1A] border-[#096B1A]/30' },
  sale_deduct: { label: 'POS Deduction', badgeClass: 'bg-[#FFF4ED] text-[#C44200] border-[#FF5900]/30' },
  order_restore: { label: 'Order Restore', badgeClass: 'bg-[#D1F4D2] text-[#096B1A] border-[#096B1A]/30' },
  bill_void_restore: { label: 'Bill Void Restore', badgeClass: 'bg-[#D1F4D2] text-[#096B1A] border-[#096B1A]/30' },
  adjustment_wastage: { label: 'Wastage / Spoilage', badgeClass: 'bg-[#FFF8E6] text-[#875200] border-[#FFA500]/40' },
  adjustment_damage: { label: 'Damaged Stock', badgeClass: 'bg-[#FFF1F0] text-[#CF1322] border-[#CF1322]/30' },
  adjustment_correction: { label: 'Audit Correction', badgeClass: 'bg-[#F3F3F7] text-[#15191E] border-[#B9BBC6]' },
};

export const InventoryManagementView: React.FC = () => {
  const { menu, stockMovements, lowStockItems, adjustItemStock } = useCafe();
  const { isAdmin } = useAuth();
  const { success, warning, error: showError } = useToast();
  const isDesktop = useIsDesktop();

  const [activeTab, setActiveTab] = useState<InventoryTab>('catalog');
  const [filter, setFilter] = useState<StockFilter>('all');
  const [search, setSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditTypeFilter, setAuditTypeFilter] = useState<StockMovementType | 'all'>('all');

  // Action modal form states (Admin-only)
  const [modalState, setModalState] = useState<ActiveActionModal>(null);
  const [qtyInput, setQtyInput] = useState('');
  const [unitInput, setUnitInput] = useState<StockUnit>('bottle');
  const [allowDecimalInput, setAllowDecimalInput] = useState(false);
  const [thresholdInput, setThresholdInput] = useState('5');
  const [costInput, setCostInput] = useState('');
  const [supplierInput, setSupplierInput] = useState('');
  const [dateInput, setDateInput] = useState(getLocalDateString());
  const [reasonInput, setReasonInput] = useState('');
  const [adjustType, setAdjustType] = useState<'adjustment_wastage' | 'adjustment_damage' | 'adjustment_correction'>('adjustment_wastage');
  const [correctionDirection, setCorrectionDirection] = useState<'subtract' | 'add'>('subtract');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const openActionModal = (mode: 'opening' | 'restock' | 'adjust', item: MenuItem) => {
    if (!isAdmin) {
      warning('Only Administrators can modify inventory stock levels.', 'Admin Only');
      return;
    }
    const unit: StockUnit = item.unit || 'bottle';
    const unitMeta = STOCK_UNIT_OPTIONS.find((u) => u.value === unit);
    setUnitInput(unit);
    setAllowDecimalInput(item.allowDecimal ?? unitMeta?.defaultDecimal ?? false);
    setThresholdInput(String(item.lowStockThreshold ?? 5));
    setCostInput(item.costPrice ? String(item.costPrice) : '');
    setSupplierInput(item.supplierName || '');
    setDateInput(getLocalDateString());
    setReasonInput('');
    setAdjustType('adjustment_wastage');
    setCorrectionDirection('subtract');
    setQtyInput(mode === 'opening' ? String(item.currentStock ?? item.openingStock ?? 0) : '');
    setModalState({ mode, item });
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalState || !isAdmin || isSubmitting) return;

    const { mode, item } = modalState;
    const rawQty = Number(qtyInput);
    const allowDecimal = mode === 'opening' ? allowDecimalInput : Boolean(item.allowDecimal);

    if (!Number.isFinite(rawQty) || (mode === 'opening' ? rawQty < 0 : rawQty <= 0)) {
      warning('Please enter a valid stock quantity.', 'Invalid Quantity');
      return;
    }
    if (!allowDecimal && !Number.isInteger(rawQty)) {
      warning(`Whole numbers required for "${unitInput}" items.`, 'Integer Quantity Only');
      return;
    }

    const parsedCost = costInput.trim() !== '' ? Number(costInput) : undefined;
    if (parsedCost !== undefined && (!Number.isFinite(parsedCost) || parsedCost < 0)) {
      warning('Cost price cannot be negative.', 'Invalid Cost Price');
      return;
    }

    if (mode === 'adjust' && !reasonInput.trim()) {
      warning('A reason is required for manual stock adjustments.', 'Reason Required');
      return;
    }

    setIsSubmitting(true);
    try {
      let delta = rawQty;
      let movementType: StockMovementType = 'restock';
      let reason = reasonInput.trim();

      if (mode === 'opening') {
        movementType = 'opening';
        reason = reason || 'Opening stock configured by Admin';
      } else if (mode === 'restock') {
        movementType = 'restock';
        reason = reason || (supplierInput.trim() ? `Purchased from ${supplierInput.trim()}` : 'Purchase / Restock');
      } else {
        movementType = adjustType;
        const shouldSubtract = adjustType !== 'adjustment_correction' || correctionDirection === 'subtract';
        delta = shouldSubtract ? -Math.abs(rawQty) : Math.abs(rawQty);
      }

      const thresholdVal = Number(thresholdInput);
      const result = await adjustItemStock({
        itemId: item.id,
        delta,
        movementType,
        reason,
        unitCost: parsedCost,
        supplierName: supplierInput.trim() || undefined,
        movementDate: dateInput || getLocalDateString(),
        unit: mode === 'opening' ? unitInput : item.unit,
        lowStockThreshold:
          mode === 'opening' && Number.isFinite(thresholdVal) && thresholdVal >= 0
            ? thresholdVal
            : item.lowStockThreshold,
        allowDecimal,
      });

      if (!result.ok) {
        showError(result.error || 'Could not update inventory stock.', 'Update Rejected');
        return;
      }

      const updatedQtyStr = formatStockQuantity(
        result.newStock ?? 0,
        mode === 'opening' ? unitInput : item.unit,
        allowDecimal
      );
      success(`${item.name} stock is now ${updatedQtyStr}.`, 'Inventory Updated');
      setModalState(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Summary metrics
  const stats = useMemo(() => {
    const tracked = menu.filter((m) => m.trackStock);
    const outOfStock = tracked.filter((m) => isItemOutOfStock(m));
    const lowOnly = tracked.filter((m) => isItemLowStock(m));
    const stockValuation = tracked.reduce(
      (sum, m) => sum + (m.currentStock ?? 0) * (m.costPrice ?? 0),
      0
    );
    const wastageCost = stockMovements
      .filter((m) => m.movementType === 'adjustment_wastage' || m.movementType === 'adjustment_damage')
      .reduce((sum, m) => {
        const item = menu.find((mi) => mi.id === m.menuItemId);
        const unitCost = m.unitCost ?? item?.costPrice ?? 0;
        return sum + Math.abs(m.qtyDelta) * unitCost;
      }, 0);

    return {
      trackedCount: tracked.length,
      outCount: outOfStock.length,
      lowCount: lowOnly.length,
      stockValuation,
      wastageCost,
    };
  }, [menu, stockMovements]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menu
      .filter((item) => {
        if (filter === 'tracked' && !item.trackStock) return false;
        if (filter === 'low' && !isItemLowStock(item)) return false;
        if (filter === 'out' && !(item.trackStock && isItemOutOfStock(item))) return false;
        if (filter === 'untracked' && item.trackStock) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.supplierName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Prioritize out-of-stock, then low-stock, then tracked items
        const rank = (m: MenuItem) => {
          if (m.trackStock && isItemOutOfStock(m)) return 0;
          if (isItemLowStock(m)) return 1;
          if (m.trackStock) return 2;
          return 3;
        };
        return rank(a) - rank(b) || a.name.localeCompare(b.name);
      });
  }, [menu, filter, search]);

  const filteredMovements = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return stockMovements.filter((mov) => {
      if (auditTypeFilter !== 'all' && mov.movementType !== auditTypeFilter) return false;
      if (!q) return true;
      return (
        mov.itemName.toLowerCase().includes(q) ||
        mov.performedBy.toLowerCase().includes(q) ||
        (mov.reason || '').toLowerCase().includes(q) ||
        (mov.supplierName || '').toLowerCase().includes(q)
      );
    });
  }, [stockMovements, auditSearch, auditTypeFilter]);

  const renderStatusPill = (item: MenuItem) => {
    if (!item.trackStock) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F3F3F7] text-[#60646C] border border-[#B9BBC6]">
          Untracked
        </span>
      );
    }
    if (isItemOutOfStock(item)) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFF1F0] text-[#CF1322] border border-[#CF1322]/30">
          <XCircle className="w-3 h-3" aria-hidden="true" /> Out of Stock
        </span>
      );
    }
    if (isItemLowStock(item)) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFF8E6] text-[#875200] border border-[#FFA500]/40">
          <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Low Stock
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#D1F4D2] text-[#096B1A] border border-[#096B1A]/30">
        <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> In Stock
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#000000] flex items-center gap-2">
            <Package className="w-5 h-5 text-[#C44200]" aria-hidden="true" /> Café Stock &amp; Inventory
          </h2>
          <p className="text-[12px] sm:text-[13px] text-[#60646C] mt-0.5">
            Live shelf quantities, automatic POS deductions, restock entries &amp; wastage audit log
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] gap-1 text-[12px]">
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`min-h-[44px] px-3.5 rounded-[6px] font-medium transition-colors flex items-center gap-1.5 ${
                activeTab === 'catalog'
                  ? 'bg-[#C44200] text-white'
                  : 'text-[#60646C] hover:text-[#15191E]'
              }`}
            >
              <Package className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Stock Levels</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`min-h-[44px] px-3.5 rounded-[6px] font-medium transition-colors flex items-center gap-1.5 ${
                activeTab === 'audit'
                  ? 'bg-[#C44200] text-white'
                  : 'text-[#60646C] hover:text-[#15191E]'
              }`}
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>History Log ({stockMovements.length})</span>
            </button>
          </div>

          {isAdmin && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                exportStockAuditToCSV(menu, stockMovements);
                success('Inventory & movement audit CSV downloaded.', 'Export Complete');
              }}
              icon={<Download className="w-4 h-4 text-[#096B1A]" aria-hidden="true" />}
            >
              Export CSV
            </Button>
          )}
        </div>
      </div>

      {/* Role Notice for Staff */}
      {!isAdmin && (
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-3.5 flex items-center gap-2.5 text-[12px] text-[#60646C]">
          <Lock className="w-4 h-4 text-[#C44200] shrink-0" aria-hidden="true" />
          <span>
            Live stock counts &amp; out-of-stock blocks are active on your POS. Contact an Administrator to enter purchases or adjust damaged stock.
          </span>
        </div>
      )}

      {/* Low Stock / Reorder Alert Strip */}
      {lowStockItems.length > 0 && (
        <div className="bg-[#FFF8E6] border border-[#FFA500]/50 rounded-[8px] p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#875200]">
              <ShoppingCart className="w-4 h-4 text-[#C44200]" aria-hidden="true" />
              <span>
                {lowStockItems.length} item{lowStockItems.length > 1 ? 's' : ''} need restocking (Low or Out of Stock)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab('catalog');
                setFilter(stats.outCount > 0 ? 'out' : 'low');
              }}
              className="text-[12px] font-semibold text-[#C44200] underline min-h-[44px] px-2"
            >
              Filter Attention Items →
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {lowStockItems.slice(0, 8).map((item) => (
              <span
                key={item.id}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[12px] font-medium border ${
                  isItemOutOfStock(item)
                    ? 'bg-[#FFF1F0] text-[#CF1322] border-[#CF1322]/30'
                    : 'bg-[#FFFFFF] text-[#875200] border-[#FFA500]/40'
                }`}
              >
                <span className="font-semibold">{item.name}:</span>
                <span className="font-mono tabular-nums">
                  {formatStockQuantity(item.currentStock, item.unit, item.allowDecimal)}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4">
          <div className="text-[12px] text-[#60646C] font-medium">Tracked Menu Items</div>
          <div className="text-xl font-mono tabular-nums font-bold text-[#15191E] mt-1">
            {stats.trackedCount} <span className="text-xs font-normal text-[#60646C]">/ {menu.length} items</span>
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4">
          <div className="text-[12px] text-[#60646C] font-medium">Low Stock Alerts</div>
          <div className="text-xl font-mono tabular-nums font-bold text-[#875200] mt-1">
            {stats.lowCount} <span className="text-xs font-normal text-[#60646C]">below min threshold</span>
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4">
          <div className="text-[12px] text-[#60646C] font-medium">Out of Stock (POS Blocked)</div>
          <div className={`text-xl font-mono tabular-nums font-bold mt-1 ${stats.outCount > 0 ? 'text-[#CF1322]' : 'text-[#096B1A]'}`}>
            {stats.outCount} <span className="text-xs font-normal text-[#60646C]">blocked items</span>
          </div>
        </div>

        {isAdmin && (
          <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-4">
            <div className="text-[12px] text-[#60646C] font-medium flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-[#096B1A]" aria-hidden="true" />
              <span>Shelf Cost Valuation</span>
            </div>
            <div className="text-xl font-mono tabular-nums font-bold text-[#096B1A] mt-1">
              {formatINR(Math.round(stats.stockValuation))}
            </div>
            {stats.wastageCost > 0 && (
              <div className="text-[11px] text-[#CF1322] font-mono tabular-nums mt-0.5">
                Wastage/Damage cost: {formatINR(Math.round(stats.wastageCost))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'catalog' ? (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search item, category, supplier..."
              className="w-full sm:w-80"
            />
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'tracked', label: 'Tracked' },
                  { id: 'low', label: `Low (${stats.lowCount})` },
                  { id: 'out', label: `Out (${stats.outCount})` },
                  { id: 'untracked', label: 'Untracked' },
                ] as { id: StockFilter; label: string }[]
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`min-h-[44px] px-3.5 rounded-[8px] text-[12px] font-medium border whitespace-nowrap transition-colors ${
                    filter === pill.id
                      ? 'bg-[#C44200] text-white border-[#C44200]'
                      : 'bg-[#FFFFFF] text-[#15191E] border-[#B9BBC6] hover:bg-[#F3F3F7]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {/* Responsive List / Table */}
          <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] overflow-hidden shadow-[0px_2px_8px_rgba(0,0,0,0.06)]">
            {filteredItems.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#60646C]">
                No items match this inventory filter.
              </div>
            ) : !isDesktop ? (
              <div className="divide-y divide-[#B9BBC6]">
                {filteredItems.map((item) => {
                  const margin =
                    isAdmin && item.costPrice && item.costPrice > 0
                      ? item.price - item.costPrice
                      : null;
                  return (
                    <div key={item.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-[#15191E] truncate">
                            {item.name}
                          </div>
                          <div className="text-[12px] text-[#60646C] capitalize">
                            {item.category.replace('_', ' ')} · Sell: {formatINR(item.price)}
                            {margin !== null ? ` · Margin: ${formatINR(margin)}` : ''}
                          </div>
                        </div>
                        {renderStatusPill(item)}
                      </div>

                      <div className="grid grid-cols-2 gap-2 bg-[#F3F3F7] rounded-[6px] p-2.5 text-[12px]">
                        <div>
                          <span className="text-[#60646C] block">Remaining Stock</span>
                          <span className="font-mono tabular-nums font-bold text-[#15191E] text-[14px]">
                            {item.trackStock
                              ? formatStockQuantity(item.currentStock, item.unit, item.allowDecimal)
                              : 'Unlimited'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#60646C] block">Low Alert Threshold</span>
                          <span className="font-mono tabular-nums font-medium text-[#15191E]">
                            {item.trackStock
                              ? formatStockQuantity(item.lowStockThreshold ?? 5, item.unit, item.allowDecimal)
                              : '—'}
                          </span>
                        </div>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-2 pt-1">
                          {item.trackStock ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openActionModal('restock', item)}
                                className="flex-1 min-h-[44px] px-3 rounded-[6px] bg-[#D1F4D2]/70 border border-[#096B1A]/30 text-[#096B1A] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                              >
                                <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Restock</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openActionModal('adjust', item)}
                                className="flex-1 min-h-[44px] px-3 rounded-[6px] bg-[#FFF4ED] border border-[#FF5900]/35 text-[#C44200] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                              >
                                <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Adjust</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openActionModal('opening', item)}
                                className="min-h-[44px] px-3 rounded-[6px] bg-[#F3F3F7] border border-[#B9BBC6] text-[#15191E] text-[12px] font-medium"
                              >
                                Setup
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openActionModal('opening', item)}
                              className="w-full min-h-[44px] px-3 rounded-[6px] bg-[#FFF4ED] border border-[#FF5900]/35 text-[#C44200] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                            >
                              <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Set Opening Stock &amp; Track</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-[13px]">
                  <thead className="bg-[#F3F3F7] text-[#60646C] font-semibold border-b border-[#B9BBC6] text-[12px]">
                    <tr>
                      <th className="p-4">Menu Item</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Current Stock</th>
                      <th className="p-4 text-right">Min Alert</th>
                      {isAdmin && <th className="p-4 text-right">Cost / Margin</th>}
                      {isAdmin && <th className="p-4">Supplier</th>}
                      {isAdmin && <th className="p-4 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B9BBC6] text-[#15191E]">
                    {filteredItems.map((item) => {
                      const cost = item.costPrice ?? 0;
                      const margin = cost > 0 ? item.price - cost : null;
                      return (
                        <tr key={item.id} className="hover:bg-[#F3F3F7]/50 transition-colors">
                          <td className="p-4">
                            <div className="font-semibold text-[#15191E]">{item.name}</div>
                            <div className="text-[12px] text-[#60646C] capitalize">
                              {item.category.replace('_', ' ')} · Sell {formatINR(item.price)}
                            </div>
                          </td>
                          <td className="p-4">{renderStatusPill(item)}</td>
                          <td className="p-4 text-right font-mono tabular-nums font-bold">
                            {item.trackStock
                              ? formatStockQuantity(item.currentStock, item.unit, item.allowDecimal)
                              : '—'}
                          </td>
                          <td className="p-4 text-right font-mono tabular-nums text-[#60646C]">
                            {item.trackStock
                              ? formatStockQuantity(item.lowStockThreshold ?? 5, item.unit, item.allowDecimal)
                              : 'Untracked'}
                          </td>
                          {isAdmin && (
                            <td className="p-4 text-right font-mono tabular-nums text-[12px]">
                              {cost > 0 ? (
                                <div>
                                  <div className="text-[#15191E]">Cost {formatINR(cost)}</div>
                                  <div className={margin && margin > 0 ? 'text-[#096B1A]' : 'text-[#CF1322]'}>
                                    Margin {formatINR(margin || 0)}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[#60646C]">—</span>
                              )}
                            </td>
                          )}
                          {isAdmin && (
                            <td className="p-4 text-[12px] text-[#60646C]">
                              {item.supplierName || '—'}
                            </td>
                          )}
                          {isAdmin && (
                            <td className="p-4">
                              <div className="flex items-center justify-end gap-2">
                                {item.trackStock ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openActionModal('restock', item)}
                                      className="min-h-[40px] px-3 rounded-[6px] bg-[#D1F4D2]/70 border border-[#096B1A]/30 hover:bg-[#096B1A] hover:text-white text-[#096B1A] text-[12px] font-semibold inline-flex items-center gap-1 transition-colors"
                                    >
                                      <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Restock</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openActionModal('adjust', item)}
                                      className="min-h-[40px] px-3 rounded-[6px] bg-[#FFF4ED] border border-[#FF5900]/35 hover:bg-[#C44200] hover:text-white text-[#C44200] text-[12px] font-semibold inline-flex items-center gap-1 transition-colors"
                                    >
                                      <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Adjust</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openActionModal('opening', item)}
                                      className="min-h-[40px] px-2.5 rounded-[6px] bg-[#F3F3F7] border border-[#B9BBC6] hover:bg-[#FFFFFF] text-[#15191E] text-[12px] font-medium"
                                      title="Configure Unit & Threshold"
                                    >
                                      Settings
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openActionModal('opening', item)}
                                    className="min-h-[40px] px-3 rounded-[6px] bg-[#FFF4ED] border border-[#FF5900]/35 hover:bg-[#C44200] hover:text-white text-[#C44200] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                                  >
                                    <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Track Stock</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Audit Log View */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <SearchInput
              value={auditSearch}
              onChange={setAuditSearch}
              placeholder="Search item, staff, reason, supplier..."
              className="w-full sm:w-80"
            />
            <select
              aria-label="Filter stock movement type"
              value={auditTypeFilter}
              onChange={(e) => setAuditTypeFilter(e.target.value as StockMovementType | 'all')}
              className="tcn-input w-full sm:w-56"
            >
              <option value="all">All Movement Types</option>
              {Object.entries(MOVEMENT_BADGE_MAP).map(([type, info]) => (
                <option key={type} value={type}>
                  {info.label}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] overflow-hidden shadow-[0px_2px_8px_rgba(0,0,0,0.06)]">
            {filteredMovements.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#60646C] flex flex-col items-center gap-2">
                <Search className="w-6 h-6 text-[#60646C]" aria-hidden="true" />
                <span>No stock movements recorded yet.</span>
              </div>
            ) : !isDesktop ? (
              <div className="divide-y divide-[#B9BBC6]">
                {filteredMovements.map((mov: StockMovement) => {
                  const badge = MOVEMENT_BADGE_MAP[mov.movementType] || MOVEMENT_BADGE_MAP.adjustment_correction;
                  return (
                    <div key={mov.id} className="p-4 space-y-2 text-[12px]">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[13px] font-semibold text-[#15191E]">{mov.itemName}</div>
                          <div className="text-[#60646C] font-mono tabular-nums">
                            {formatDateTime(mov.createdAt)} · By {mov.performedBy}
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full font-semibold border ${badge.badgeClass}`}>
                          {badge.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between bg-[#F3F3F7] p-2.5 rounded-[6px] font-mono tabular-nums">
                        <span className={mov.qtyDelta >= 0 ? 'text-[#096B1A] font-bold' : 'text-[#CF1322] font-bold'}>
                          {mov.qtyDelta >= 0 ? `+${mov.qtyDelta}` : mov.qtyDelta} {mov.unit}
                        </span>
                        <span className="text-[#60646C]">
                          {mov.stockBefore} → <strong className="text-[#15191E]">{mov.stockAfter} {mov.unit}</strong>
                        </span>
                      </div>
                      {(mov.reason || mov.supplierName) && (
                        <div className="text-[#60646C]">
                          {mov.reason}
                          {mov.supplierName ? ` · Supplier: ${mov.supplierName}` : ''}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-[13px]">
                  <thead className="bg-[#F3F3F7] text-[#60646C] font-semibold border-b border-[#B9BBC6] text-[12px]">
                    <tr>
                      <th className="p-4">Date &amp; Time</th>
                      <th className="p-4">Item</th>
                      <th className="p-4">Action Type</th>
                      <th className="p-4 text-right">Change</th>
                      <th className="p-4 text-right">Before → After</th>
                      <th className="p-4">Staff &amp; Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B9BBC6] text-[#15191E]">
                    {filteredMovements.map((mov) => {
                      const badge = MOVEMENT_BADGE_MAP[mov.movementType] || MOVEMENT_BADGE_MAP.adjustment_correction;
                      return (
                        <tr key={mov.id} className="hover:bg-[#F3F3F7]/40">
                          <td className="p-4 font-mono tabular-nums text-[12px] text-[#60646C]">
                            <div>{mov.movementDate}</div>
                            <div>{formatDateTime(mov.createdAt)}</div>
                          </td>
                          <td className="p-4 font-semibold">{mov.itemName}</td>
                          <td className="p-4">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badge.badgeClass}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className={`p-4 text-right font-mono tabular-nums font-bold ${mov.qtyDelta >= 0 ? 'text-[#096B1A]' : 'text-[#CF1322]'}`}>
                            {mov.qtyDelta >= 0 ? `+${mov.qtyDelta}` : mov.qtyDelta} {mov.unit}
                          </td>
                          <td className="p-4 text-right font-mono tabular-nums text-[12px]">
                            <span className="text-[#60646C]">{mov.stockBefore} → </span>
                            <strong className="text-[#15191E]">{mov.stockAfter} {mov.unit}</strong>
                          </td>
                          <td className="p-4 text-[12px]">
                            <div className="font-medium text-[#15191E]">
                              {mov.performedBy} <span className="text-[#60646C] capitalize">({mov.performedRole})</span>
                            </div>
                            <div className="text-[#60646C]">
                              {mov.reason || '—'}
                              {mov.supplierName ? ` · Supplier: ${mov.supplierName}` : ''}
                              {isAdmin && mov.totalCost && mov.totalCost > 0
                                ? ` · Cost: ${formatINR(Math.round(mov.totalCost))}`
                                : ''}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admin Stock Action Modal */}
      {modalState && isAdmin && (
        <Modal
          isOpen={Boolean(modalState)}
          onClose={() => setModalState(null)}
          title={
            modalState.mode === 'opening'
              ? `Configure Stock · ${modalState.item.name}`
              : modalState.mode === 'restock'
              ? `Restock / Purchase · ${modalState.item.name}`
              : `Adjust Stock · ${modalState.item.name}`
          }
          subtitle={
            modalState.mode === 'opening'
              ? 'Set opening stock, measuring unit & low-stock alert threshold'
              : `Current shelf balance: ${formatStockQuantity(modalState.item.currentStock, modalState.item.unit, modalState.item.allowDecimal)}`
          }
          maxWidth="md"
          footer={
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 w-full">
              <Button variant="secondary" size="md" type="button" onClick={() => setModalState(null)} className="sm:flex-1">
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                type="submit"
                form="inventory-action-form"
                disabled={isSubmitting}
                icon={<ShieldCheck className="w-4 h-4" aria-hidden="true" />}
                className="sm:flex-[2] font-semibold"
              >
                {isSubmitting ? 'Saving...' : 'Save Stock Update'}
              </Button>
            </div>
          }
        >
          <form id="inventory-action-form" onSubmit={handleSubmitModal} className="space-y-4">
            {modalState.mode === 'opening' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="inv-unit" className="block text-xs font-medium text-[#15191E] mb-1">
                    Stock Unit
                  </label>
                  <select
                    id="inv-unit"
                    value={unitInput}
                    onChange={(e) => {
                      const nextUnit = e.target.value as StockUnit;
                      setUnitInput(nextUnit);
                      const def = STOCK_UNIT_OPTIONS.find((u) => u.value === nextUnit);
                      setAllowDecimalInput(Boolean(def?.defaultDecimal));
                    }}
                    className="tcn-input"
                  >
                    {STOCK_UNIT_OPTIONS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label} ({u.defaultDecimal ? 'Decimals OK' : 'Whole numbers'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="inv-threshold" className="block text-xs font-medium text-[#15191E] mb-1">
                    Low-Stock Alert Threshold
                  </label>
                  <input
                    id="inv-threshold"
                    type="number"
                    min="0"
                    step={allowDecimalInput ? '0.01' : '1'}
                    value={thresholdInput}
                    onChange={(e) => setThresholdInput(e.target.value)}
                    className="tcn-input font-mono tabular-nums"
                  />
                </div>
              </div>
            )}

            {modalState.mode === 'adjust' && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="inv-adjust-type" className="block text-xs font-medium text-[#15191E] mb-1">
                    Adjustment Type
                  </label>
                  <select
                    id="inv-adjust-type"
                    value={adjustType}
                    onChange={(e) => setAdjustType(e.target.value as typeof adjustType)}
                    className="tcn-input"
                  >
                    <option value="adjustment_wastage">Wastage / Spoilage / Spillage (-)</option>
                    <option value="adjustment_damage">Damaged / Broken / Expired (-)</option>
                    <option value="adjustment_correction">Physical Audit Count Correction (+/-)</option>
                  </select>
                </div>

                {adjustType === 'adjustment_correction' && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCorrectionDirection('subtract')}
                      className={`min-h-[44px] rounded-[6px] border text-xs font-semibold ${
                        correctionDirection === 'subtract'
                          ? 'bg-[#FFF1F0] text-[#CF1322] border-[#CF1322]'
                          : 'bg-[#FFFFFF] text-[#60646C] border-[#B9BBC6]'
                      }`}
                    >
                      Subtract from Stock (-)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCorrectionDirection('add')}
                      className={`min-h-[44px] rounded-[6px] border text-xs font-semibold ${
                        correctionDirection === 'add'
                          ? 'bg-[#D1F4D2] text-[#096B1A] border-[#096B1A]'
                          : 'bg-[#FFFFFF] text-[#60646C] border-[#B9BBC6]'
                      }`}
                    >
                      Add to Stock (+)
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="inv-qty" className="block text-xs font-medium text-[#15191E] mb-1">
                  {modalState.mode === 'opening'
                    ? `Opening Stock (${unitInput})`
                    : modalState.mode === 'restock'
                    ? `Quantity Purchased (${modalState.item.unit || 'pcs'})`
                    : `Quantity (${modalState.item.unit || 'pcs'})`}
                </label>
                <input
                  id="inv-qty"
                  type="number"
                  required
                  min={modalState.mode === 'opening' ? '0' : '0.01'}
                  step={(modalState.mode === 'opening' ? allowDecimalInput : modalState.item.allowDecimal) ? '0.01' : '1'}
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  placeholder="e.g. 100"
                  className="tcn-input font-mono tabular-nums font-bold"
                />
              </div>

              <div>
                <label htmlFor="inv-date" className="block text-xs font-medium text-[#15191E] mb-1">
                  Entry Date
                </label>
                <input
                  id="inv-date"
                  type="date"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="tcn-input font-mono"
                />
              </div>
            </div>

            {modalState.mode !== 'adjust' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="inv-cost" className="block text-xs font-medium text-[#15191E] mb-1">
                    Purchase Cost per Unit (₹, Optional)
                  </label>
                  <input
                    id="inv-cost"
                    type="number"
                    min="0"
                    step="0.5"
                    value={costInput}
                    onChange={(e) => setCostInput(e.target.value)}
                    placeholder="e.g. 22"
                    className="tcn-input font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="inv-supplier" className="block text-xs font-medium text-[#15191E] mb-1">
                    Supplier / Vendor (Optional)
                  </label>
                  <input
                    id="inv-supplier"
                    type="text"
                    value={supplierInput}
                    onChange={(e) => setSupplierInput(e.target.value)}
                    placeholder="e.g. Metro Wholesale"
                    className="tcn-input"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="inv-reason" className="block text-xs font-medium text-[#15191E] mb-1">
                {modalState.mode === 'adjust' ? 'Mandatory Adjustment Reason *' : 'Notes / Reference (Optional)'}
              </label>
              <input
                id="inv-reason"
                type="text"
                required={modalState.mode === 'adjust'}
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder={
                  modalState.mode === 'adjust'
                    ? 'e.g. Bottle broken near Table 2'
                    : 'e.g. Bill #441 Stock inward'
                }
                className="tcn-input"
              />
            </div>

            {modalState.mode === 'opening' && (
              <label className="flex items-center gap-2 text-xs text-[#15191E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowDecimalInput}
                  onChange={(e) => setAllowDecimalInput(e.target.checked)}
                  className="w-4 h-4 accent-[#C44200]"
                />
                <span>Allow decimal quantities (e.g. 1.5 kg / 0.25 L)</span>
              </label>
            )}
          </form>
        </Modal>
      )}
    </div>
  );
};
