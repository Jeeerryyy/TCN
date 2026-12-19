/* Apple UI Design System – Verified: 8pt Grid, SF Pro Typography, Material-Depth, Natural Spring Motion */

import { getSupabaseClient } from './supabaseClient';
import { Table, TableSession, TableBooking, TableStatus } from '../types/table.types';
import { Customer, MembershipTier, WalletTransaction } from '../types/customer.types';
import { StoredIroningRecord } from '../utils/storage';
import { Bill, BillLineItem, BillAuditEntry, SplitPaymentShare, PaymentMethod } from '../types/billing.types';
import {
  CafeOrder,
  MenuItem,
  OrderItem,
  OrderDestination,
  KitchenStatus,
  StockUnit,
  StockMovement,
  StockMovementType,
} from '../types/cafe.types';
import { INITIAL_TABLES } from '../data/initialTables';
import { logger } from '../utils/logger';
import { getLocalDateString, computeNextInvoiceNumber } from '../utils/formatters';

export const HEALTHY_POLL_INTERVAL_MS = 20_000;
export const FALLBACK_POLL_INTERVAL_MS = 4_000;

export function getAdaptivePollMs(): number {
  return currentSyncStatus === 'connected' ? HEALTHY_POLL_INTERVAL_MS : FALLBACK_POLL_INTERVAL_MS;
}

export type SyncAction = 'INSERT' | 'UPDATE' | 'DELETE';
export type SyncStatus = 'connected' | 'syncing' | 'offline' | 'error';

type Listener<T> = (data: T, action: SyncAction) => void;
type StatusListener = (status: SyncStatus, message?: string) => void;

// In-memory event listener registry
const tableListeners = new Set<Listener<Table>>();
const sessionListeners = new Set<Listener<TableSession>>();
const bookingListeners = new Set<Listener<TableBooking>>();
const customerListeners = new Set<Listener<Customer>>();
const walletTransactionListeners = new Set<Listener<WalletTransaction>>();
const ironingLogListeners = new Set<Listener<StoredIroningRecord & { id: string }>>();
const appSettingListeners = new Set<(key: string, value: unknown) => void>();

function mapRowToWalletTransaction(r: Record<string, unknown>): WalletTransaction {
  return {
    id: String(r.id),
    customerId: String(r.customer_id || ''),
    type: r.type === 'debit' ? 'debit' : 'credit',
    amount: Number(r.amount ?? 0),
    description: String(r.description || ''),
    timestamp: String(r.timestamp || r.created_at || new Date().toISOString()),
    balanceAfter: Number(r.balance_after ?? 0),
    referenceBillId: r.reference_bill_id ? String(r.reference_bill_id) : undefined,
    performedBy: r.performed_by ? String(r.performed_by) : undefined,
  };
}

function mapRowToIroningLog(r: Record<string, unknown>): StoredIroningRecord & { id: string } {
  return {
    id: String(r.id || `${r.date || ''}_${r.table_id || ''}`),
    tableId: String(r.table_id || ''),
    tableName: String(r.table_name || ''),
    date: String(r.date || getLocalDateString()),
    ironedAt: String(r.ironed_at || r.created_at || new Date().toISOString()),
    ironedBy: String(r.ironed_by || 'Administrator'),
    notes: r.notes ? String(r.notes) : undefined,
  };
}
function mapRowToInventoryItem(raw: Record<string, unknown>): Partial<MenuItem> & { id: string } {
  return {
    id: String(raw.id),
    name: raw.name ? String(raw.name) : undefined,
    isAvailable: raw.is_available !== undefined ? Boolean(raw.is_available) : undefined,
    trackStock: Boolean(raw.track_stock),
    unit: (raw.unit as StockUnit) || 'piece',
    allowDecimal: Boolean(raw.allow_decimal),
    openingStock: Number(raw.opening_stock ?? 0),
    currentStock: Number(raw.current_stock ?? 0),
    lowStockThreshold: Number(raw.low_stock_threshold ?? 5),
    costPrice: raw.cost_price !== null && raw.cost_price !== undefined ? Number(raw.cost_price) : 0,
    supplierName: raw.supplier_name ? String(raw.supplier_name) : undefined,
  };
}

function mapRowToStockMovement(r: Record<string, unknown>): StockMovement {
  return {
    id: String(r.id),
    menuItemId: String(r.menu_item_id),
    itemName: String(r.item_name || ''),
    movementType: r.movement_type as StockMovementType,
    qtyDelta: Number(r.qty_delta ?? 0),
    stockBefore: Number(r.stock_before ?? 0),
    stockAfter: Number(r.stock_after ?? 0),
    unit: String(r.unit || 'piece'),
    unitCost: r.unit_cost !== null && r.unit_cost !== undefined ? Number(r.unit_cost) : undefined,
    totalCost: r.total_cost !== null && r.total_cost !== undefined ? Number(r.total_cost) : undefined,
    supplierName: r.supplier_name ? String(r.supplier_name) : undefined,
    referenceId: r.reference_id ? String(r.reference_id) : undefined,
    reason: r.reason ? String(r.reason) : undefined,
    performedBy: String(r.performed_by || 'Operator'),
    performedRole: r.performed_role === 'admin' ? 'admin' : 'staff',
    movementDate: String(r.movement_date || getLocalDateString()),
    createdAt: String(r.created_at || new Date().toISOString()),
  };
}

function buildStockAdjustRpcParams(req: StockAdjustRequest) {
  return {
    p_movement_id: req.movementId,
    p_item_id: req.itemId,
    p_delta: req.delta,
    p_movement_type: req.movementType,
    p_performed_by: req.performedBy,
    p_performed_role: req.performedRole,
    p_reason: req.reason || null,
    p_reference_id: req.referenceId || null,
    p_unit_cost: req.unitCost ?? null,
    p_supplier_name: req.supplierName || null,
    p_movement_date: req.movementDate || getLocalDateString(),
    p_unit: req.unit || null,
    p_low_stock_threshold: req.lowStockThreshold ?? null,
    p_allow_decimal: req.allowDecimal ?? null,
  };
}

function buildMenuMetaRpcParams(item: MenuItem) {
  return {
    p_id: item.id,
    p_name: item.name,
    p_category: item.category,
    p_price: item.price,
    p_description: item.description || null,
    p_is_vegetarian: item.isVegetarian,
    p_is_available: item.isAvailable,
    p_prep_time_minutes: item.prepTimeMinutes ?? 1,
    p_track_stock: item.trackStock ?? null,
    p_unit: item.unit ?? null,
    p_allow_decimal: item.allowDecimal ?? null,
    p_low_stock_threshold: item.lowStockThreshold ?? null,
    p_cost_price: item.costPrice ?? null,
    p_supplier_name: item.supplierName ?? null,
  };
}

const billListeners = new Set<Listener<Bill>>();
const orderListeners = new Set<Listener<CafeOrder>>();
const menuListeners = new Set<(items: MenuItem[]) => void>();
const inventoryListeners = new Set<Listener<Partial<MenuItem> & { id: string }>>();
const stockMovementListeners = new Set<Listener<StockMovement>>();
const statusListeners = new Set<StatusListener>();

export interface StockAdjustRequest {
  movementId: string;
  itemId: string;
  delta: number;
  movementType: StockMovementType;
  performedBy: string;
  performedRole: 'admin' | 'staff';
  reason?: string;
  referenceId?: string;
  unitCost?: number;
  supplierName?: string;
  movementDate?: string;
  unit?: StockUnit;
  lowStockThreshold?: number;
  allowDecimal?: boolean;
}

export interface StockAdjustResult {
  ok: boolean;
  skipped?: boolean;
  newStock?: number;
  stockBefore?: number;
  movementId?: string;
  queuedOffline?: boolean;
  error?: string;
}

let currentSyncStatus: SyncStatus = 'offline';
let realtimeChannel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null = null;
let broadcastChannel: BroadcastChannel | null = null;
let billsTableSupportsUpdatedAt: boolean | null = null;
let billsProbeCheckedAt = 0;
let tablesExtendedColumnsSupported: boolean | null = null;
let tablesProbeCheckedAt = 0;
const SCHEMA_PROBE_TTL_MS = 5 * 60_000;

function buildTableUpsertPayload(
  table: Table,
  includeExtended: boolean,
  omitRatePerMinute = false
): Record<string, unknown> {
  const row: Record<string, unknown> = {
    id: table.id,
    name: table.name,
    type: table.type,
    status: table.status,
    rate_per_hour: table.ratePerHour,
    size: table.size,
    cloth_color: table.clothColor,
  };
  if (includeExtended) {
    row.short_code = table.shortCode;
    if (!omitRatePerMinute) {
      row.rate_per_minute = table.ratePerMinute;
    }
    row.min_minutes = table.minMinutes ?? 0;
    row.current_session_id = table.currentSessionId || null;
    row.location_zone = table.locationZone || null;
  }
  return row;
}

async function upsertTableRowWithFallback(
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
  table: Table
): Promise<{ error: { code?: string; message?: string } | null }> {
  const probeExpired = Date.now() - tablesProbeCheckedAt > SCHEMA_PROBE_TTL_MS;
  const includeExtended = tablesExtendedColumnsSupported !== false || probeExpired;
  let { error } = await supabase
    .from('game_tables')
    .upsert(buildTableUpsertPayload(table, includeExtended));

  if (
    error &&
    includeExtended &&
    (error.code === 'PGRST204' || error.message?.includes('schema cache') || error.message?.includes('column'))
  ) {
    if (error.message?.includes('rate_per_minute')) {
      const rateOmitRetry = await supabase
        .from('game_tables')
        .upsert(buildTableUpsertPayload(table, true, true));
      error = rateOmitRetry.error;
    }
    if (
      error &&
      (error.code === 'PGRST204' || error.message?.includes('schema cache') || error.message?.includes('column'))
    ) {
      tablesExtendedColumnsSupported = false;
      tablesProbeCheckedAt = Date.now();
      const legacyRetry = await supabase
        .from('game_tables')
        .upsert(buildTableUpsertPayload(table, false));
      error = legacyRetry.error;
    }
  } else if (!error && includeExtended) {
    tablesExtendedColumnsSupported = true;
    tablesProbeCheckedAt = Date.now();
  }

  return { error };
}

