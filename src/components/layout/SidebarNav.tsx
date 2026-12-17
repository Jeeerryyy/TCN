/* Brex Design System – High Contrast, Geometric Inter, Action Orange (#FF5900), Solid Surfaces */

import React, { useEffect } from 'react';
import {
  LayoutDashboard,
  Grid,
  Sliders,
  Calendar,
  Coffee,
  ChefHat,
  Users,
  Receipt,
  BarChart3,
  Package,
  Database,
  Printer,
  KeyRound,
  LogOut,
  Lock,
  ChevronRight,
  X,
  Plus,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useCafe } from '../../context/CafeContext';
import { useTables } from '../../context/TableContext';
import { useAuth } from '../../context/AuthContext';

export type ActiveNavTab =
  | 'dashboard'
  | 'tables'
  | 'table-studio'
  | 'bookings'
  | 'cafe'
  | 'inventory'
  | 'cafe-studio'
  | 'kitchen'
  | 'crm'
  | 'billing'
  | 'reports'
  | 'receipt-settings'
  | 'database'
  | 'security';

interface SidebarNavProps {
  currentTab: ActiveNavTab;
  onSelectTab: (tab: ActiveNavTab) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  currentTab,
  onSelectTab,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const { activeKitchenOrders, lowStockItems } = useCafe();
  const { activeSessionsMap, bookings, openNewBookingModal } = useTables();
  const { currentUser, isAdmin, logout } = useAuth();

  const handleTabClick = (tab: ActiveNavTab) => {
    onSelectTab(tab);
    onCloseMobile?.();
  };

