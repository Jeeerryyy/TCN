import { Bill } from '../types/billing.types';
import { Table } from '../types/table.types';
import { MenuItem, StockUnit } from '../types/cafe.types';
import { formatINR } from './formatters';

export interface PaymentChannelBreakdown {
  cashTotal: number;
  upiTotal: number;
  cardTotal: number;
  walletTotal: number;
  pendingTotal: number;
  collectedTotal: number;
  splitBillCount: number;
}

/**
 * Resolves whether a bill belongs to Pool, Snooker, or standalone Café/Manual.
 */
export function resolveBillTableType(
  bill: Pick<Bill, 'tableType' | 'tableId' | 'tableName'>,
  tables?: Table[]
): 'pool' | 'snooker' | null {
  if (bill.tableType === 'pool' || bill.tableType === 'snooker') {
    return bill.tableType;
  }
  if (tables && bill.tableId) {
    const match = tables.find((t) => t.id === bill.tableId);
    if (match?.type === 'pool' || match?.type === 'snooker') {
      return match.type;
    }
  }
  const idLower = (bill.tableId || '').toLowerCase();
  const nameLower = (bill.tableName || '').toLowerCase();
  if (idLower.startsWith('tbl_p') || nameLower.includes('pool')) return 'pool';
  if (idLower.startsWith('tbl_s') || nameLower.includes('snooker')) return 'snooker';
  return null;
}

/**
 * Computes revenue split cleanly across every payment channel, including multi-way split bills
 * and unpaid Pending/Credit receivables.
 */
export function accumulatePaymentChannels(billList: Bill[]): PaymentChannelBreakdown {
  let cashTotal = 0;
  let upiTotal = 0;
  let cardTotal = 0;
  let walletTotal = 0;
  let pendingTotal = 0;
  let splitBillCount = 0;

  for (const b of billList) {
    if (b.isDeleted || b.status === 'voided') continue;

    if (b.paymentMethod === 'split' && b.splitDetails && b.splitDetails.length > 0) {
      splitBillCount += 1;
      for (const s of b.splitDetails) {
        if (s.method === 'cash') cashTotal += s.amount;
        else if (s.method === 'upi') upiTotal += s.amount;
        else if (s.method === 'card') cardTotal += s.amount;
        else if (s.method === 'wallet') walletTotal += s.amount;
        else if (s.method === 'pending') pendingTotal += s.amount;
      }
      continue;
    }

    if (b.status === 'pending' || b.paymentMethod === 'pending') {
      pendingTotal += b.finalTotal;
      continue;
    }

    if (b.paymentMethod === 'cash') cashTotal += b.finalTotal;
    else if (b.paymentMethod === 'upi') upiTotal += b.finalTotal;
    else if (b.paymentMethod === 'card') cardTotal += b.finalTotal;
    else if (b.paymentMethod === 'wallet') walletTotal += b.finalTotal;
  }

  return {
    cashTotal,
    upiTotal,
    cardTotal,
    walletTotal,
    pendingTotal,
    collectedTotal: cashTotal + upiTotal + cardTotal + walletTotal,
    splitBillCount,
  };
}

/**
 * Computes Pool vs Snooker vs Café source breakdown for settled & pending non-void bills.
 */
export interface SourceBreakdown {
  poolTableRevenue: number;
  poolTotalRevenue: number;
  poolBillCount: number;
  snookerTableRevenue: number;
  snookerTotalRevenue: number;
  snookerBillCount: number;
  tableTimeRevenue: number;
  cafeRevenue: number;
  standaloneCafeRevenue: number;
  standaloneCafeCount: number;
  discountsTotal: number;
  grossTotal: number;
}

export function accumulateSourceBreakdown(billList: Bill[], tables?: Table[]): SourceBreakdown {
  let poolTableRevenue = 0;
  let poolTotalRevenue = 0;
  let poolBillCount = 0;
  let snookerTableRevenue = 0;
  let snookerTotalRevenue = 0;
  let snookerBillCount = 0;
  let tableTimeRevenue = 0;
  let cafeRevenue = 0;
  let standaloneCafeRevenue = 0;
  let standaloneCafeCount = 0;
  let discountsTotal = 0;
  let grossTotal = 0;

  for (const b of billList) {
    if (b.isDeleted || b.status === 'voided') continue;
    grossTotal += b.finalTotal;
    tableTimeRevenue += b.tableCharge || 0;
    cafeRevenue += b.cafeCharge || 0;
    discountsTotal += b.discountAmount || 0;

    const tblType = resolveBillTableType(b, tables);
    if (tblType === 'pool') {
      poolTableRevenue += b.tableCharge || 0;
      poolTotalRevenue += b.finalTotal;
      poolBillCount += 1;
    } else if (tblType === 'snooker') {
      snookerTableRevenue += b.tableCharge || 0;
      snookerTotalRevenue += b.finalTotal;
      snookerBillCount += 1;
    } else if ((b.cafeCharge || 0) > 0 || !b.tableId) {
      standaloneCafeRevenue += b.finalTotal;
      standaloneCafeCount += 1;
    }
  }

  return {
    poolTableRevenue,
    poolTotalRevenue,
    poolBillCount,
    snookerTableRevenue,
    snookerTotalRevenue,
    snookerBillCount,
    tableTimeRevenue,
    cafeRevenue,
    standaloneCafeRevenue,
    standaloneCafeCount,
    discountsTotal,
    grossTotal,
  };
}

/**
 * Formats item stock with natural unit label (e.g. "98 bottles", "1.5 kg", "0 bottles").
 */
export function formatStockQuantity(
  qty: number | undefined,
  unit: StockUnit | string = 'piece',
  allowDecimal = false
): string {
  const num = Number(qty ?? 0);
  const formatted = allowDecimal
    ? Number.isInteger(num)
      ? String(num)
      : num.toFixed(2).replace(/\.?0+$/, '')
    : String(Math.round(num));

  const pluralMap: Record<string, [string, string]> = {
    bottle: ['bottle', 'bottles'],
    can: ['can', 'cans'],
    packet: ['packet', 'packets'],
    plate: ['plate', 'plates'],
    piece: ['pc', 'pcs'],
    kg: ['kg', 'kg'],
    g: ['g', 'g'],
    litre: ['L', 'L'],
    ml: ['ml', 'ml'],
  };
  const pair = pluralMap[unit] || [unit, `${unit}s`];
  return `${formatted} ${Math.abs(num) === 1 ? pair[0] : pair[1]}`;
}

export function isItemLowStock(item: Pick<MenuItem, 'trackStock' | 'currentStock' | 'lowStockThreshold'>): boolean {
  if (!item.trackStock) return false;
  const current = item.currentStock ?? 0;
  const threshold = item.lowStockThreshold ?? 5;
  return current > 0 && current <= threshold;
}

export function isItemOutOfStock(item: Pick<MenuItem, 'trackStock' | 'currentStock' | 'isAvailable'>): boolean {
  if (item.trackStock) {
    return (item.currentStock ?? 0) <= 0;
  }
  return !item.isAvailable;
}

export function formatCurrencyCompact(value: number): string {
  return formatINR(value);
}
