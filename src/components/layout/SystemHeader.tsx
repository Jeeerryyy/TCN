/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState, useEffect } from 'react';
import { Clock, ShieldCheck, UserCheck, Lock, Menu, X, RefreshCw, UploadCloud } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
import { useCustomers } from '../../context/CustomerContext';
import { useBilling } from '../../context/BillingContext';
import { useAuth } from '../../context/AuthContext';
import { dbService, SyncStatus } from '../../services/db';

interface SystemHeaderProps {
  onToggleMobileMenu?: () => void;
  isMobileMenuOpen?: boolean;
}

export const SystemHeader: React.FC<SystemHeaderProps> = ({
  onToggleMobileMenu,
  isMobileMenuOpen = false,
}) => {
  const { tables, refreshTables } = useTables();
  const { activeKitchenOrders, refreshCafe } = useCafe();
  const { refreshCustomers } = useCustomers();
  const { refreshBills } = useBilling();
  const { currentUser, isAdmin, logout } = useAuth();
  const [timeString, setTimeString] = useState('');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => dbService.getSyncStatus());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(() => dbService.getPendingQueueCount());

  useEffect(() => {
    const unsub = dbService.onStatusChange((status) => {
      setSyncStatus(status);
    });
    const unsubQueue = dbService.onQueueCountChange((count) => {
      setPendingQueueCount(count);
    });
    return () => {
      unsub();
      unsubQueue();
    };
  }, []);

  const handleManualSync = async () => {
    setIsRefreshing(true);
    try {
      await dbService.flushOfflineQueue();
      await Promise.all([
        refreshTables(),
        refreshCafe(),
        refreshCustomers(),
        refreshBills(),
      ]);
    } catch (e) {
      console.warn('[Sync] Manual refresh error:', e);
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  // Clock updates every second
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeString(
        now.toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const occupiedCount = tables.filter((t) => t.status === 'occupied' || t.status === 'paused').length;

  return (
    <header className="sticky top-0 z-[30] min-h-[60px] py-2 pt-[max(env(safe-area-inset-top,0px),0.5rem)] bg-[#FFFFFF] border-b border-[#B9BBC6] px-2.5 sm:px-6 flex items-center justify-between gap-2 shrink-0 shadow-tcn-sm select-none max-w-full overflow-x-clip tcn-landscape-compact-header">
      {/* Left: Branding & Status */}
      <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="md:hidden min-w-[44px] min-h-[44px] rounded-[8px] text-[#15191E] [@media(hover:hover)]:hover:bg-[#15191E]/[0.08] active:bg-[#15191E]/[0.12] inline-flex items-center justify-center transition-colors shrink-0"
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
          </button>
        )}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-[8px] tcn-accent-gradient text-white font-semibold text-[11px] sm:text-xs tracking-[-0.02em] flex items-center justify-center shrink-0 shadow-tcn-accent">
            TCN
          </div>
          <span className="text-[13px] sm:text-[14px] font-semibold text-[#15191E] tracking-[-0.01em] whitespace-nowrap leading-none">
            The Cue Nation
          </span>
        </div>

        <div className="hidden lg:flex items-center gap-2 pl-4 border-l border-[#B9BBC6]">
          <Badge variant={occupiedCount > 0 ? 'rose' : 'emerald'} dot size="sm">
            {occupiedCount} / {tables.length} Active
          </Badge>
          {activeKitchenOrders.length > 0 && (
            <Badge variant="amber" dot size="sm">
              {activeKitchenOrders.length} KOTs
            </Badge>
          )}
        </div>
      </div>

      {/* Right: Sync Status, Clock, User & Lock (>= 8px gap between touch controls) */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Live Multi-Terminal Cloud Sync Indicator */}
        <div
          className={`flex items-center gap-1.5 px-2 sm:px-2.5 min-h-[32px] sm:min-h-[36px] rounded-[8px] border text-[12px] font-medium transition-colors whitespace-nowrap ${
            syncStatus === 'connected'
              ? 'bg-[#D1F4D2]/70 border-[#0D9926]/30 text-[#096B1A]'
              : syncStatus === 'syncing'
              ? 'bg-[#D5E8FB]/70 border-[#006EF5]/30 text-[#0052CC]'
              : 'bg-[#FFF8E6] border-[#FFA500]/40 text-[#875200]'
          }`}
          role="status"
          aria-live="polite"
          title={
            syncStatus === 'connected'
              ? 'Supabase live multi-terminal sync active'
              : syncStatus === 'syncing'
              ? 'Syncing with cloud database...'
              : 'Operating in local offline cache mode'
          }
        >
          <div
            className={`w-2 h-2 rounded-full ${
              syncStatus === 'connected'
                ? 'bg-[#0D9926]'
                : syncStatus === 'syncing'
                ? 'bg-[#006EF5]'
                : 'bg-[#FFA500]'
            }`}
          />
          <span className="hidden sm:inline">
            {syncStatus === 'connected'
              ? 'Synced'
              : syncStatus === 'syncing'
              ? 'Syncing...'
              : 'Offline'}
          </span>
        </div>

        {/* Offline Mutations Pending Flusher */}
        {pendingQueueCount > 0 && (
          <button
            type="button"
            onClick={async () => {
              setIsRefreshing(true);
              await dbService.flushOfflineQueue();
              setIsRefreshing(false);
            }}
            title="Pending offline changes waiting to sync with cloud. Click to sync immediately."
            aria-label={`Sync ${pendingQueueCount} pending offline changes`}
            className="flex items-center gap-1.5 px-2.5 min-h-[44px] rounded-[8px] bg-[#FFF4ED] border border-[#FF5900]/30 text-[#C44200] text-[12px] font-semibold [@media(hover:hover)]:hover:bg-[#FF5900]/15 whitespace-nowrap transition-colors"
          >
            <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline tabular-nums">{pendingQueueCount} Queued</span>
          </button>
        )}

        {/* Manual Cloud Refresh Button */}
        <button
          type="button"
          onClick={handleManualSync}
          disabled={isRefreshing}
          title="Force refresh & sync with cloud"
          aria-label="Sync now with cloud database"
          className="min-h-[44px] min-w-[44px] rounded-[8px] bg-[#FFFFFF] [@media(hover:hover)]:hover:bg-[#15191E]/[0.05] border border-[#B9BBC6] text-[#60646C] hover:text-[#15191E] flex items-center justify-center transition-colors active:scale-95"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#C44200]' : ''}`} aria-hidden="true" />
        </button>

        {/* Live Clock */}
        <div className="hidden sm:flex items-center gap-2 text-xs font-mono tabular-nums slashed-zero text-[#15191E] bg-[#F3F3F7] border border-[#B9BBC6] px-3 min-h-[40px] rounded-[8px] whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-[#C44200] shrink-0" aria-hidden="true" />
          <span>{timeString}</span>
        </div>

        {/* User Identity Profile */}
        <div className="hidden md:flex items-center gap-2 pl-2.5 border-l border-[#B9BBC6]">
          <div
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs font-semibold shrink-0 ${
              isAdmin
                ? 'bg-[#FFF4ED] text-[#C44200] border-[#FF5900]/30'
                : 'bg-[#D1F4D2] text-[#096B1A] border-[#0D9926]/30'
            }`}
          >
            {currentUser?.initials || 'OP'}
          </div>
          <div className="hidden lg:block text-left">
            <div className="text-[13px] font-medium text-[#15191E] leading-tight">
              {currentUser?.name || 'Operator'}
            </div>
            <div className="text-[12px] text-[#60646C] flex items-center gap-1">
              {isAdmin ? (
                <>
                  <ShieldCheck className="w-3 h-3 text-[#C44200]" aria-hidden="true" /> {currentUser?.designation || 'Admin'}
                </>
              ) : (
                <>
                  <UserCheck className="w-3 h-3 text-[#096B1A]" aria-hidden="true" /> {currentUser?.designation || 'Staff'}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Lock Terminal / Logout Button */}
        <button
          type="button"
          onClick={logout}
          title="Lock Terminal"
          aria-label="Lock terminal and sign out"
          className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-[8px] bg-[#FFFFFF] [@media(hover:hover)]:hover:bg-[#15191E]/[0.08] active:scale-[0.98] text-[#60646C] hover:text-[#CF1322] text-[12px] font-medium whitespace-nowrap transition-colors flex items-center justify-center gap-1.5 border border-[#B9BBC6]"
        >
          <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Lock</span>
        </button>
      </div>
    </header>
  );
};