  useEffect(() => {
    if (!isMobileOpen || !onCloseMobile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const activeTablesCount = Object.keys(activeSessionsMap).length;
  const activeBookingsCount = bookings.filter((b) => b.status === 'confirmed').length;

  // 1. Daily Floor Operations (Used every shift by Staff & Admin)
  const operationsItems = [
    {
      id: 'dashboard' as const,
      label: 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'tables' as const,
      label: 'Floor & Tables',
      icon: Grid,
      badge: activeTablesCount > 0 ? activeTablesCount : undefined,
    },
    {
      id: 'bookings' as const,
      label: 'Bookings',
      icon: Calendar,
      badge: activeBookingsCount > 0 ? activeBookingsCount : undefined,
    },
    {
      id: 'cafe' as const,
      label: 'Café POS',
      icon: Coffee,
    },
    {
      id: 'kitchen' as const,
      label: 'Kitchen KOT',
      icon: ChefHat,
      badge: activeKitchenOrders.length > 0 ? activeKitchenOrders.length : undefined,
    },
    {
      id: 'inventory' as const,
      label: 'Stock & Inventory',
      icon: Package,
      badge: lowStockItems.length > 0 ? lowStockItems.length : undefined,
    },
    {
      id: 'billing' as const,
      label: 'Billing & History',
      icon: Receipt,
    },
  ];

  // 2. Executive Management & Business Setup (Admin Only)
  const managementItems = [
    {
      id: 'reports' as const,
      label: 'Revenue Reports',
      icon: BarChart3,
    },
    {
      id: 'crm' as const,
      label: 'Customers & VIP',
      icon: Users,
    },
    {
      id: 'table-studio' as const,
      label: 'Table Studio',
      icon: Sliders,
    },
    {
      id: 'cafe-studio' as const,
      label: 'Menu Studio',
      icon: Coffee,
    },
  ];

  // 3. System & Terminal Configuration (Admin Only)
  const settingsItems = [
    {
      id: 'receipt-settings' as const,
      label: 'Receipt Template',
      icon: Printer,
    },
    {
      id: 'database' as const,
      label: 'Cloud Database',
      icon: Database,
    },
    {
      id: 'security' as const,
      label: 'Security & PINs',
      icon: KeyRound,
    },
  ];

  const renderNavItem = (
    item: {
      id: ActiveNavTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
    },
    compactTablet = false
  ) => {
    const Icon = item.icon;
    const isActive = currentTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleTabClick(item.id)}
        title={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={clsx(
          'w-full min-h-[44px] flex items-center rounded-[8px] text-[13px] whitespace-nowrap transition-colors duration-150 relative',
          compactTablet ? 'md:justify-center md:px-2 lg:justify-between lg:px-3 py-2' : 'justify-between px-3 py-2',
          isActive
            ? 'bg-[#FFF4ED] text-[#C44200] font-semibold border-l-[3px] border-[#FF5900]'
            : 'text-[#15191E] font-normal [@media(hover:hover)]:hover:bg-[#15191E]/[0.06]'
        )}
      >
        <div className={clsx('flex items-center gap-2.5 min-w-0', compactTablet && 'md:justify-center lg:justify-start')}>
          <Icon className={clsx('w-4 h-4 shrink-0', isActive ? 'text-[#C44200]' : 'text-[#60646C]')} aria-hidden="true" />
          <span className={clsx('truncate', compactTablet && 'md:sr-only lg:not-sr-only')}>{item.label}</span>
        </div>
        {item.badge !== undefined && (
          <span
            className={clsx(
              'text-[12px] px-1.5 py-0.5 rounded-[4px] font-semibold font-mono tabular-nums slashed-zero leading-none',
              compactTablet && 'md:absolute md:top-1 md:right-1 lg:static lg:top-auto lg:right-auto',
              isActive
                ? 'bg-[#C44200] text-white'
                : 'bg-[#F3F3F7] text-[#15191E] border border-[#B9BBC6]'
            )}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  const renderNavContent = (compactTablet = false) => (
    <>
      <nav aria-label="Workspace Sections" className="p-2 sm:p-3 flex-1 min-h-0 space-y-2.5 overflow-y-auto">
        {/* Operations Section */}
        <div className="space-y-2">
          <div className={clsx('text-[12px] font-semibold uppercase tracking-[0.04em] text-[#60646C] px-3 mb-1', compactTablet && 'md:sr-only lg:not-sr-only')}>
            Operations
          </div>
          {operationsItems.map((item) => renderNavItem(item, compactTablet))}
        </div>

        {/* Management Section (Admin Only) */}
        {isAdmin && (
          <div className="space-y-2 pt-2.5 border-t border-[#B9BBC6]/50">
            <div className={clsx('text-[12px] font-semibold uppercase tracking-[0.04em] text-[#60646C] px-3 mb-1', compactTablet && 'md:sr-only lg:not-sr-only')}>
              Management
            </div>
            {managementItems.map((item) => renderNavItem(item, compactTablet))}
          </div>
        )}

        {/* System Settings Section (Admin Only) */}
        {isAdmin && (
          <div className="space-y-2 pt-2.5 border-t border-[#B9BBC6]/50">
            <div className={clsx('text-[12px] font-semibold uppercase tracking-[0.04em] text-[#60646C] px-3 mb-1', compactTablet && 'md:sr-only lg:not-sr-only')}>
              Settings
            </div>
            {settingsItems.map((item) => renderNavItem(item, compactTablet))}
          </div>
        )}
      </nav>

      {/* Footer User Profile & Lock Terminal Button */}
      <div className="p-2.5 sm:p-3 border-t border-[#B9BBC6] bg-[#FFFFFF] space-y-2.5 shrink-0">
        {/* Quick New Booking CTA Button in Sticky Footer */}
        <button
          type="button"
          onClick={() => {
            handleTabClick('bookings');
            openNewBookingModal();
          }}
          className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#C44200] [@media(hover:hover)]:hover:bg-[#B84100] active:bg-[#9E3400] active:scale-[0.98] text-white text-[13px] font-semibold whitespace-nowrap flex items-center justify-center gap-1.5 transition-all shadow-tcn-accent"
          title="New Booking"
          aria-label="New Booking"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className={compactTablet ? 'md:sr-only lg:not-sr-only' : ''}>New Booking</span>
        </button>

        <div className={clsx('flex items-center pt-0.5', compactTablet ? 'md:justify-center lg:justify-between' : 'justify-between')}>
          <div className={clsx('flex items-center gap-2.5 min-w-0', compactTablet && 'md:hidden lg:flex')}>
            <div
              className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs font-semibold shrink-0 ${
                isAdmin
                  ? 'bg-[#FFF4ED] text-[#C44200] border-[#FF5900]/30'
                  : 'bg-[#D1F4D2] text-[#096B1A] border-[#0D9926]/30'
              }`}
            >
              {currentUser?.initials || (isAdmin ? 'A' : 'S')}
            </div>
            <div className="truncate">
              <div className="text-[13px] font-medium text-[#15191E] truncate">
                {currentUser?.name || (isAdmin ? 'General Manager' : 'Floor Steward')}
              </div>
              <div className="text-[12px] text-[#60646C]">
                {isAdmin ? 'Admin' : 'Staff'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            title="Lock Terminal / Sign Out"
            aria-label="Lock terminal and sign out"
            className="min-w-[44px] min-h-[44px] rounded-[8px] [@media(hover:hover)]:hover:bg-[#15191E]/[0.08] text-[#60646C] hover:text-[#CF1322] flex items-center justify-center transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );

  const quickFloorItems = operationsItems.filter((item) =>
    ['dashboard', 'tables', 'cafe', 'kitchen'].includes(item.id)
  );
  const drawerOpsItems = operationsItems.filter((item) =>
    ['bookings', 'inventory', 'billing'].includes(item.id)
  );
  const drawerManagementItems = managementItems.filter((item) =>
    ['reports', 'crm'].includes(item.id)
  );
  const drawerSetupItems = [
    ...managementItems.filter((item) => ['table-studio', 'cafe-studio'].includes(item.id)),
    ...settingsItems.filter((item) => item.id !== 'receipt-settings'),
    ...settingsItems.filter((item) => item.id === 'receipt-settings'),
  ];

  const renderMobileNavContent = () => (
    <>
      <nav aria-label="Workspace Sections" className="px-3.5 py-3 flex-1 min-h-0 overflow-y-auto space-y-4">
        {/* 1. Core Views 2x2 Compact Grid (mirrors bottom bar without vertical clutter) */}
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8B8F97] px-1 mb-1.5">
            Floor Quick Jump
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {quickFloorItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={clsx(
                    'min-h-[44px] px-2.5 py-2 rounded-[10px] border text-left flex items-center justify-between gap-1.5 transition-colors overflow-hidden',
                    isActive
                      ? 'bg-[#FFF4ED] border-[#FF5900]/40 text-[#C44200] font-semibold'
                      : 'bg-[#F8F8FA] border-transparent text-[#15191E] font-medium active:bg-[#EFEFF4]'
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={clsx('w-4 h-4 shrink-0', isActive ? 'text-[#C44200]' : 'text-[#60646C]')}
                      aria-hidden="true"
                    />
                    <span className="text-[12.5px] truncate">{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span
                      className={clsx(
                        'text-[11px] px-1.5 py-0.5 rounded-full font-mono tabular-nums font-semibold leading-none shrink-0',
                        isActive ? 'bg-[#C44200] text-white' : 'bg-[#FFFFFF] text-[#15191E] border border-[#D4D6DE]'
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Daily Club Operations */}
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8B8F97] px-1 mb-1">
            Operations &amp; Ledger
          </div>
          <div className="space-y-0.5">
            {drawerOpsItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={clsx(
                    'w-full min-h-[44px] px-3 rounded-[10px] flex items-center justify-between gap-2 text-[13.5px] transition-colors',
                    isActive
                      ? 'bg-[#FFF4ED] text-[#C44200] font-semibold'
                      : 'text-[#15191E] font-medium active:bg-[#F3F3F7]'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={clsx('w-[18px] h-[18px] shrink-0', isActive ? 'text-[#C44200]' : 'text-[#60646C]')}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.badge !== undefined && (
                      <span
                        className={clsx(
                          'text-[11px] px-2 py-0.5 rounded-full font-mono tabular-nums font-semibold leading-none',
                          isActive ? 'bg-[#C44200] text-white' : 'bg-[#FFF4ED] text-[#C44200] border border-[#FF5900]/30'
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                    <ChevronRight className={clsx('w-3.5 h-3.5', isActive ? 'text-[#C44200]' : 'text-[#A0A4AB]')} aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Management & Reports (Admin Only) */}
        {isAdmin && (
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8B8F97] px-1 mb-1">
              Insights &amp; Members
            </div>
            <div className="space-y-0.5">
              {drawerManagementItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTabClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={clsx(
                      'w-full min-h-[44px] px-3 rounded-[10px] flex items-center justify-between gap-2 text-[13.5px] transition-colors',
                      isActive
                        ? 'bg-[#FFF4ED] text-[#C44200] font-semibold'
                        : 'text-[#15191E] font-medium active:bg-[#F3F3F7]'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={clsx('w-[18px] h-[18px] shrink-0', isActive ? 'text-[#C44200]' : 'text-[#60646C]')}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                    <ChevronRight className={clsx('w-3.5 h-3.5 shrink-0', isActive ? 'text-[#C44200]' : 'text-[#A0A4AB]')} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. Studio & Admin Config (Admin Only — Clean Compact 2-Column Tray) */}
        {isAdmin && (
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8B8F97] px-1 mb-1.5">
              Club Setup &amp; System
            </div>
            <div className="bg-[#F8F8FA] border border-[#E6E8EE] rounded-[12px] p-1.5 grid grid-cols-2 gap-1.5">
              {drawerSetupItems.map((item, idx) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                const spanFull = drawerSetupItems.length % 2 === 1 && idx === drawerSetupItems.length - 1;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTabClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={clsx(
                      'min-h-[44px] px-2.5 rounded-[8px] flex items-center gap-2 text-left transition-colors overflow-hidden',
                      spanFull && 'col-span-2',
                      isActive
                        ? 'bg-[#FFFFFF] text-[#C44200] font-semibold shadow-tcn-sm border border-[#FF5900]/30'
                        : 'text-[#15191E] font-medium hover:bg-[#FFFFFF]/80'
                    )}
                  >
                    <Icon
                      className={clsx('w-4 h-4 shrink-0', isActive ? 'text-[#C44200]' : 'text-[#60646C]')}
                      aria-hidden="true"
                    />
                    <span className="text-[12px] truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* Clean Compact Sticky Mobile Action Bar */}
      <div className="px-3.5 py-3 border-t border-[#E6E8EE] bg-[#FFFFFF] flex items-center gap-2 shrink-0 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <button
          type="button"
          onClick={() => {
            handleTabClick('bookings');
            openNewBookingModal();
          }}
          className="flex-1 min-h-[44px] px-3 rounded-[10px] bg-[#C44200] active:bg-[#9E3400] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 shadow-tcn-sm whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>New Booking</span>
        </button>

        <button
          type="button"
          onClick={logout}
          title="Lock Terminal / Sign Out"
          aria-label="Lock terminal and sign out"
          className="min-h-[44px] px-3.5 rounded-[10px] bg-[#F3F3F7] border border-[#D4D6DE] text-[#15191E] active:bg-[#FFF1F0] active:text-[#CF1322] text-[13px] font-medium flex items-center gap-1.5 shrink-0 whitespace-nowrap"
        >
          <Lock className="w-4 h-4 text-[#60646C] shrink-0" aria-hidden="true" />
          <span>Lock</span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Tablet Compact Rail (768-1023px) & Desktop Persistent Sidebar (>=1024px) */}
      <aside className="hidden md:flex md:w-[72px] lg:w-60 bg-[#FFFFFF] border-r border-[#B9BBC6] flex-col shrink-0 overflow-hidden select-none z-10">
        {renderNavContent(true)}
      </aside>

      {/* Minimal Mobile Navigation Drawer (<768px) */}
      {isMobileOpen && (
        <div className="md:hidden fixed inset-0 z-[40] flex">
          <div
            className="fixed inset-0 bg-[#15191E]/50 backdrop-blur-[2px] transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <aside className="relative w-[332px] max-w-[90vw] h-full bg-[#FFFFFF] flex flex-col z-10 shadow-tcn-overlay rounded-r-[20px] overflow-hidden border-r border-[#E6E8EE]">
            {/* Clean Operator + Brand Header */}
            <div className="flex items-center justify-between px-4 pt-3.5 pb-3 border-b border-[#E6E8EE] bg-[#FFFFFF] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={clsx(
                    'w-9 h-9 rounded-full border flex items-center justify-center text-xs font-semibold shrink-0',
                    isAdmin
                      ? 'bg-[#FFF4ED] text-[#C44200] border-[#FF5900]/30'
                      : 'bg-[#D1F4D2] text-[#096B1A] border-[#0D9926]/30'
                  )}
                >
                  {currentUser?.initials || (isAdmin ? 'AD' : 'ST')}
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#15191E] truncate leading-tight">
                    {currentUser?.name || (isAdmin ? 'Administrator' : 'Floor Staff')}
                  </div>
                  <div className="text-[11.5px] text-[#60646C] flex items-center gap-1.5 mt-0.5">
                    <span>{isAdmin ? 'Admin Console' : 'Staff Terminal'}</span>
                    <span className="text-[#D4D6DE]" aria-hidden="true">·</span>
                    <span className="text-[#C44200] font-medium">The Cue Nation</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onCloseMobile}
                className="min-w-[44px] min-h-[44px] rounded-full bg-[#F8F8FA] hover:bg-[#EFEFF4] text-[#60646C] hover:text-[#15191E] flex items-center justify-center transition-colors shrink-0"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {renderMobileNavContent()}
          </aside>
        </div>
      )}
    </>
  );
};
