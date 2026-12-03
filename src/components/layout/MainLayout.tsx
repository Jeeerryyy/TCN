/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState } from 'react';
import { SystemHeader } from './SystemHeader';
import { SidebarNav, ActiveNavTab } from './SidebarNav';
import { PWAInstallPrompt } from '../ui/PWAInstallPrompt';
import { LayoutDashboard, Grid, Coffee, ChefHat, Menu, Plus } from 'lucide-react';
import { useCafe } from '../../context/CafeContext';
import { useTables } from '../../context/TableContext';

interface MainLayoutProps {
  currentTab: ActiveNavTab;
  onSelectTab: (tab: ActiveNavTab) => void;
  children: React.ReactNode;
}

export const MainLayout: React.FC<MainLayoutProps> = ({
  currentTab,
  onSelectTab,
  children,
}) => {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const { activeKitchenOrders } = useCafe();
  const { activeSessionsMap, openNewBookingModal } = useTables();
  const activeTablesCount = Object.keys(activeSessionsMap).length;

  return (
    <div className="flex flex-col h-screen h-[100dvh] w-full max-w-full overflow-hidden bg-[#F3F3F7] text-[#15191E]">
      {/* Top Header */}
      <SystemHeader
        onToggleMobileMenu={() => setIsMobileNavOpen(!isMobileNavOpen)}
        isMobileMenuOpen={isMobileNavOpen}
      />

      {/* PWA & iOS Install Banner */}
      <PWAInstallPrompt />

      {/* Main Body with Sidebar */}
      <div className="flex flex-1 min-w-0 overflow-hidden relative">
        <SidebarNav
          currentTab={currentTab}
          onSelectTab={onSelectTab}
          isMobileOpen={isMobileNavOpen}
          onCloseMobile={() => setIsMobileNavOpen(false)}
        />
        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden bg-[#F3F3F7] p-3.5 sm:p-6 lg:p-8 pb-24 md:pb-8">
          <div className="max-w-[1440px] mx-auto w-full">
            {children}
          </div>
        </main>
      </div>

      {/* Bottom Navigation Bar for Mobile */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 min-h-[60px] pb-[max(env(safe-area-inset-bottom),4px)] pt-1 bg-[#FFFFFF] border-t border-[#B9BBC6] grid grid-cols-6 items-center z-[900] select-none shadow-[0px_-2px_8px_rgba(0,0,0,0.06)]"
      >
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className={`flex flex-col items-center justify-center min-h-[48px] transition-colors ${currentTab === 'dashboard' ? 'text-[#FF5900]' : 'text-[#60646C]'}`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[11px] mt-0.5 font-normal">Floor</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('tables')}
          className={`flex flex-col items-center justify-center min-h-[48px] relative transition-colors ${currentTab === 'tables' ? 'text-[#FF5900]' : 'text-[#60646C]'}`}
        >
          <Grid className="w-5 h-5" />
          <span className="text-[11px] mt-0.5 font-normal">Tables</span>
          {activeTablesCount > 0 && (
            <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-[#0D9926]" />
          )}
        </button>

        {/* Central Mobile Action Button: Book */}
        <button
          type="button"
          onClick={() => {
            onSelectTab('bookings');
            openNewBookingModal();
          }}
          className="flex flex-col items-center justify-center min-h-[48px] relative transition-colors text-[#FF5900] group"
          title="Create New Table Booking"
        >
          <div className="w-6 h-6 rounded-full bg-[#FF5900] text-white flex items-center justify-center">
            <Plus className="w-3.5 h-3.5" />
          </div>
          <span className="text-[11px] mt-0.5 font-medium text-[#FF5900]">Book</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('cafe')}
          className={`flex flex-col items-center justify-center min-h-[48px] transition-colors ${currentTab === 'cafe' ? 'text-[#FF5900]' : 'text-[#60646C]'}`}
        >
          <Coffee className="w-5 h-5" />
          <span className="text-[11px] mt-0.5 font-normal">Café</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('kitchen')}
          className={`flex flex-col items-center justify-center min-h-[48px] relative transition-colors ${currentTab === 'kitchen' ? 'text-[#FF5900]' : 'text-[#60646C]'}`}
        >
          <ChefHat className="w-5 h-5" />
          <span className="text-[11px] mt-0.5 font-normal">Kitchen</span>
          {activeKitchenOrders.length > 0 && (
            <span className="absolute top-1 right-2 min-w-[16px] h-[16px] px-1 text-[10px] font-mono font-medium text-white bg-[#FF5900] rounded-full flex items-center justify-center">
              {activeKitchenOrders.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setIsMobileNavOpen(true)}
          className={`flex flex-col items-center justify-center min-h-[48px] transition-colors ${isMobileNavOpen ? 'text-[#FF5900]' : 'text-[#60646C]'}`}
        >
          <Menu className="w-5 h-5" />
          <span className="text-[11px] mt-0.5 font-normal">More</span>
        </button>
      </nav>
    </div>
  );
};

