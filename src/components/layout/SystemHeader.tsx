/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState, useEffect } from 'react';
import { Clock, ShieldCheck, UserCheck, Lock, Menu, X, RefreshCw, UploadCloud } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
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
  const { tables } = useTables();
  const { activeKitchenOrders } = useCafe();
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
      await Promise.all([
        dbService.fetchTables(),
        dbService.fetchSessions(),
        dbService.fetchBookings(),
        dbService.fetchCustomers(),
        dbService.fetchOrders(),
        dbService.fetchBills(),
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

  const occupiedCount = tables.filter((t) => t.status === 'occupied').length;

  return (
    <header className="sticky top-0 z-[1000] min-h-[60px] h-[calc(60px+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top,0px)] bg-[#FFFFFF] border-b border-[#B9BBC6] px-2.5 sm:px-6 flex items-center justify-between gap-2 shrink-0 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] select-none max-w-full overflow-hidden">
      {/* Left: Branding & Status */}
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="md:hidden min-w-[44px] min-h-[44px] -ml-1 rounded-[6px] text-[#15191E] hover:bg-[#15191E]/[0.08] inline-flex items-center justify-center transition-colors shrink-0"
            aria-label="Toggle Navigation Menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        )}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-[8px] bg-[#FF5900] text-white font-medium text-xs flex items-center justify-center shrink-0">
            TCN
          </div>
          <span className="text-[13px] sm:text-[14px] font-medium text-[#15191E] tracking-[-0.01em] truncate">
            The Cue Nation
          </span>
        </div>

        <div className="hidden md:flex items-center gap-2 pl-4 border-l border-[#B9BBC6]">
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

      {/* Right: Sync Status, Clock, User & Lock */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Live Multi-Terminal Cloud Sync Indicator */}
        <div
          className={`flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-[6px] border text-[12px] font-normal transition-colors ${
            syncStatus === 'connected'
              ? 'bg-[#D1F4D2]/60 border-[#0D9926]/30 text-[#0D9926]'
              : syncStatus === 'syncing'
              ? 'bg-[#D5E8FB]/60 border-[#006EF5]/30 text-[#006EF5]'
              : 'bg-[#FFA500]/10 border-[#FFA500]/30 text-[#FF5900]'
          }`}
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
                ? 'bg-[#006EF5] animate-ping'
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
            className="flex items-center gap-1.5 px-2.5 min-h-[44px] rounded-[6px] bg-[#FF5900]/10 border border-[#FF5900]/30 text-[#FF5900] text-[12px] font-medium hover:bg-[#FF5900]/20 transition-colors"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{pendingQueueCount} Queued</span>
          </button>
        )}

        {/* Manual Cloud Refresh Button */}
        <button
          type="button"
          onClick={handleManualSync}
          disabled={isRefreshing}
          title="Force refresh & sync with cloud"
          className="min-h-[44px] min-w-[44px] rounded-[6px] bg-[#FFFFFF] hover:bg-[#15191E]/[0.05] border border-[#B9BBC6] text-[#60646C] hover:text-[#15191E] flex items-center justify-center transition-colors active:scale-95"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#FF5900]' : ''}`} />
        </button>

        {/* Live Clock */}
        <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-[#15191E] bg-[#F3F3F7] border border-[#B9BBC6] px-3 min-h-[40px] rounded-[6px]">
          <Clock className="w-3.5 h-3.5 text-[#FF5900]" />
          <span>{timeString}</span>
        </div>

        {/* User Identity Profile */}
        <div className="hidden sm:flex items-center gap-2 pl-3 border-l border-[#B9BBC6]">
          <div
            className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs font-medium ${
              isAdmin
                ? 'bg-[#FF5900]/15 text-[#FF5900] border-[#FF5900]/30'
                : 'bg-[#D1F4D2] text-[#0D9926] border-[#0D9926]/30'
            }`}
          >
            {currentUser?.initials || 'OP'}
          </div>
          <div className="hidden lg:block text-left">
            <div className="text-[13px] font-medium text-[#15191E] leading-tight">
              {currentUser?.name || 'Operator'}
            </div>
            <div className="text-[11px] text-[#60646C] flex items-center gap-1">
              {isAdmin ? (
                <>
                  <ShieldCheck className="w-3 h-3 text-[#FF5900]" /> {currentUser?.designation || 'Admin'}
                </>
              ) : (
                <>
                  <UserCheck className="w-3 h-3 text-[#0D9926]" /> {currentUser?.designation || 'Staff'}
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
          className="min-h-[44px] min-w-[44px] px-3 rounded-[6px] bg-[#FFFFFF] hover:bg-[#15191E]/[0.08] text-[#60646C] hover:text-[#FF3D00] text-[12px] font-normal transition-colors flex items-center justify-center gap-1.5 border border-[#B9BBC6]"
        >
          <Lock className="w-4 h-4" />
          <span className="hidden sm:inline">Lock</span>
        </button>
      </div>
    </header>
  );
};
