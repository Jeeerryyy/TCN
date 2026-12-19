/**
 * LocalStorage state persistence helper.
 * Keeps system operational even during internet hiccups or local kiosk reboots.
 */

const STORAGE_VERSION_KEY = 'tcn_schema_version';
const CURRENT_STORAGE_VERSION = 'v4.1.0-clean-cafe-orders';

// Legacy temporary cache keys to purge automatically on schema version bump
const KEYS_TO_PURGE = [
  'tcn_tcn_bookings',
  'tcn_current_user',
];

// Cached operational storage keys cleared during explicit cache sanitization
// (Preserves DB connection keys and terminal PIN configuration across cache resets)
const OPERATIONAL_STORAGE_KEYS = [
  'tcn_tables',
  'tcn_sessions',
  'tcn_bookings',
  'tcn_tcn_bookings',
  'tcn_bookings_backup',
  'tcn_bookings_archive',
  'tcn_bills',
  'tcn_orders',
  'tcn_menu',
  'tcn_stock_movements',
  'tcn_customers',
  'tcn_wallet_txns',
  'tcn_table_ironing_logs',
  'tcn_offline_mutations_queue',
  'tcn_current_user',
  'tcn_pwa_dismissed',
];

// Automatically purge legacy temporary cache keys on version upgrade
if (typeof window !== 'undefined') {
  try {
    const currentVer = localStorage.getItem(STORAGE_VERSION_KEY);
    if (currentVer !== CURRENT_STORAGE_VERSION) {
      KEYS_TO_PURGE.forEach((key) => {
        localStorage.removeItem(key);
      });
      localStorage.setItem(STORAGE_VERSION_KEY, CURRENT_STORAGE_VERSION);
    }
  } catch (e) {
    console.warn('[TCN Storage] Storage version check skipped:', e);
  }
}

export function loadFromStorage<T>(key: string, defaultValue: T): T {
  try {
    const primaryKey = key.startsWith('tcn_') ? key : `tcn_${key}`;
    const raw = localStorage.getItem(primaryKey) || localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[TCN Storage] Failed to load key "${key}", falling back to initial data.`, err);
    return defaultValue;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  try {
    const primaryKey = key.startsWith('tcn_') ? key : `tcn_${key}`;
    localStorage.setItem(primaryKey, JSON.stringify(value));
  } catch (err) {
    console.error(`[TCN Storage] Quota exceeded or error saving "${key}":`, err);
  }
}

export function clearBookingsStorage(): void {
  try {
    localStorage.removeItem('bookings');
    localStorage.removeItem('tcn_bookings');
    localStorage.removeItem('tcn_tcn_bookings');
    localStorage.removeItem('tcn_bookings_backup');
    localStorage.removeItem('tcn_bookings_archive');
    localStorage.removeItem('bookings_backup');
  } catch (e) {
    console.warn('[TCN Storage] Error clearing bookings storage:', e);
  }
}

export function clearBillsStorage(): void {
  try {
    localStorage.removeItem('bills');
    localStorage.removeItem('tcn_bills');
  } catch (e) {
    console.warn('[TCN Storage] Error clearing bills storage:', e);
  }
}

export function clearCustomersStorage(): void {
  try {
    localStorage.removeItem('customers');
    localStorage.removeItem('tcn_customers');
    localStorage.removeItem('wallet_txns');
    localStorage.removeItem('tcn_wallet_txns');
  } catch (e) {
    console.warn('[TCN Storage] Error clearing customers storage:', e);
  }
}

export function clearAllCustomersAndBookings(): void {
  clearBookingsStorage();
  clearCustomersStorage();
}

export function clearAllStorageData(): void {
  try {
    OPERATIONAL_STORAGE_KEYS.forEach((key) => {
      localStorage.removeItem(key);
    });
    clearBookingsStorage();
    clearBillsStorage();
    clearCustomersStorage();
    localStorage.setItem(STORAGE_VERSION_KEY, CURRENT_STORAGE_VERSION);
  } catch (e) {
    console.error('[TCN Storage] Error clearing storage data:', e);
  }
}

// Table Ironing & Maintenance Checklist persistence
export interface StoredIroningRecord {
  tableId: string;
  tableName: string;
  date: string; // YYYY-MM-DD
  ironedAt: string; // ISO timestamp
  ironedBy: string;
  notes?: string;
}

export function loadIroningLogs(): Record<string, StoredIroningRecord> {
  return loadFromStorage<Record<string, StoredIroningRecord>>('table_ironing_logs', {});
}

export function saveIroningLog(record: StoredIroningRecord): void {
  const key = `${record.date}_${record.tableId}`;
  const logs = loadIroningLogs();
  logs[key] = record;
  saveToStorage('table_ironing_logs', logs);
}

export function deleteIroningLog(date: string, tableId: string): void {
  const key = `${date}_${tableId}`;
  const logs = loadIroningLogs();
  if (logs[key]) {
    delete logs[key];
    saveToStorage('table_ironing_logs', logs);
  }
}



