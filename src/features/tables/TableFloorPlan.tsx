/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState } from 'react';
import { Table } from '../../types/table.types';
import { TableCard } from './TableCard';
import { StartSessionDialog } from './StartSessionDialog';
import { TransferTableModal } from './TransferTableModal';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
import { useBilling } from '../../context/BillingContext';
import { SettleBillModal } from '../billing/SettleBillModal';
import { InvoiceReceipt } from '../billing/InvoiceReceipt';
import { ManualNotebookEntryModal } from '../billing/ManualNotebookEntryModal';
import { CheckCircle2, Clock, Wrench, BookOpen, Coffee } from 'lucide-react';
import { FloorPlanSkeleton } from '../../components/ui/Skeleton';

interface TableFloorPlanProps {
  onNavigateToCafePOS: (tableId?: string) => void;
}

export const TableFloorPlan: React.FC<TableFloorPlanProps> = ({ onNavigateToCafePOS }) => {
  const { tables, isLoading } = useTables();
  const { setSelectedTableId, setCartDestination } = useCafe();
  const { activeBillModal, setActiveBillModal } = useBilling();

  const [activeFilter, setActiveFilter] = useState<'all' | 'pool' | 'snooker'>('all');
  const [sessionModalTable, setSessionModalTable] = useState<Table | null>(null);
  const [transferModalTable, setTransferModalTable] = useState<Table | null>(null);
  const [settleModalState, setSettleModalState] = useState<{ table: Table; autoPaused: boolean } | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);

  if (isLoading && tables.length === 0) {
    return <FloorPlanSkeleton />;
  }

  // Filtered list
  const filteredTables = tables.filter((t) => {
    if (activeFilter === 'all') return true;
    return t.type === activeFilter;
  });

  const availableCount = tables.filter((t) => t.status === 'available').length;
  const occupiedCount = tables.filter((t) => t.status === 'occupied').length;
  const maintenanceCount = tables.filter((t) => t.status === 'maintenance').length;

  const handleAddCafeOrder = (table: Table) => {
    setSelectedTableId(table.id);
    setCartDestination('table');
    onNavigateToCafePOS(table.id);
  };

  return (
    <div className="space-y-6">
      {/* Floor Overview & Quick Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-semibold text-[#000000]">Floor Management</h2>
          <p className="text-[12px] sm:text-[13px] text-[#60646C] mt-0.5 prose-measure">
            Real-time table status, live game clocks, and active tabs across the arena
          </p>
        </div>

        {/* Quick Floor Status Bar with WCAG AA semantic badges & >=8px touch spacing */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#D1F4D2] border border-[#0D9926]/25 px-3 py-1.5 rounded-[6px] text-[12px] font-semibold text-[#096B1A]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#096B1A]" aria-hidden="true" />
            <span className="tabular-nums">{availableCount} Vacant</span>
          </div>
          <div className="flex items-center gap-1.5 bg-[#FFF8E6] border border-[#FFA500]/40 px-3 py-1.5 rounded-[6px] text-[12px] font-semibold text-[#875200]">
            <Clock className="w-3.5 h-3.5 text-[#C44200]" aria-hidden="true" />
            <span className="tabular-nums">{occupiedCount} Live Playing</span>
          </div>
          {maintenanceCount > 0 && (
            <div className="flex items-center gap-1.5 bg-[#F3F3F7] border border-[#B9BBC6] px-3 py-1.5 rounded-[6px] text-[12px] font-semibold text-[#60646C]">
              <Wrench className="w-3.5 h-3.5 text-[#60646C]" aria-hidden="true" />
              <span className="tabular-nums">{maintenanceCount} Maintenance</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setSelectedTableId('');
              setCartDestination('counter');
              onNavigateToCafePOS();
            }}
            className="min-h-[44px] flex items-center gap-1.5 bg-[#FFF4ED] border border-[#FF5900]/35 [@media(hover:hover)]:hover:bg-[#C44200] [@media(hover:hover)]:hover:text-white [@media(hover:hover)]:hover:border-[#C44200] px-3.5 py-2 rounded-[8px] text-[12px] font-semibold text-[#C44200] transition-colors sm:ml-auto group whitespace-nowrap"
            title="Take separate snacks & drinks order without game table"
          >
            <Coffee className="w-4 h-4 text-[#C44200] group-hover:text-white shrink-0" aria-hidden="true" />
            <span>Snacks &amp; Drinks Bill</span>
          </button>
          <button
            type="button"
            onClick={() => setIsManualModalOpen(true)}
            className="min-h-[44px] flex items-center gap-1.5 bg-[#FFFFFF] border border-[#B9BBC6] [@media(hover:hover)]:hover:bg-[#F3F3F7] px-3.5 py-2 rounded-[8px] text-[12px] font-medium text-[#15191E] transition-colors whitespace-nowrap"
            title="Log missed or handwritten session from notebook"
          >
            <BookOpen className="w-4 h-4 text-[#C44200] shrink-0" aria-hidden="true" />
            <span>Notebook Entry</span>
          </button>
        </div>
      </div>

      {/* Segmented Filter Tabs (>= 8px gap-2) */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: `All Tables (${tables.length})` },
          { id: 'pool', label: `Pool (${tables.filter((t) => t.type === 'pool').length})` },
          { id: 'snooker', label: `Snooker (${tables.filter((t) => t.type === 'snooker').length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveFilter(tab.id as typeof activeFilter)}
            aria-pressed={activeFilter === tab.id}
            className={`min-h-[44px] px-4 py-2 rounded-[8px] text-[13px] border whitespace-nowrap transition-colors duration-150 tabular-nums ${
              activeFilter === tab.id
                ? 'bg-[#C44200] border-[#C44200] text-[#FFFFFF] font-semibold shadow-tcn-accent'
                : 'bg-[#FFFFFF] border-[#B9BBC6] text-[#15191E] [@media(hover:hover)]:hover:bg-[#F3F3F7] font-medium'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Empty State vs Grid of Tables */}
      {filteredTables.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] p-8 text-center space-y-3 shadow-tcn-sm">
          <p className="text-[15px] font-semibold text-[#15191E]">No tables match this filter</p>
          <p className="text-[13px] text-[#60646C] max-w-md mx-auto prose-measure">
            Switch filter to All Tables or add new tables inside Table Studio.
          </p>
          {activeFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setActiveFilter('all')}
              className="min-h-[44px] px-4 rounded-[8px] bg-[#C44200] hover:bg-[#B84100] text-white text-[13px] font-semibold transition-colors"
            >
              Show All Tables
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
          {filteredTables.map((table) => (
            <TableCard
              key={table.id}
              table={table}
              onStartSession={(tbl) => setSessionModalTable(tbl)}
              onTransfer={(tbl) => setTransferModalTable(tbl)}
              onAddCafeOrder={handleAddCafeOrder}
              onSettleBill={(tbl, wasPaused) => setSettleModalState({ table: tbl, autoPaused: Boolean(wasPaused) })}
            />
          ))}
        </div>
      )}

      {/* Start Session Dialog */}
      <StartSessionDialog
        table={sessionModalTable}
        isOpen={!!sessionModalTable}
        onClose={() => setSessionModalTable(null)}
      />

      {/* Transfer Table Modal */}
      <TransferTableModal
        sourceTable={transferModalTable}
        isOpen={!!transferModalTable}
        onClose={() => setTransferModalTable(null)}
      />

      {/* Settle Bill Modal */}
      <SettleBillModal
        table={settleModalState?.table || null}
        isOpen={!!settleModalState}
        autoPausedForPreview={Boolean(settleModalState?.autoPaused)}
        onClose={() => setSettleModalState(null)}
      />

      {/* Final Settled Invoice / Receipt Modal */}
      <InvoiceReceipt
        bill={activeBillModal}
        isOpen={!!activeBillModal}
        onClose={() => setActiveBillModal(null)}
      />

      {/* Manual / Notebook Entry Modal */}
      <ManualNotebookEntryModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
      />
    </div>
  );
};