function buildSessionUpsertPayload(session: TableSession): Record<string, unknown> {
  const extraMeta = {
    notes: session.notes || null,
    playerNames: session.playerNames || [],
    linkedCafeOrderIds: session.linkedCafeOrderIds || [],
    isDeleted: session.isDeleted || false,
    deletedAt: session.deletedAt || null,
    deletedBy: session.deletedBy || null,
    deleteReason: session.deleteReason || null,
  };
  return {
    id: session.id,
    table_id: session.tableId,
    table_name: session.tableName,
    table_type: session.tableType,
    rate_per_hour: session.ratePerHour,
    start_time: session.startTime,
    end_time: session.endTime || null,
    paused_at: session.pausedAt || null,
    total_paused_duration_ms: session.totalPausedDurationMs || 0,
    customer_name: session.primaryCustomerName || 'Walk-in Guest',
    customer_phone: session.primaryCustomerPhone || null,
    customer_id: session.customerId || null,
    players_count: session.playersCount || 1,
    status: session.status,
    notes: JSON.stringify(extraMeta),
  };
}

function buildOrderUpsertPayload(order: CafeOrder): Record<string, unknown> {
  const orderMeta = {
    items: order.items,
    isDeleted: order.isDeleted || false,
    deletedAt: order.deletedAt || null,
    deletedBy: order.deletedBy || null,
    deleteReason: order.deleteReason || null,
    billId: order.billId || null,
    servedAt: order.servedAt || null,
  };
  return {
    id: order.id,
    order_number: order.orderNumber,
    destination: order.destination,
    table_id: order.tableId || null,
    table_name: order.tableName || null,
    customer_name: order.customerName,
    items: JSON.stringify(orderMeta),
    subtotal: order.subtotal,
    status: order.status,
    is_billed: order.isBilled,
    created_at: order.createdAt,
  };
}

function buildBookingUpsertPayload(booking: TableBooking): Record<string, unknown> {
  return {
    id: booking.id,
    table_id: booking.tableId,
    table_name: booking.tableName,
    customer_name: booking.customerName,
    customer_phone: booking.customerPhone,
    booking_date: booking.bookingDate,
    start_time: booking.startTime,
    duration_minutes: booking.durationMinutes,
    advance_deposit: booking.advanceDeposit,
    players_count: booking.playersCount,
    status: booking.status,
    notes: booking.notes || null,
    created_at: booking.createdAt,
  };
}

function buildCustomerUpsertPayload(customer: Customer): Record<string, unknown> {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email || null,
    tier: customer.tier,
    wallet_balance: customer.walletBalance,
    total_visits: customer.totalVisits,
    total_spent: customer.totalSpent,
    preferred_game: customer.preferredGame,
    notes: customer.notes || null,
  };
}

function buildBillUpsertPayload(bill: Bill, includeUpdatedAt: boolean): Record<string, unknown> {
  // Pack extended bill metadata safely into discount_reason JSON for PostgREST schema compatibility
  const meta = {
    reason: bill.discountReason || null,
    items: bill.items || [],
    splitDetails: bill.splitDetails || null,
    sessionStartTime: bill.sessionStartTime,
    sessionEndTime: bill.sessionEndTime,
    tableType: bill.tableType || null,
    creditSettledAt: bill.creditSettledAt || null,
    creditSettledMethod: bill.creditSettledMethod || null,
    isManualEntry: bill.isManualEntry || false,
    notes: bill.notes || null,
    auditLog: bill.auditLog || [],
    updatedAt: bill.updatedAt || null,
    isDeleted: bill.isDeleted || false,
    deletedAt: bill.deletedAt || null,
    deletedBy: bill.deletedBy || null,
    deleteReason: bill.deleteReason || null,
  };

  const row: Record<string, unknown> = {
    id: bill.id,
    invoice_number: bill.invoiceNumber,
    session_id: bill.sessionId || null,
    table_id: bill.tableId || null,
    table_name: bill.tableName || null,
    customer_name: bill.customerName,
    customer_phone: bill.customerPhone || null,
    table_charge: bill.tableCharge,
    cafe_charge: bill.cafeCharge,
    subtotal: bill.subtotal,
    discount_amount: bill.discountAmount,
    discount_reason: JSON.stringify(meta),
    tax_gst_amount: bill.taxGstAmount,
    final_total: bill.finalTotal,
    payment_method: bill.paymentMethod,
    status: bill.status,
    created_at: bill.createdAt,
    settled_at: bill.settledAt || null,
    settled_by: bill.settledByStaff,
  };

  if (includeUpdatedAt) {
    if (bill.updatedAt) {
      row.updated_at = bill.updatedAt;
    }
    if (bill.tableType) {
      row.table_type = bill.tableType;
    }
  }

  return row;
}

// Initialize local cross-tab BroadcastChannel
if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
  try {
    broadcastChannel = new BroadcastChannel('tcn_live_channel');
    broadcastChannel.onmessage = (event) => {
      const { type, data, action } = event.data || {};
      if (!type || !data) return;

      if (type === 'table') tableListeners.forEach((l) => l(data, action));
      if (type === 'session') sessionListeners.forEach((l) => l(data, action));
      if (type === 'booking') bookingListeners.forEach((l) => l(data, action));
      if (type === 'customer') customerListeners.forEach((l) => l(data, action));
      if (type === 'bill') billListeners.forEach((l) => l(data, action));
      if (type === 'order') orderListeners.forEach((l) => l(data, action));
      if (type === 'menu') menuListeners.forEach((l) => l(data));
      if (type === 'inventory') inventoryListeners.forEach((l) => l(data, action));
      if (type === 'stock_movement') stockMovementListeners.forEach((l) => l(data, action));
      if (type === 'wallet_txn') walletTransactionListeners.forEach((l) => l(data, action));
      if (type === 'ironing_log') ironingLogListeners.forEach((l) => l(data, action));
      if (type === 'app_setting') {
        const setting = data as { key?: string; value?: unknown };
        if (setting.key) appSettingListeners.forEach((l) => l(setting.key!, setting.value));
      }
    };
  } catch (e) {
    console.warn('[TCN Realtime] Local broadcast channel not available:', e);
  }
}

function broadcastLocally(type: string, data: unknown, action: SyncAction) {
  try {
    if (broadcastChannel) {
      broadcastChannel.postMessage({ type, data, action });
    }
  } catch (e) {
    console.warn('[TCN Realtime] Broadcast failed:', e);
  }
}

function notifyStatus(status: SyncStatus, message?: string) {
  currentSyncStatus = status;
  statusListeners.forEach((l) => l(status, message));
}

// --- ENTERPRISE OFFLINE MUTATIONS QUEUE ---
export interface WalletRpcMutationPayload {
  id: string;
  customerId: string;
  amount: number;
  billId?: string;
  description?: string;
  performedBy?: string;
}

export interface SessionStartAtomicPayload {
  id: string;
  session: TableSession;
  table: Table;
}

export interface AppSettingPayload {
  id: string;
  key: string;
  value: unknown;
}

export type QueuedMutationPayload =
  | Table
  | TableSession
  | TableBooking
  | Bill
  | Customer
  | CafeOrder
  | MenuItem
  | (StockAdjustRequest & { id: string })
  | WalletRpcMutationPayload
  | SessionStartAtomicPayload
  | AppSettingPayload
  | (StoredIroningRecord & { id: string })
  | { id: string; items?: MenuItem[] };

export interface QueuedMutation {
  id: string;
  type:
    | 'table'
    | 'session'
    | 'session_start'
    | 'booking'
    | 'bill'
    | 'customer'
    | 'wallet_topup'
    | 'wallet_deduct'
    | 'order'
    | 'menu'
    | 'menu_item_meta'
    | 'stock_movement'
    | 'app_setting'
    | 'ironing_log';
  action: 'UPSERT' | 'DELETE';
  payload: QueuedMutationPayload;
  timestamp: number;
}

type QueueListener = (count: number) => void;
const queueListeners = new Set<QueueListener>();
const OFFLINE_QUEUE_KEY = 'tcn_offline_mutations_queue';

function getOfflineQueue(): QueuedMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(queue: QueuedMutation[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    queueListeners.forEach((l) => l(queue.length));
  } catch (e) {
    console.warn('[Offline Queue] Save error:', e);
  }
}

