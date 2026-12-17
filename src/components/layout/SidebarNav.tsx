/* Brex Design System – High Contrast, Geometric Inter, Action Orange (#FF5900), Solid Surfaces */

import React from 'react';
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

  return (
    <>
      {/* Tablet Compact Rail (768-1023px) & Desktop Persistent Sidebar (>=1024px) */}
      <aside className="hidden md:flex md:w-[72px] lg:w-60 bg-[#FFFFFF] border-r border-[#B9BBC6] flex-col shrink-0 overflow-hidden select-none z-10">
        {renderNavContent(true)}
      </aside>

      {/* Mobile Slide-Over "More" Drawer */}
      {isMobileOpen && (
        <div className="md:hidden fixed inset-0 z-[40] flex">
          <div
            className="fixed inset-0 bg-[#15191E]/60 backdrop-blur-sm transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <aside className="relative w-72 max-w-[85vw] h-full bg-[#FFFFFF] flex flex-col z-10 shadow-tcn-overlay border-r border-[#B9BBC6]">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#B9BBC6] bg-[#FFFFFF] shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-[6px] bg-[#FF5900] text-white font-semibold text-xs flex items-center justify-center">
                  TCN
                </div>
                <span className="text-[14px] font-semibold text-[#15191E]">All Sections</span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                className="min-w-[44px] min-h-[44px] rounded-[6px] hover:bg-[#15191E]/[0.08] text-[#60646C] hover:text-[#15191E] flex items-center justify-center transition-colors"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {renderNavContent(false)}
          </aside>
        </div>
      )}
    </>
  );
};
