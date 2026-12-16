/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState, useRef, useEffect } from 'react';
import { SystemHeader } from './SystemHeader';
import { SidebarNav, ActiveNavTab } from './SidebarNav';
import { PWAInstallPrompt } from '../ui/PWAInstallPrompt';
import { LayoutDashboard, Grid, Coffee, ChefHat, Menu, Plus, Phone, MapPin, ArrowUp } from 'lucide-react';
import { useCafe } from '../../context/CafeContext';
import { useTables } from '../../context/TableContext';
import { getReceiptConfig } from '../../utils/receiptStorage';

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
  const [scrollProgress, setScrollProgress] = useState(0);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const { activeKitchenOrders } = useCafe();
  const { activeSessionsMap, openNewBookingModal } = useTables();
  const activeTablesCount = Object.keys(activeSessionsMap).length;
  const venueConfig = getReceiptConfig();

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
      setScrollProgress(0);
    }
  }, [currentTab]);

  const handleMainScroll = () => {
    const el = mainScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 8) {
      setScrollProgress(0);
      return;
    }
    setScrollProgress(Math.min(100, Math.max(0, (el.scrollTop / maxScroll) * 100)));
  };

  return (
    <div className="flex flex-col h-screen h-[100dvh] w-full max-w-full overflow-x-clip bg-[#F3F3F7] text-[#15191E]">
      {/* Slim unobtrusive reading/scroll progress indicator */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[2px] z-[1100] pointer-events-none bg-transparent"
      >
        <div
          className="h-full bg-[#FF5900] transition-[width] duration-75 ease-out"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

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
        <main
          ref={mainScrollRef}
          onScroll={handleMainScroll}
          className="flex-1 min-w-0 overflow-y-auto overflow-x-clip tcn-canvas-gradient p-3.5 sm:p-6 lg:p-8 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-8 flex flex-col"
        >
          <div className="max-w-[1440px] mx-auto w-full flex-1 scroll-mt-20">
            {children}
          </div>

          <footer className="max-w-[1440px] mx-auto w-full mt-10 pt-5 pb-2 border-t border-[#B9BBC6]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#60646C]">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 min-w-0">
              <span className="font-semibold text-[#15191E] tracking-[-0.01em] whitespace-nowrap">
                {venueConfig.venueName}
              </span>
              {venueConfig.addressLine && (
                <span className="inline-flex items-center gap-1 text-[#60646C] truncate">
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-[#60646C]" aria-hidden="true" />
                  <span className="truncate">{venueConfig.addressLine}</span>
                </span>
              )}
              {venueConfig.contactPhone && (
                <a
                  href={`tel:${venueConfig.contactPhone.replace(/[^+\d]/g, '')}`}
                  className="min-h-[44px] px-1.5 inline-flex items-center gap-1 text-[#15191E] hover:text-[#FF5900] font-mono tabular-nums whitespace-nowrap transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0 text-[#FF5900]" aria-hidden="true" />
                  <span>{venueConfig.contactPhone}</span>
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <span>&copy; {new Date().getFullYear()} The Cue Nation &middot; Operations Suite</span>
              <button
                type="button"
                onClick={() => mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                className="min-h-[44px] px-3 rounded-[6px] border border-[#B9BBC6] bg-[#FFFFFF] text-[#15191E] [@media(hover:hover)]:hover:border-[#FF5900] [@media(hover:hover)]:hover:text-[#FF5900] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                aria-label="Scroll back to top"
              >
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Top</span>
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Bottom Navigation Bar for Mobile */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 min-h-[60px] pb-[max(env(safe-area-inset-bottom),6px)] pt-1 bg-[#FFFFFF]/92 backdrop-blur-md border-t border-[#B9BBC6] grid grid-cols-6 items-center z-[900] select-none shadow-[0px_-4px_16px_rgba(21,25,30,0.08)]"
      >
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          aria-current={currentTab === 'dashboard' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[48px] transition-colors ${currentTab === 'dashboard' ? 'text-[#C44200]' : 'text-[#60646C]'}`}
        >
          <LayoutDashboard className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] mt-0.5 font-medium">Floor</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('tables')}
          aria-current={currentTab === 'tables' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[48px] relative transition-colors ${currentTab === 'tables' ? 'text-[#C44200]' : 'text-[#60646C]'}`}
        >
          <Grid className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] mt-0.5 font-medium">Tables</span>
          {activeTablesCount > 0 && (
            <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-[#0D9926]" aria-hidden="true" />
          )}
        </button>

        {/* Central Mobile Action Button: Book */}
        <button
          type="button"
          onClick={() => {
            onSelectTab('bookings');
            openNewBookingModal();
          }}
          className="flex flex-col items-center justify-center min-h-[48px] relative transition-colors text-[#C44200] group"
          title="Create New Table Booking"
          aria-label="Create new table booking"
        >
          <div className="w-6 h-6 rounded-full tcn-accent-gradient text-white flex items-center justify-center shadow-[0px_2px_8px_rgba(255,89,0,0.28)]">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </div>
          <span className="text-[11px] mt-0.5 font-medium text-[#C44200]">Book</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('cafe')}
          aria-current={currentTab === 'cafe' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[48px] transition-colors ${currentTab === 'cafe' ? 'text-[#C44200]' : 'text-[#60646C]'}`}
        >
          <Coffee className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] mt-0.5 font-medium">Café</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('kitchen')}
          aria-current={currentTab === 'kitchen' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[48px] relative transition-colors ${currentTab === 'kitchen' ? 'text-[#C44200]' : 'text-[#60646C]'}`}
        >
          <ChefHat className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] mt-0.5 font-medium">Kitchen</span>
          {activeKitchenOrders.length > 0 && (
            <span className="absolute top-1 right-2 min-w-[16px] h-[16px] px-1 text-[10px] font-mono font-medium tabular-nums text-white bg-[#FF5900] rounded-full flex items-center justify-center">
              {activeKitchenOrders.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setIsMobileNavOpen(true)}
          className={`flex flex-col items-center justify-center min-h-[48px] transition-colors ${isMobileNavOpen ? 'text-[#C44200]' : 'text-[#60646C]'}`}
          aria-label="Open more navigation tabs"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] mt-0.5 font-medium">More</span>
        </button>
      </nav>
    </div>
  );
};