function enqueueOfflineMutation(mutation: Omit<QueuedMutation, 'id' | 'timestamp'>) {
  const queue = getOfflineQueue();
  const entityId = mutation.payload?.id;
  const filtered = entityId
    ? queue.filter((q) => !(q.type === mutation.type && q.payload?.id === entityId))
    : queue;

  filtered.push({
    ...mutation,
    id: `mut_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    timestamp: Date.now(),
  });
  saveOfflineQueue(filtered);
}

export function mergeRemoteWithPending<T extends { id: string }>(
  remote: T[],
  local: T[],
  pending: { upserts: Set<string>; deletes: Set<string> },
  preferLocal?: (localItem: T, remoteItem: T) => boolean
): T[] {
  const localById = new Map(local.map((item) => [item.id, item]));
  const result: T[] = [];
  const seen = new Set<string>();

  for (const r of remote) {
    if (pending.deletes.has(r.id)) continue;
    const l = localById.get(r.id);
    if (l && (pending.upserts.has(r.id) || (preferLocal && preferLocal(l, r)))) {
      result.push(l);
    } else {
      result.push(r);
    }
    seen.add(r.id);
  }

  for (const l of local) {
    if (!seen.has(l.id) && pending.upserts.has(l.id) && !pending.deletes.has(l.id)) {
      result.unshift(l);
    }
  }

  return result;
}

// Data Mappers from Supabase snake_case rows to TypeScript models
function mapRowToTable(row: Record<string, unknown>): Table {
  const nameStr = String(row.name || '');
  return {
    id: String(row.id),
    name: nameStr,
    shortCode: String(row.short_code || nameStr.slice(0, 2) || 'T1'),
    type: (row.type as 'pool' | 'snooker') || 'pool',
    status: (row.status as TableStatus) || 'available',
    ratePerHour: Number(row.rate_per_hour) || 240,
    ratePerMinute: row.rate_per_minute !== undefined ? Number(row.rate_per_minute) : Number(((Number(row.rate_per_hour) || 240) / 60).toFixed(2)),
    minMinutes: Number(row.min_minutes) || 0,
    size: String(row.size || '8 ft English'),
    clothColor: String(row.cloth_color || 'Tournament Green'),
    currentSessionId: row.current_session_id ? String(row.current_session_id) : undefined,
    locationZone: row.location_zone ? String(row.location_zone) : undefined,
  };
}

function mapRowToSession(row: Record<string, unknown>): TableSession {
  let playerNames: string[] = [String(row.customer_name || 'Player 1')];
  let linkedCafeOrderIds: string[] = [];
  let userNotes: string | undefined = row.notes ? String(row.notes) : undefined;
  let isDeleted = false;
  let deletedAt: string | undefined = undefined;
  let deletedBy: string | undefined = undefined;
  let deleteReason: string | undefined = undefined;

  if (row.notes && typeof row.notes === 'string' && row.notes.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(row.notes) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.playerNames) && parsed.playerNames.length > 0) {
          playerNames = parsed.playerNames.map(String);
        }
        if (Array.isArray(parsed.linkedCafeOrderIds)) {
          linkedCafeOrderIds = parsed.linkedCafeOrderIds.map(String);
        }
        if (parsed.isDeleted) isDeleted = true;
        if (parsed.deletedAt) deletedAt = String(parsed.deletedAt);
        if (parsed.deletedBy) deletedBy = String(parsed.deletedBy);
        if (parsed.deleteReason) deleteReason = String(parsed.deleteReason);
        userNotes = parsed.notes ? String(parsed.notes) : undefined;
      }
    } catch {
      // plain text note
    }
  } else if (Array.isArray(row.player_names)) {
    playerNames = row.player_names.map(String);
  }

  return {
    id: String(row.id),
    tableId: String(row.table_id || ''),
    tableName: String(row.table_name || ''),
    tableType: (row.table_type as 'pool' | 'snooker') || 'pool',
    ratePerHour: Number(row.rate_per_hour) || 240,
    ratePerMinute: row.rate_per_minute !== undefined ? Number(row.rate_per_minute) : Number(((Number(row.rate_per_hour) || 240) / 60).toFixed(2)),
    startTime: String(row.start_time || new Date().toISOString()),
    endTime: row.end_time ? String(row.end_time) : undefined,
    pausedAt: row.paused_at ? String(row.paused_at) : undefined,
    totalPausedDurationMs: Number(row.total_paused_duration_ms) || 0,
    primaryCustomerName: String(row.customer_name || 'Walk-in Guest'),
    primaryCustomerPhone: row.customer_phone ? String(row.customer_phone) : undefined,
    customerId: row.customer_id ? String(row.customer_id) : undefined,
    playersCount: Number(row.players_count) || 1,
    playerNames,
    status: (row.status as 'active' | 'paused' | 'completed') || 'active',
    notes: userNotes,
    linkedCafeOrderIds,
    isDeleted,
    deletedAt,
    deletedBy,
    deleteReason,
  };
}

function mapRowToBooking(row: Record<string, unknown>): TableBooking {
  return {
    id: String(row.id),
    tableId: String(row.table_id || ''),
    tableName: String(row.table_name || ''),
    customerName: String(row.customer_name || ''),
    customerPhone: String(row.customer_phone || ''),
    bookingDate: String(row.booking_date || getLocalDateString()),
    startTime: String(row.start_time || '18:00'),
    durationMinutes: Number(row.duration_minutes) || 60,
    advanceDeposit: Number(row.advance_deposit) || 0,
    playersCount: Number(row.players_count) || 2,
    status: (row.status as TableBooking['status']) || 'confirmed',
    notes: row.notes ? String(row.notes) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function mapRowToCustomer(row: Record<string, unknown>): Customer {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    phone: String(row.phone || ''),
    email: row.email ? String(row.email) : undefined,
    tier: (row.tier as MembershipTier) || 'standard',
    walletBalance: Number(row.wallet_balance) || 0,
    totalVisits: Number(row.total_visits) || 1,
    totalSpent: Number(row.total_spent) || 0,
    preferredGame: (row.preferred_game as Customer['preferredGame']) || 'both',
    memberSince: row.created_at ? getLocalDateString(String(row.created_at)) : getLocalDateString(),
    lastVisit: row.created_at ? getLocalDateString(String(row.created_at)) : getLocalDateString(),
    notes: row.notes ? String(row.notes) : undefined,
  };
}

function mapRowToBill(row: Record<string, unknown>): Bill {
  let items: BillLineItem[] = [];
  let discountReason: string | undefined = row.discount_reason ? String(row.discount_reason) : undefined;
  let splitDetails: SplitPaymentShare[] | undefined = undefined;
  let sessionStartTime = String(row.created_at || new Date().toISOString());
  let sessionEndTime = row.settled_at ? String(row.settled_at) : undefined;
  let tableType: 'pool' | 'snooker' | undefined =
    row.table_type === 'pool' || row.table_type === 'snooker' ? row.table_type : undefined;
  let creditSettledAt: string | undefined = undefined;
  let creditSettledMethod: Bill['creditSettledMethod'] = undefined;
  let isManualEntry = false;
  let notes: string | undefined = undefined;
  let auditLog: BillAuditEntry[] = [];
  let updatedAt: string | undefined = row.updated_at ? String(row.updated_at) : undefined;
  let isDeleted = false;
  let deletedAt: string | undefined = undefined;
  let deletedBy: string | undefined = undefined;
  let deleteReason: string | undefined = undefined;

  if (row.discount_reason && typeof row.discount_reason === 'string' && row.discount_reason.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(row.discount_reason) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.items) && parsed.items.length > 0) items = parsed.items as BillLineItem[];
        if (Array.isArray(parsed.splitDetails)) splitDetails = parsed.splitDetails as SplitPaymentShare[];
        if (parsed.sessionStartTime) sessionStartTime = String(parsed.sessionStartTime);
        if (parsed.sessionEndTime) sessionEndTime = String(parsed.sessionEndTime);
        if (parsed.tableType === 'pool' || parsed.tableType === 'snooker') tableType = parsed.tableType;
        if (parsed.creditSettledAt) creditSettledAt = String(parsed.creditSettledAt);
        if (parsed.creditSettledMethod) creditSettledMethod = parsed.creditSettledMethod as Bill['creditSettledMethod'];
        if (parsed.isManualEntry) isManualEntry = true;
        if (parsed.notes) notes = String(parsed.notes);
        if (Array.isArray(parsed.auditLog)) auditLog = parsed.auditLog as BillAuditEntry[];
        if (parsed.updatedAt && !updatedAt) updatedAt = String(parsed.updatedAt);
        if (parsed.isDeleted) isDeleted = true;
        if (parsed.deletedAt) deletedAt = String(parsed.deletedAt);
        if (parsed.deletedBy) deletedBy = String(parsed.deletedBy);
        if (parsed.deleteReason) deleteReason = String(parsed.deleteReason);
        discountReason = parsed.reason ? String(parsed.reason) : undefined;
      }
    } catch {
      // plain text discount reason
    }
  } else if (typeof row.items === 'string') {
    try {
      items = JSON.parse(row.items) as BillLineItem[];
    } catch {
      items = [];
    }
  } else if (Array.isArray(row.items)) {
    items = row.items as BillLineItem[];
  }

  // Fallback if no items saved
  if (items.length === 0) {
    items = [
      {
        id: `li_${String(row.id)}_table`,
        type: 'table_time',
        title: String(row.table_name || 'Table Session'),
        subtitle: `Table Charge (${String(row.table_name || 'Session')})`,
        quantity: 1,
        unitPrice: Number(row.table_charge) || 0,
        totalPrice: Number(row.table_charge) || 0,
      },
    ];
    if (Number(row.cafe_charge) > 0) {
      items.push({
        id: `li_${String(row.id)}_cafe`,
        type: 'cafe_item',
        title: 'Café & Drinks',
        subtitle: 'Food and beverages tab',
        quantity: 1,
        unitPrice: Number(row.cafe_charge) || 0,
        totalPrice: Number(row.cafe_charge) || 0,
      });
    }
  }

  return {
    id: String(row.id),
    invoiceNumber: String(row.invoice_number || ''),
    sessionId: row.session_id ? String(row.session_id) : undefined,
    tableId: row.table_id ? String(row.table_id) : undefined,
    tableName: row.table_name ? String(row.table_name) : undefined,
    tableType,
    sessionStartTime,
    sessionEndTime,
    customerName: String(row.customer_name || 'Walk-in Guest'),
    customerPhone: row.customer_phone ? String(row.customer_phone) : undefined,
    items,
    tableCharge: Number(row.table_charge) || 0,
    cafeCharge: Number(row.cafe_charge) || 0,
    subtotal: Number(row.subtotal) || 0,
    discountAmount: Number(row.discount_amount) || 0,
    discountReason,
    taxGstAmount: Number(row.tax_gst_amount) || 0,
    finalTotal: Number(row.final_total) || 0,
    status: (row.status as Bill['status']) || 'settled',
    paymentMethod: (row.payment_method as PaymentMethod) || 'cash',
    splitDetails,
    creditSettledAt,
    creditSettledMethod,
    createdAt: String(row.created_at || new Date().toISOString()),
    settledAt: row.settled_at ? String(row.settled_at) : new Date().toISOString(),
    updatedAt,
    settledByStaff: String(row.settled_by || 'Floor Manager'),
    isManualEntry: isManualEntry || undefined,
    notes: notes || undefined,
    auditLog: auditLog.length > 0 ? auditLog : undefined,
    isDeleted,
    deletedAt,
    deletedBy,
    deleteReason,
  };
}

function mapRowToOrder(row: Record<string, unknown>): CafeOrder {
  let items: OrderItem[] = [];
  let isDeleted = false;
  let deletedAt: string | undefined = undefined;
  let deletedBy: string | undefined = undefined;
  let deleteReason: string | undefined = undefined;
  let billId: string | undefined = row.bill_id ? String(row.bill_id) : undefined;
  let servedAt: string | undefined = row.served_at ? String(row.served_at) : undefined;

  if (typeof row.items === 'string') {
    try {
      const parsed = JSON.parse(row.items) as Record<string, unknown> | OrderItem[];
      if (parsed && typeof parsed === 'object') {
        if (!Array.isArray(parsed) && Array.isArray(parsed.items)) items = parsed.items as OrderItem[];
        else if (Array.isArray(parsed)) items = parsed;
        if (!Array.isArray(parsed)) {
          if (parsed.isDeleted) isDeleted = true;
          if (parsed.deletedAt) deletedAt = String(parsed.deletedAt);
          if (parsed.deletedBy) deletedBy = String(parsed.deletedBy);
          if (parsed.deleteReason) deleteReason = String(parsed.deleteReason);
          if (parsed.billId) billId = String(parsed.billId);
          if (parsed.servedAt) servedAt = String(parsed.servedAt);
        }
      }
    } catch {
      items = [];
    }
  } else if (Array.isArray(row.items)) {
    items = row.items as OrderItem[];
  }

  return {
    id: String(row.id),
    orderNumber: String(row.order_number || ''),
    destination: (row.destination as OrderDestination) || 'table',
    tableId: row.table_id ? String(row.table_id) : undefined,
    tableName: row.table_name ? String(row.table_name) : undefined,
    customerName: String(row.customer_name || 'Guest'),
    items,
    subtotal: Number(row.subtotal) || 0,
    status: (row.status as KitchenStatus) || 'pending',
    isBilled: Boolean(row.is_billed),
    billId,
    servedAt,
    createdAt: String(row.created_at || new Date().toISOString()),
    isDeleted,
    deletedAt,
    deletedBy,
    deleteReason,
  };
}

/**
 * High-performance, real-time two-way database synchronization service.
 * Supports multi-device Staff <-> Admin live syncing over Supabase Realtime WebSockets
 * and instant cross-tab local BroadcastChannel messaging.
 */
export const dbService = {
  getSyncStatus(): SyncStatus {
    return currentSyncStatus;
  },

  // --- INITIAL DATA FETCHING (Cloud to Client) ---
  async fetchTables(): Promise<Table[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      notifyStatus('syncing', 'Syncing tables from cloud...');
      const { data, error } = await supabase
        .from('game_tables')
        .select('*')
        .order('name', { ascending: true });

      if (error) {
        console.warn('[DB Sync] Fetch tables deferred:', error.message);
        notifyStatus('error', error.message || 'Cloud sync error');
        return null;
      }

      if (!data || data.length === 0) {
        // Auto-seed cloud database with venue's default 6 cue tables
        console.log('[DB Sync] Empty cloud tables detected, seeding default 6 tables...');
        for (const tbl of INITIAL_TABLES) {
          await this.syncTable(tbl);
        }
        notifyStatus('connected', 'All 6 default tables seeded to cloud');
        return INITIAL_TABLES;
      }

      const fetchedTables = data.map(mapRowToTable);

      // Sort tables in canonical venue order: Pool 1-3, Snooker 1-3
      const orderMap: Record<string, number> = {
        tbl_p1: 1,
        tbl_p2: 2,
        tbl_p3: 3,
        tbl_s1: 4,
        tbl_s2: 5,
        tbl_s3: 6,
      };
      fetchedTables.sort((a, b) => (orderMap[a.id] || 99) - (orderMap[b.id] || 99));

      notifyStatus('connected', `${fetchedTables.length} tables synced with cloud`);
      return fetchedTables;
    } catch (e) {
      console.warn('[DB Sync] Tables fetch exception:', e);
      notifyStatus('offline', 'Using cached tables');
      return null;
    }
  },

  async fetchSessions(limitCount = 1000): Promise<TableSession[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('game_sessions')
        .select('*')
        .order('start_time', { ascending: false })
        .limit(limitCount);

      if (error) return null;
      return (data || []).map(mapRowToSession);
    } catch {
      return null;
    }
  },

  async fetchBookings(limitCount = 1000): Promise<TableBooking[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('bookings')
        .select('*')
        .order('booking_date', { ascending: false })
        .limit(limitCount);

      if (error) return null;
      return (data || []).map(mapRowToBooking).reverse();
    } catch {
      return null;
    }
  },

  async fetchCustomers(limitCount = 2000): Promise<Customer[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('name', { ascending: true })
        .limit(limitCount);

      if (error) return null;
      return (data || []).map(mapRowToCustomer);
    } catch {
      return null;
    }
  },

  async fetchBills(limitCount = 1000): Promise<Bill[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('bills')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limitCount);

      if (error) return null;
      return (data || []).map(mapRowToBill);
    } catch {
      return null;
    }
  },

  async fetchBillsPage(
    offset = 0,
    limitCount = 1000
  ): Promise<{ bills: Bill[]; totalCount: number | null } | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error, count } = await supabase
        .from('bills')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + limitCount - 1);

      if (error) return null;
      return {
        bills: (data || []).map(mapRowToBill),
        totalCount: typeof count === 'number' ? count : null,
      };
    } catch {
      return null;
    }
  },

  async fetchBillById(billId: string): Promise<Bill | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('bills')
        .select('*')
        .eq('id', billId)
        .maybeSingle();
      if (error || !data) return null;
      return mapRowToBill(data as Record<string, unknown>);
    } catch {
      return null;
    }
  },

  async fetchOrders(limitCount = 1000): Promise<CafeOrder[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .neq('id', '__TCN_MENU_CONFIG__')
        .order('created_at', { ascending: false })
        .limit(limitCount);

      if (error) return null;
      return (data || []).map(mapRowToOrder);
    } catch {
      return null;
    }
  },

  async fetchOrderById(orderId: string): Promise<CafeOrder | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .maybeSingle();
      if (error || !data) return null;
      return mapRowToOrder(data as Record<string, unknown>);
    } catch {
      return null;
    }
  },

  async fetchWalletTransactions(limitCount = 1000): Promise<WalletTransaction[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('wallet_transactions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limitCount);
      if (error || !data) return null;
      return data.map((r) => mapRowToWalletTransaction(r as Record<string, unknown>));
    } catch {
      return null;
    }
  },

  async fetchIroningLogs(limitCount = 500): Promise<(StoredIroningRecord & { id: string })[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('table_ironing_logs')
        .select('*')
        .order('date', { ascending: false })
        .limit(limitCount);
      if (error || !data) return null;
      return data.map((r) => mapRowToIroningLog(r as Record<string, unknown>));
    } catch {
      return null;
    }
  },

  async syncIroningLogRemote(record: StoredIroningRecord): Promise<void> {
    const id = `${record.date}_${record.tableId}`;
    const full = { ...record, id };
    broadcastLocally('ironing_log', full, 'UPSERT' as SyncAction);
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'ironing_log', action: 'UPSERT', payload: full });
      return;
    }
    try {
      const { error } = await supabase.from('table_ironing_logs').upsert({
        id,
        table_id: record.tableId,
        table_name: record.tableName,
        date: record.date,
        ironed_at: record.ironedAt,
        ironed_by: record.ironedBy,
        notes: record.notes || null,
      });
      if (error) {
        enqueueOfflineMutation({ type: 'ironing_log', action: 'UPSERT', payload: full });
      }
    } catch {
      enqueueOfflineMutation({ type: 'ironing_log', action: 'UPSERT', payload: full });
    }
  },

  async deleteIroningLogRemote(date: string, tableId: string): Promise<void> {
    const id = `${date}_${tableId}`;
    broadcastLocally('ironing_log', { id, date, tableId }, 'DELETE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({
        type: 'ironing_log',
        action: 'DELETE',
        payload: { id, date, tableId, tableName: '', ironedAt: '', ironedBy: '' },
      });
      return;
    }
    try {
      const { error } = await supabase.from('table_ironing_logs').delete().eq('id', id);
      if (error) {
        enqueueOfflineMutation({
          type: 'ironing_log',
          action: 'DELETE',
          payload: { id, date, tableId, tableName: '', ironedAt: '', ironedBy: '' },
        });
      }
    } catch {
      enqueueOfflineMutation({
        type: 'ironing_log',
        action: 'DELETE',
        payload: { id, date, tableId, tableName: '', ironedAt: '', ironedBy: '' },
      });
    }
  },

  async fetchAppSetting<T>(key: string): Promise<T | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', key)
        .maybeSingle();
      if (error || !data || data.value === undefined || data.value === null) return null;
      return data.value as T;
    } catch {
      return null;
    }
  },

  async syncAppSetting<T>(key: string, value: T): Promise<void> {
    broadcastLocally('app_setting', { key, value }, 'UPDATE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'app_setting', action: 'UPSERT', payload: { id: key, key, value } });
      return;
    }
    try {
      const { error } = await supabase.from('app_settings').upsert({
        key,
        value,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        enqueueOfflineMutation({ type: 'app_setting', action: 'UPSERT', payload: { id: key, key, value } });
      }
    } catch {
      enqueueOfflineMutation({ type: 'app_setting', action: 'UPSERT', payload: { id: key, key, value } });
    }
  },

  async fetchMenu(): Promise<MenuItem[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data: cfgData, error: cfgError } = await supabase
        .from('orders')
        .select('*')
        .eq('id', '__TCN_MENU_CONFIG__')
        .maybeSingle();

      if (!cfgError && cfgData && cfgData.items) {
        const parsed = typeof cfgData.items === 'string' ? JSON.parse(cfgData.items) : cfgData.items;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
      return null;
    } catch {
      return null;
    }
  },

  async syncMenu(items: MenuItem[]): Promise<void> {
    broadcastLocally('menu', items, 'UPDATE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'menu', action: 'UPSERT', payload: { id: '__TCN_MENU_CONFIG__', items } });
      return;
    }
    try {
      const { error } = await supabase.from('orders').upsert({
        id: '__TCN_MENU_CONFIG__',
        order_number: 'CONFIG-MENU',
        destination: 'system_config',
        customer_name: 'System Menu Configuration',
        items: JSON.stringify(items),
        subtotal: 0,
        status: 'system',
        is_billed: true,
      });

      if (error) {
        console.warn('[DB Sync] Menu sync error, queued offline:', error.message);
        enqueueOfflineMutation({ type: 'menu', action: 'UPSERT', payload: { id: '__TCN_MENU_CONFIG__', items } });
      }
    } catch (e) {
      console.warn('[DB Sync] Menu sync deferred, queued offline:', e);
      enqueueOfflineMutation({ type: 'menu', action: 'UPSERT', payload: { id: '__TCN_MENU_CONFIG__', items } });
    }
  },

  // --- INVENTORY & STOCK MOVEMENTS ---
  async fetchInventory(): Promise<(Partial<MenuItem> & { id: string })[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('menu_items')
        .select('id, name, category, price, is_available, track_stock, unit, allow_decimal, opening_stock, current_stock, low_stock_threshold, cost_price, supplier_name')
        .order('name', { ascending: true });
      if (error || !data) return null;
      return data.map(mapRowToInventoryItem);
    } catch {
      return null;
    }
  },

  async fetchStockMovements(limitCount = 1000): Promise<StockMovement[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('stock_movements')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limitCount);
      if (error || !data) return null;
      return data.map(mapRowToStockMovement);
    } catch {
      return null;
    }
  },

  async upsertMenuItemMeta(item: MenuItem): Promise<void> {
    broadcastLocally('inventory', item, 'UPDATE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'menu_item_meta', action: 'UPSERT', payload: item });
      return;
    }
    try {
      const { error } = await supabase.rpc('rpc_upsert_menu_item_meta', buildMenuMetaRpcParams(item));
      if (error) {
        logger.warn('DB Sync', 'Menu item meta RPC error, queued offline', error.message);
        enqueueOfflineMutation({ type: 'menu_item_meta', action: 'UPSERT', payload: item });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Menu item meta deferred, queued offline', e);
      enqueueOfflineMutation({ type: 'menu_item_meta', action: 'UPSERT', payload: item });
    }
  },

  async deleteMenuItemMeta(itemId: string): Promise<void> {
    broadcastLocally('inventory', { id: itemId }, 'DELETE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'menu_item_meta', action: 'DELETE', payload: { id: itemId } });
      return;
    }
    try {
      const { error } = await supabase.from('menu_items').delete().eq('id', itemId);
      if (error) {
        logger.warn('DB Sync', 'Delete menu item meta error, queued offline', error.message);
        enqueueOfflineMutation({ type: 'menu_item_meta', action: 'DELETE', payload: { id: itemId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Delete menu item meta deferred', e);
      enqueueOfflineMutation({ type: 'menu_item_meta', action: 'DELETE', payload: { id: itemId } });
    }
  },

  async adjustStockAtomic(req: StockAdjustRequest): Promise<StockAdjustResult> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({
        type: 'stock_movement',
        action: 'UPSERT',
        payload: { ...req, id: req.movementId },
      });
      return { ok: true, queuedOffline: true, movementId: req.movementId };
    }
    try {
      const { data, error } = await supabase.rpc('rpc_adjust_stock_atomic', buildStockAdjustRpcParams(req));

      if (error) {
        logger.warn('DB Sync', 'Stock RPC error, queued offline', error.message);
        enqueueOfflineMutation({
          type: 'stock_movement',
          action: 'UPSERT',
          payload: { ...req, id: req.movementId },
        });
        return { ok: true, queuedOffline: true, movementId: req.movementId };
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        return { ok: false, error: 'Empty stock RPC response' };
      }
      if (!row.ok) {
        return { ok: false, error: String(row.message || 'Stock validation failed') };
      }
      if (!row.skipped) {
        broadcastLocally(
          'inventory',
          {
            id: req.itemId,
            currentStock: Number(row.new_stock),
            trackStock: true,
            isAvailable: Number(row.new_stock) > 0,
          },
          'UPDATE'
        );
      }
      return {
        ok: true,
        skipped: Boolean(row.skipped),
        newStock: row.new_stock !== null && row.new_stock !== undefined ? Number(row.new_stock) : undefined,
        stockBefore: row.stock_before !== null && row.stock_before !== undefined ? Number(row.stock_before) : undefined,
        movementId: row.movement_id ? String(row.movement_id) : req.movementId,
      };
    } catch (e) {
      logger.warn('DB Sync', 'Stock RPC exception, queued offline', e);
      enqueueOfflineMutation({
        type: 'stock_movement',
        action: 'UPSERT',
        payload: { ...req, id: req.movementId },
      });
      return { ok: true, queuedOffline: true, movementId: req.movementId };
    }
  },

  async getNextInvoiceNumber(year: number, existingBills: Bill[]): Promise<string> {
    const fallback = computeNextInvoiceNumber(existingBills, year);
    const supabase = getSupabaseClient();
    if (!supabase) return fallback;
    try {
      const { data, error } = await supabase.rpc('rpc_next_invoice_number');
      if (!error && typeof data === 'string' && data.trim()) {
        return data.trim();
      }
    } catch {
      // Offline / mock fallback
    }
    return fallback;
  },

  async deductWalletSafe(
    customerId: string,
    amount: number,
    billId: string,
    txnId?: string,
    description?: string,
    performedBy?: string
  ): Promise<{ ok: boolean; newBalance?: number; error?: string } | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase.rpc('rpc_deduct_wallet_safe', {
        p_customer_id: customerId,
        p_amount: amount,
        p_bill_id: billId,
        ...(txnId ? { p_txn_id: txnId } : {}),
        ...(description ? { p_description: description } : {}),
        ...(performedBy ? { p_performed_by: performedBy } : {}),
      });
      if (error) return null;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) return null;
      return {
        ok: Boolean(row.ok),
        newBalance: row.new_balance !== null && row.new_balance !== undefined ? Number(row.new_balance) : undefined,
        error: row.message ? String(row.message) : undefined,
      };
    } catch {
      return null;
    }
  },

  async topUpWalletSafe(
    customerId: string,
    amount: number,
    txnId: string,
    description?: string,
    performedBy?: string
  ): Promise<{ ok: boolean; newBalance?: number; queuedOffline?: boolean; error?: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({
        type: 'wallet_topup',
        action: 'UPSERT',
        payload: { id: txnId, customerId, amount, description, performedBy },
      });
      return { ok: true, queuedOffline: true };
    }
    try {
      const { data, error } = await supabase.rpc('rpc_topup_wallet_safe', {
        p_customer_id: customerId,
        p_amount: amount,
        p_txn_id: txnId,
        p_description: description || 'Prepaid Wallet Recharge',
        p_performed_by: performedBy || 'Operator',
      });
      if (error) {
        enqueueOfflineMutation({
          type: 'wallet_topup',
          action: 'UPSERT',
          payload: { id: txnId, customerId, amount, description, performedBy },
        });
        return { ok: true, queuedOffline: true };
      }
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        enqueueOfflineMutation({
          type: 'wallet_topup',
          action: 'UPSERT',
          payload: { id: txnId, customerId, amount, description, performedBy },
        });
        return { ok: true, queuedOffline: true };
      }
      if (!row.ok) {
        return { ok: false, error: row.message ? String(row.message) : 'Top-up failed' };
      }
      return {
        ok: true,
        newBalance: row.new_balance !== null && row.new_balance !== undefined ? Number(row.new_balance) : undefined,
      };
    } catch {
      enqueueOfflineMutation({
        type: 'wallet_topup',
        action: 'UPSERT',
        payload: { id: txnId, customerId, amount, description, performedBy },
      });
      return { ok: true, queuedOffline: true };
    }
  },

  enqueueOfflineWalletDeduct(payload: WalletRpcMutationPayload): void {
    enqueueOfflineMutation({
      type: 'wallet_deduct',
      action: 'UPSERT',
      payload,
    });
  },

  async startTableSessionAtomic(
    session: TableSession,
    table: Table
  ): Promise<{ ok: boolean; conflict?: boolean; error?: string }> {
    broadcastLocally('session', session, 'UPDATE');
    broadcastLocally('table', table, 'UPDATE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({
        type: 'session_start',
        action: 'UPSERT',
        payload: { id: session.id, session, table },
      });
      return { ok: true };
    }
    try {
      const payload = buildSessionUpsertPayload(session);
      const { data, error } = await supabase.rpc('rpc_start_table_session_safe', {
        p_session_id: session.id,
        p_table_id: session.tableId,
        p_table_name: session.tableName,
        p_table_type: session.tableType,
        p_rate_per_hour: session.ratePerHour,
        p_start_time: session.startTime,
        p_customer_name: session.primaryCustomerName || 'Walk-in Guest',
        p_customer_phone: session.primaryCustomerPhone || null,
        p_customer_id: session.customerId || null,
        p_players_count: session.playersCount || 2,
        p_notes: String(payload.notes || ''),
      });
      const row = Array.isArray(data) ? data[0] : data;
      if (row && row.ok === false) {
        return {
          ok: false,
          conflict: true,
          error: row.message ? String(row.message) : 'Table is already occupied on another device.',
        };
      }
      if (error || !row) {
        // Fallback for offline/mock environments without rpc_start_table_session_safe
        await this.syncSession(session);
        await this.syncTable(table);
        return { ok: true };
      }
      return { ok: true };
    } catch {
      enqueueOfflineMutation({
        type: 'session_start',
        action: 'UPSERT',
        payload: { id: session.id, session, table },
      });
      return { ok: true };
    }
  },

  // --- TABLES WRITE & SYNC ---
  async syncTable(table: Table): Promise<void> {
    broadcastLocally('table', table, 'UPDATE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'table', action: 'UPSERT', payload: table });
      return;
    }
    try {
      const { error } = await upsertTableRowWithFallback(supabase, table);

      if (error) {
        console.warn('[DB Sync] Table upsert error, queued offline:', error.message);
        enqueueOfflineMutation({ type: 'table', action: 'UPSERT', payload: table });
      }
    } catch (e) {
      console.warn('[DB Sync] Table upsert deferred, queued offline:', e);
      enqueueOfflineMutation({ type: 'table', action: 'UPSERT', payload: table });
    }
  },

  async deleteTableRemote(tableId: string): Promise<void> {
    broadcastLocally('table', { id: tableId } as Table, 'DELETE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'table', action: 'DELETE', payload: { id: tableId } });
      return;
    }
    try {
      const { error } = await supabase.from('game_tables').delete().eq('id', tableId);
      if (error) {
        logger.warn('DB Sync', 'Table delete error, queued offline', error.message);
        enqueueOfflineMutation({ type: 'table', action: 'DELETE', payload: { id: tableId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Table delete deferred, queued offline', e);
      enqueueOfflineMutation({ type: 'table', action: 'DELETE', payload: { id: tableId } });
    }
  },

  // --- SESSIONS WRITE & SYNC ---
  async syncSession(session: TableSession): Promise<void> {
    broadcastLocally('session', session, 'UPDATE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'session', action: 'UPSERT', payload: session });
      return;
    }
    try {
      // Pack extra metadata safely into notes text field so PostgreSQL column constraints are never violated
      const extraMeta = {
        notes: session.notes || null,
        playerNames: session.playerNames || [],
        linkedCafeOrderIds: session.linkedCafeOrderIds || [],
        isDeleted: session.isDeleted || false,
        deletedAt: session.deletedAt || null,
        deletedBy: session.deletedBy || null,
        deleteReason: session.deleteReason || null,
      };

      const { error } = await supabase.from('game_sessions').upsert({
        id: session.id,
        table_id: session.tableId,
        table_name: session.tableName,
        table_type: session.tableType,
        rate_per_hour: session.ratePerHour,
        start_time: session.startTime,
        end_time: session.endTime || null,
        paused_at: session.pausedAt || null,
        total_paused_duration_ms: session.totalPausedDurationMs || 0,
        customer_name: session.primaryCustomerName || 'Walk-in Guest',
        customer_phone: session.primaryCustomerPhone || null,
        customer_id: session.customerId || null,
        players_count: session.playersCount || 1,
        status: session.status,
        notes: JSON.stringify(extraMeta),
      });

      if (error) {
        console.warn('[DB Sync] Session upsert error, queued offline:', error.message);
        enqueueOfflineMutation({ type: 'session', action: 'UPSERT', payload: session });
      }
    } catch (e) {
      console.warn('[DB Sync] Session sync deferred, queued offline:', e);
      enqueueOfflineMutation({ type: 'session', action: 'UPSERT', payload: session });
    }
  },

  async deleteSessionRemote(sessionId: string): Promise<void> {
    broadcastLocally('session', { id: sessionId } as TableSession, 'DELETE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'session', action: 'DELETE', payload: { id: sessionId } });
      return;
    }
    try {
      const { error } = await supabase.from('game_sessions').delete().eq('id', sessionId);
      if (error) {
        logger.warn('DB Sync', 'Session delete error, queued offline', error.message);
        enqueueOfflineMutation({ type: 'session', action: 'DELETE', payload: { id: sessionId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Session delete deferred, queued offline', e);
      enqueueOfflineMutation({ type: 'session', action: 'DELETE', payload: { id: sessionId } });
    }
  },

  // --- BOOKINGS WRITE & SYNC ---
  async syncBooking(booking: TableBooking): Promise<void> {
    broadcastLocally('booking', booking, 'UPDATE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'booking', action: 'UPSERT', payload: booking });
      return;
    }
    try {
      const { error } = await supabase.from('bookings').upsert({
        id: booking.id,
        table_id: booking.tableId,
        table_name: booking.tableName,
        customer_name: booking.customerName,
        customer_phone: booking.customerPhone,
        booking_date: booking.bookingDate,
        start_time: booking.startTime,
        duration_minutes: booking.durationMinutes,
        advance_deposit: booking.advanceDeposit,
        players_count: booking.playersCount,
        status: booking.status,
        notes: booking.notes || null,
        created_at: booking.createdAt,
      });
      if (error) {
        console.warn('[DB Sync] Booking sync error, queued offline:', error);
        enqueueOfflineMutation({ type: 'booking', action: 'UPSERT', payload: booking });
      }
    } catch (e) {
      console.warn('[DB Sync] Booking sync deferred, queued offline:', e);
      enqueueOfflineMutation({ type: 'booking', action: 'UPSERT', payload: booking });
    }
  },

  async deleteBookingRemote(bookingId: string): Promise<void> {
    broadcastLocally('booking', { id: bookingId } as TableBooking, 'DELETE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'booking', action: 'DELETE', payload: { id: bookingId } });
      return;
    }
    try {
      const { error } = await supabase.from('bookings').delete().eq('id', bookingId);
      if (error) {
        logger.warn('DB Sync', 'Booking delete error, queued offline', error.message);
        enqueueOfflineMutation({ type: 'booking', action: 'DELETE', payload: { id: bookingId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Booking delete deferred, queued offline', e);
      enqueueOfflineMutation({ type: 'booking', action: 'DELETE', payload: { id: bookingId } });
    }
  },

  async clearAllBookingsRemote(): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    try {
      const { error } = await supabase.from('bookings').delete().neq('id', 'non_existent_key');
      if (error) {
        logger.warn('DB Sync', 'Clear bookings remote error', error.message);
      }
    } catch (e) {
      logger.warn('DB Sync', 'Clear bookings deferred', e);
    }
  },

  // --- BILLS WRITE & SYNC ---
  async syncBillWithStatus(bill: Bill): Promise<{ success: boolean; queuedOffline?: boolean; error?: string }> {
    broadcastLocally('bill', bill, 'INSERT');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'bill', action: 'UPSERT', payload: bill });
      return { success: true, queuedOffline: true };
    }
    try {
      const billProbeExpired = Date.now() - billsProbeCheckedAt > SCHEMA_PROBE_TTL_MS;
      const includeUpdatedAtCol = billsTableSupportsUpdatedAt !== false || billProbeExpired;
      let { error } = await supabase
        .from('bills')
        .upsert(buildBillUpsertPayload(bill, includeUpdatedAtCol));

      // Fallback cleanly if live PostgREST schema does not yet expose `updated_at` or `table_type`
      if (
        error &&
        includeUpdatedAtCol &&
        (error.message?.includes('updated_at') || error.message?.includes('table_type') || error.code === 'PGRST204')
      ) {
        billsTableSupportsUpdatedAt = false;
        billsProbeCheckedAt = Date.now();
        const retry = await supabase
          .from('bills')
          .upsert(buildBillUpsertPayload(bill, false));
        error = retry.error;
      } else if (!error && includeUpdatedAtCol && bill.updatedAt) {
        billsTableSupportsUpdatedAt = true;
        billsProbeCheckedAt = Date.now();
      }

      if (error) {
        console.warn('[DB Sync] Bill upsert error, queued offline:', error.message);
        enqueueOfflineMutation({ type: 'bill', action: 'UPSERT', payload: bill });
        return { success: false, queuedOffline: true, error: error.message };
      }

      return { success: true };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Network error syncing bill';
      console.warn('[DB Sync] Bill sync deferred, queued offline:', e);
      enqueueOfflineMutation({ type: 'bill', action: 'UPSERT', payload: bill });
      return { success: false, queuedOffline: true, error: message };
    }
  },

  async syncBill(bill: Bill): Promise<void> {
    await this.syncBillWithStatus(bill);
  },

  async deleteBillRemote(billId: string): Promise<void> {
    broadcastLocally('bill', { id: billId } as Bill, 'DELETE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'bill', action: 'DELETE', payload: { id: billId } });
      return;
    }
    try {
      const { error } = await supabase.from('bills').delete().eq('id', billId);
      if (error) {
        logger.warn('DB Sync', 'Bill delete error, queued offline', error.message);
        enqueueOfflineMutation({ type: 'bill', action: 'DELETE', payload: { id: billId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Bill delete deferred, queued offline', e);
      enqueueOfflineMutation({ type: 'bill', action: 'DELETE', payload: { id: billId } });
    }
  },

  async clearAllBillsRemote(): Promise<void> {
    broadcastLocally('bill', { id: '__ALL__' } as Bill, 'DELETE');
    const supabase = getSupabaseClient();
    if (!supabase) return;
    try {
      const { error } = await supabase.from('bills').delete().neq('id', 'non_existent_key');
      if (error) {
        logger.warn('DB Sync', 'Clear bills remote error', error.message);
      }
    } catch (e) {
      logger.warn('DB Sync', 'Clear bills deferred', e);
    }
  },

  // --- CUSTOMERS WRITE & SYNC ---
  async syncCustomer(customer: Customer): Promise<void> {
    broadcastLocally('customer', customer, 'UPDATE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'customer', action: 'UPSERT', payload: customer });
      return;
    }
    try {
      const { error } = await supabase.from('customers').upsert({
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email || null,
        tier: customer.tier,
        wallet_balance: customer.walletBalance,
        total_visits: customer.totalVisits,
        total_spent: customer.totalSpent,
        preferred_game: customer.preferredGame,
        notes: customer.notes || null,
      });
      if (error) {
        logger.warn('DB Sync', 'Customer sync error, queued offline', error.message);
        enqueueOfflineMutation({ type: 'customer', action: 'UPSERT', payload: customer });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Customer sync deferred, queued offline', e);
      enqueueOfflineMutation({ type: 'customer', action: 'UPSERT', payload: customer });
    }
  },

  async deleteCustomerRemote(customerId: string): Promise<void> {
    broadcastLocally('customer', { id: customerId } as Customer, 'DELETE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'customer', action: 'DELETE', payload: { id: customerId } });
      return;
    }
    try {
      const { error } = await supabase.from('customers').delete().eq('id', customerId);
      if (error) {
        logger.warn('DB Sync', 'Customer delete error, queued offline', error.message);
        enqueueOfflineMutation({ type: 'customer', action: 'DELETE', payload: { id: customerId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Customer delete deferred, queued offline', e);
      enqueueOfflineMutation({ type: 'customer', action: 'DELETE', payload: { id: customerId } });
    }
  },

  async clearAllCustomersRemote(): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    try {
      const { error } = await supabase.from('customers').delete().neq('id', 'non_existent_key');
      if (error) {
        logger.warn('DB Sync', 'Clear customers remote error', error.message);
      }
    } catch (e) {
      logger.warn('DB Sync', 'Clear customers deferred', e);
    }
  },

  // --- ORDERS WRITE & SYNC ---
  async syncOrder(order: CafeOrder): Promise<void> {
    broadcastLocally('order', order, 'UPDATE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'order', action: 'UPSERT', payload: order });
      return;
    }
    try {
      const orderMeta = {
        items: order.items,
        isDeleted: order.isDeleted || false,
        deletedAt: order.deletedAt || null,
        deletedBy: order.deletedBy || null,
        deleteReason: order.deleteReason || null,
        billId: order.billId || null,
        servedAt: order.servedAt || null,
      };

      const { error } = await supabase.from('orders').upsert({
        id: order.id,
        order_number: order.orderNumber,
        destination: order.destination,
        table_id: order.tableId || null,
        table_name: order.tableName || null,
        customer_name: order.customerName,
        items: JSON.stringify(orderMeta),
        subtotal: order.subtotal,
        status: order.status,
        is_billed: order.isBilled,
        created_at: order.createdAt,
      });
      if (error) {
        logger.warn('DB Sync', 'Order sync error, queued offline', error.message);
        enqueueOfflineMutation({ type: 'order', action: 'UPSERT', payload: order });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Order sync deferred, queued offline', e);
      enqueueOfflineMutation({ type: 'order', action: 'UPSERT', payload: order });
    }
  },

  async deleteOrderRemote(orderId: string): Promise<void> {
    broadcastLocally('order', { id: orderId } as CafeOrder, 'DELETE');
    const supabase = getSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'order', action: 'DELETE', payload: { id: orderId } });
      return;
    }
    try {
      const { error } = await supabase.from('orders').delete().eq('id', orderId);
      if (error) {
        logger.warn('DB Sync', 'Order delete error, queued offline', error.message);
        enqueueOfflineMutation({ type: 'order', action: 'DELETE', payload: { id: orderId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Order delete deferred, queued offline', e);
      enqueueOfflineMutation({ type: 'order', action: 'DELETE', payload: { id: orderId } });
    }
  },

  // --- REALTIME SUBSCRIPTIONS (Cross-Device WebSockets) ---
  initRealtimeSubscription(): () => void {
    const supabase = getSupabaseClient();
    if (!supabase) {
      notifyStatus('offline', 'Local offline storage mode');
      return () => {};
    }

    if (realtimeChannel) {
      return () => {};
    }

    notifyStatus('syncing', 'Connecting realtime sync...');

    try {
      realtimeChannel = supabase
        .channel('tcn-live-cloud-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'game_tables' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const rawRow = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!rawRow || !rawRow['id']) return;
            const table = mapRowToTable(rawRow);
            tableListeners.forEach((l) => l(table, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'game_sessions' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const rawRow = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!rawRow || !rawRow['id']) return;
            const session = mapRowToSession(rawRow);
            sessionListeners.forEach((l) => l(session, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'bookings' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const rawRow = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!rawRow || !rawRow['id']) return;
            const booking = mapRowToBooking(rawRow);
            bookingListeners.forEach((l) => l(booking, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'customers' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const rawRow = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!rawRow || !rawRow['id']) return;
            const customer = mapRowToCustomer(rawRow);
            customerListeners.forEach((l) => l(customer, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'bills' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const rawRow = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!rawRow || !rawRow['id']) return;
            const bill = mapRowToBill(rawRow);
            billListeners.forEach((l) => l(bill, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const raw = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!raw || !raw['id']) return;
            if (raw['id'] === '__TCN_MENU_CONFIG__' && action !== 'DELETE') {
              try {
                const itemsRaw = raw['items'];
                const items = typeof itemsRaw === 'string' ? JSON.parse(itemsRaw) : itemsRaw;
                menuListeners.forEach((l) => l(items));
              } catch (e) {
                console.warn('[DB Sync] Realtime menu parse error:', e);
              }
              return;
            }
            const order = mapRowToOrder(raw);
            orderListeners.forEach((l) => l(order, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'menu_items' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const raw = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!raw || !raw['id']) return;
            inventoryListeners.forEach((l) => l(mapRowToInventoryItem(raw), action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'stock_movements' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const r = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!r || !r['id']) return;
            stockMovementListeners.forEach((l) => l(mapRowToStockMovement(r), action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'wallet_transactions' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const r = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!r || !r['id']) return;
            walletTransactionListeners.forEach((l) => l(mapRowToWalletTransaction(r), action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'table_ironing_logs' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const r = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!r || !r['id']) return;
            ironingLogListeners.forEach((l) => l(mapRowToIroningLog(r), action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'app_settings' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            if (action === 'DELETE') return;
            const r = payload.new as Record<string, unknown> | undefined;
            if (!r || !r['key']) return;
            appSettingListeners.forEach((l) => l(String(r['key']), r['value']));
          }
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            notifyStatus('connected', 'Live cloud connected');
          } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
            notifyStatus('offline', 'Cloud sync channel closed');
          }
        });
    } catch (e) {
      console.warn('[DB Sync] Realtime subscription failed:', e);
      notifyStatus('offline', 'Operating in local offline mode');
    }

    return () => {
      if (realtimeChannel && supabase) {
        supabase.removeChannel(realtimeChannel);
        realtimeChannel = null;
      }
    };
  },

  // --- LISTENER REGISTRATIONS ---
  onTableChange(cb: Listener<Table>): () => void {
    tableListeners.add(cb);
    return () => tableListeners.delete(cb);
  },

  onSessionChange(cb: Listener<TableSession>): () => void {
    sessionListeners.add(cb);
    return () => sessionListeners.delete(cb);
  },

  onBookingChange(cb: Listener<TableBooking>): () => void {
    bookingListeners.add(cb);
    return () => bookingListeners.delete(cb);
  },

  onCustomerChange(cb: Listener<Customer>): () => void {
    customerListeners.add(cb);
    return () => customerListeners.delete(cb);
  },

  onBillChange(cb: Listener<Bill>): () => void {
    billListeners.add(cb);
    return () => billListeners.delete(cb);
  },

  onOrderChange(cb: Listener<CafeOrder>): () => void {
    orderListeners.add(cb);
    return () => orderListeners.delete(cb);
  },

  onMenuChange(cb: (menu: MenuItem[]) => void): () => void {
    menuListeners.add(cb);
    return () => menuListeners.delete(cb);
  },

  onInventoryChange(cb: Listener<Partial<MenuItem> & { id: string }>): () => void {
    inventoryListeners.add(cb);
    return () => inventoryListeners.delete(cb);
  },

  onStockMovementChange(cb: Listener<StockMovement>): () => void {
    stockMovementListeners.add(cb);
    return () => stockMovementListeners.delete(cb);
  },

  onWalletTransactionChange(cb: Listener<WalletTransaction>): () => void {
    walletTransactionListeners.add(cb);
    return () => walletTransactionListeners.delete(cb);
  },

  onIroningLogChange(cb: Listener<StoredIroningRecord & { id: string }>): () => void {
    ironingLogListeners.add(cb);
    return () => ironingLogListeners.delete(cb);
  },

  onAppSettingChange(cb: (key: string, value: unknown) => void): () => void {
    appSettingListeners.add(cb);
    return () => appSettingListeners.delete(cb);
  },

  onStatusChange(cb: StatusListener): () => void {
    statusListeners.add(cb);
    cb(currentSyncStatus);
    return () => statusListeners.delete(cb);
  },

  // --- OFFLINE QUEUE CONTROLS ---
  getPendingQueueCount(): number {
    return getOfflineQueue().length;
  },

  getPendingEntityIds(type: QueuedMutation['type']): { upserts: Set<string>; deletes: Set<string> } {
    const upserts = new Set<string>();
    const deletes = new Set<string>();
    for (const q of getOfflineQueue()) {
      if (q.type === type && q.payload?.id) {
        if (q.action === 'DELETE') deletes.add(String(q.payload.id));
        else upserts.add(String(q.payload.id));
      }
    }
    return { upserts, deletes };
  },

  onQueueCountChange(cb: (count: number) => void): () => void {
    queueListeners.add(cb);
    cb(getOfflineQueue().length);
    return () => queueListeners.delete(cb);
  },

  async flushOfflineQueue(): Promise<{ success: boolean; syncedCount: number }> {
    const queue = getOfflineQueue();
    if (queue.length === 0) return { success: true, syncedCount: 0 };
    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, syncedCount: 0 };

    notifyStatus('syncing', `Flushing ${queue.length} offline operations...`);
    const remaining: QueuedMutation[] = [];
    let syncedCount = 0;

    for (const item of queue) {
      try {
        if (item.type === 'session') {
          if (item.action === 'DELETE') {
            const { error } = await supabase.from('game_sessions').delete().eq('id', item.payload.id);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('game_sessions')
              .upsert(buildSessionUpsertPayload(item.payload as TableSession));
            if (error) throw error;
          }
        } else if (item.type === 'bill') {
          if (item.action === 'DELETE') {
            const { error } = await supabase.from('bills').delete().eq('id', item.payload.id);
            if (error) throw error;
          } else {
            const b = item.payload as Bill;
            const probeExpired = Date.now() - billsProbeCheckedAt > SCHEMA_PROBE_TTL_MS;
            const includeUpdatedAtCol = billsTableSupportsUpdatedAt !== false || probeExpired;
            let { error } = await supabase
              .from('bills')
              .upsert(buildBillUpsertPayload(b, includeUpdatedAtCol));
            if (
              error &&
              includeUpdatedAtCol &&
              (error.message?.includes('updated_at') || error.message?.includes('table_type') || error.code === 'PGRST204')
            ) {
              billsTableSupportsUpdatedAt = false;
              billsProbeCheckedAt = Date.now();
              const retry = await supabase
                .from('bills')
                .upsert(buildBillUpsertPayload(b, false));
              error = retry.error;
            } else if (!error && includeUpdatedAtCol && b.updatedAt) {
              billsTableSupportsUpdatedAt = true;
              billsProbeCheckedAt = Date.now();
            }
            if (error) throw error;
          }
        } else if (item.type === 'order') {
          if (item.action === 'DELETE') {
            const { error } = await supabase.from('orders').delete().eq('id', item.payload.id);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('orders')
              .upsert(buildOrderUpsertPayload(item.payload as CafeOrder));
            if (error) throw error;
          }
        } else if (item.type === 'menu') {
          const payloadObj = item.payload as { id: string; items?: MenuItem[] };
          const menuItems = Array.isArray(payloadObj?.items) ? payloadObj.items : [];
          const { error } = await supabase.from('orders').upsert({
            id: '__TCN_MENU_CONFIG__',
            order_number: 'CONFIG-MENU',
            destination: 'system_config',
            customer_name: 'System Menu Configuration',
            items: JSON.stringify(menuItems),
            subtotal: 0,
            status: 'system',
            is_billed: true,
          });
          if (error) throw error;
        } else if (item.type === 'table') {
          if (item.action === 'DELETE') {
            const { error } = await supabase.from('game_tables').delete().eq('id', item.payload.id);
            if (error) throw error;
          } else {
            const t = item.payload as Table;
            const { error } = await upsertTableRowWithFallback(supabase, t);
            if (error) throw error;
          }
        } else if (item.type === 'booking') {
          if (item.action === 'DELETE') {
            const { error } = await supabase.from('bookings').delete().eq('id', item.payload.id);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('bookings')
              .upsert(buildBookingUpsertPayload(item.payload as TableBooking));
            if (error) throw error;
          }
        } else if (item.type === 'customer') {
          if (item.action === 'DELETE') {
            const { error } = await supabase.from('customers').delete().eq('id', item.payload.id);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('customers')
              .upsert(buildCustomerUpsertPayload(item.payload as Customer));
            if (error) throw error;
          }
        } else if (item.type === 'menu_item_meta') {
          if (item.action === 'DELETE') {
            const { error } = await supabase.from('menu_items').delete().eq('id', item.payload.id);
            if (error) throw error;
          } else {
            const m = item.payload as MenuItem;
            const { error } = await supabase.rpc('rpc_upsert_menu_item_meta', buildMenuMetaRpcParams(m));
            if (error) throw error;
          }
        } else if (item.type === 'stock_movement') {
          const req = item.payload as StockAdjustRequest & { id: string };
          const { data, error } = await supabase.rpc('rpc_adjust_stock_atomic', buildStockAdjustRpcParams(req));
          if (error) throw error;
          const row = Array.isArray(data) ? data[0] : data;
          if (row && row.ok === false && row.message?.includes('not found')) {
            throw new Error(row.message);
          }
        } else if (item.type === 'session_start') {
          const req = item.payload as SessionStartAtomicPayload;
          const sessPayload = buildSessionUpsertPayload(req.session);
          const { data, error } = await supabase.rpc('rpc_start_table_session_safe', {
            p_session_id: req.session.id,
            p_table_id: req.session.tableId,
            p_table_name: req.session.tableName,
            p_table_type: req.session.tableType,
            p_rate_per_hour: req.session.ratePerHour,
            p_start_time: req.session.startTime,
            p_customer_name: req.session.primaryCustomerName || 'Walk-in Guest',
            p_customer_phone: req.session.primaryCustomerPhone || null,
            p_customer_id: req.session.customerId || null,
            p_players_count: req.session.playersCount || 2,
            p_notes: String(sessPayload.notes || ''),
          });
          const row = Array.isArray(data) ? data[0] : data;
          if (error || !row) {
            if (error && !error.message?.includes('Could not find the function')) throw error;
            await supabase.from('game_sessions').upsert(sessPayload);
            await upsertTableRowWithFallback(supabase, req.table);
          }
        } else if (item.type === 'wallet_topup') {
          const w = item.payload as WalletRpcMutationPayload;
          const { data, error } = await supabase.rpc('rpc_topup_wallet_safe', {
            p_customer_id: w.customerId,
            p_amount: w.amount,
            p_txn_id: w.id,
            p_description: w.description || 'Prepaid Wallet Recharge',
            p_performed_by: w.performedBy || 'Operator',
          });
          if (error) throw error;
          const row = Array.isArray(data) ? data[0] : data;
          if (row && row.ok === false && row.message?.includes('not found')) {
            throw new Error(row.message);
          }
        } else if (item.type === 'wallet_deduct') {
          const w = item.payload as WalletRpcMutationPayload;
          const { data, error } = await supabase.rpc('rpc_deduct_wallet_safe', {
            p_customer_id: w.customerId,
            p_amount: w.amount,
            p_bill_id: w.billId || null,
            p_txn_id: w.id,
            p_description: w.description || null,
            p_performed_by: w.performedBy || 'Operator',
          });
          if (error) throw error;
          const row = Array.isArray(data) ? data[0] : data;
          if (row && row.ok === false && row.message?.includes('not found')) {
            throw new Error(row.message);
          }
        } else if (item.type === 'app_setting') {
          const s = item.payload as AppSettingPayload;
          const { error } = await supabase.from('app_settings').upsert({
            key: s.key,
            value: s.value,
            updated_at: new Date().toISOString(),
          });
          if (error) throw error;
        } else if (item.type === 'ironing_log') {
          const rec = item.payload as StoredIroningRecord & { id: string };
          if (item.action === 'DELETE') {
            const { error } = await supabase.from('table_ironing_logs').delete().eq('id', rec.id);
            if (error) throw error;
          } else {
            const { error } = await supabase.from('table_ironing_logs').upsert({
              id: rec.id,
              table_id: rec.tableId,
              table_name: rec.tableName,
              date: rec.date,
              ironed_at: rec.ironedAt,
              ironed_by: rec.ironedBy,
              notes: rec.notes || null,
            });
            if (error) throw error;
          }
        }
        syncedCount++;
      } catch (e) {
        logger.warn('Offline Queue', `Retry failed for mutation ${item.id}`, e);
        remaining.push(item);
      }
    }

    saveOfflineQueue(remaining);
    notifyStatus(
      'connected',
      remaining.length === 0
        ? 'All offline mutations synced'
        : `${remaining.length} offline operations remaining`
    );
    return { success: remaining.length === 0, syncedCount };
  },

  async checkHealth(): Promise<{
    configured: boolean;
    reachable: boolean;
    offlineQueueDepth: number;
    latencyMs?: number;
    lastError?: string;
  }> {
    const queueDepth = getOfflineQueue().length;
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { configured: false, reachable: false, offlineQueueDepth: queueDepth, lastError: 'Supabase not configured' };
    }
    const started = Date.now();
    try {
      const { error } = await supabase.from('game_tables').select('id').limit(1);
      const latencyMs = Date.now() - started;
      if (error && error.code !== 'PGRST116') {
        return { configured: true, reachable: false, offlineQueueDepth: queueDepth, latencyMs, lastError: error.message };
      }
      return { configured: true, reachable: true, offlineQueueDepth: queueDepth, latencyMs };
    } catch (err) {
      return {
        configured: true,
        reachable: false,
        offlineQueueDepth: queueDepth,
        lastError: err instanceof Error ? err.message : String(err),
      };
    }
  },
};

// Automatic online auto-flush trigger
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    console.info('[TCN Network] Internet connection detected. Flushing offline queue...');
    dbService.flushOfflineQueue();
  });
}
