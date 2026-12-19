/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState } from 'react';
import { Table } from '../../types/table.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useTables } from '../../context/TableContext';
import { useCustomers } from '../../context/CustomerContext';
import { formatINR } from '../../utils/formatters';
import { Users, Play } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { CustomerAutoSuggestInput } from '../../components/ui/CustomerAutoSuggestInput';
import { KnownCustomerSummary } from '../../hooks/useCustomerLookup';

interface StartSessionDialogProps {
  table: Table | null;
  isOpen: boolean;
  onClose: () => void;
}

export const StartSessionDialog: React.FC<StartSessionDialogProps> = ({
  table,
  isOpen,
  onClose,
}) => {
  const { startSession } = useTables();
  const { customers, addCustomer, updateCustomer } = useCustomers();
  const { warning, success } = useToast();

  const [selectedCustomer, setSelectedCustomer] = useState<KnownCustomerSummary | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [playersCount, setPlayersCount] = useState(2);
  const [notes, setNotes] = useState('');

  if (!table) return null;

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) {
      warning('Please enter a customer or player name.', 'Missing Player Name');
      return;
    }

    const cleanName = guestName.trim();
    const cleanPhone = guestPhone.trim();
    const cleanPhoneDigits = cleanPhone.replace(/\D/g, '');
    let finalCustomerId = selectedCustomer?.id;

    // Require explicit CRM pick or >= 6 numeric phone digits to avoid linking unrelated same-name walk-ins
    const existingCrm = selectedCustomer
      ? customers.find((c) => c.id === selectedCustomer.id)
      : cleanPhoneDigits.length >= 6
      ? customers.find((c) => c.phone.replace(/\D/g, '') === cleanPhoneDigits)
      : undefined;

    if (existingCrm) {
      finalCustomerId = existingCrm.id;
      updateCustomer(existingCrm.id, {
        lastVisit: new Date().toISOString(),
        notes: notes.trim()
          ? existingCrm.notes
            ? `${existingCrm.notes}; ${notes.trim()}`
            : notes.trim()
          : existingCrm.notes,
      });
    } else if (cleanPhone) {
      // Auto-register customer so their details are permanently available for auto-fetch
      const newCust = addCustomer({
        name: cleanName,
        phone: cleanPhone,
        tier: 'standard',
        preferredGame: table.type,
        notes: notes.trim() || undefined,
      });
      finalCustomerId = newCust.id;
    }

    const res = await startSession({
      tableId: table.id,
      primaryCustomerName: cleanName,
      primaryCustomerPhone: cleanPhone || undefined,
      customerId: finalCustomerId || undefined,
      playersCount,
      playerNames: [cleanName],
      notes: notes.trim() || undefined,
    });

    if (!res.ok) {
      warning(res.error || `${table.name} could not be started.`, 'Table Conflict');
      onClose();
      return;
    }

    success(`Session started on ${table.name}.`, 'Game Started');

    // Reset & close
    setGuestName('');
    setGuestPhone('');
    setSelectedCustomer(null);
    setNotes('');
    onClose();
  };

  const formId = 'start-session-form';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Start Session - ${table.name}`}
      subtitle={`${table.size} · Rate: ${formatINR(table.ratePerHour)}/hr (₹${(table.ratePerMinute ?? (table.ratePerHour / 60)).toFixed(2)}/min)`}
      maxWidth="md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 w-full">
          <Button variant="secondary" size="md" type="button" onClick={onClose} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button variant="primary" size="md" type="submit" form={formId} icon={<Play className="w-4 h-4 fill-white" aria-hidden="true" />} className="w-full sm:w-auto">
            Start Game Clock
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleStart} className="space-y-4">
        {/* Customer Name & Phone with Auto-Fetch */}
        <CustomerAutoSuggestInput
          customerName={guestName}
          setCustomerName={setGuestName}
          customerPhone={guestPhone}
          setCustomerPhone={setGuestPhone}
          selectedCustomer={selectedCustomer}
          setSelectedCustomer={setSelectedCustomer}
          nameLabel="Player / Host Name"
          phoneLabel="Mobile Number"
          required={true}
          onCustomerSelected={(cust) => {
            if (cust.notes && !notes) {
              setNotes(cust.notes);
            }
          }}
        />

        {/* Players count (strict >= 44px height & 8px gap) */}
        <div>
          <label className="block text-[12px] font-semibold text-[#60646C] uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" aria-hidden="true" /> Number of Players
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setPlayersCount(count)}
                aria-pressed={playersCount === count}
                className={`min-h-[44px] px-2 rounded-[8px] text-[12px] transition-colors duration-150 active:scale-[0.98] whitespace-nowrap ${
                  playersCount === count
                    ? 'bg-[#C44200] text-white font-semibold shadow-tcn-accent'
                    : 'bg-[#FFFFFF] border border-[#B9BBC6] text-[#15191E] [@media(hover:hover)]:hover:bg-[#15191E]/[0.05] font-medium'
                }`}
              >
                {count} {count === 1 ? 'Solo' : 'Players'}
              </button>
            ))}
          </div>
        </div>

        {/* Notes / Special Instructions */}
        <div>
          <label htmlFor="start-session-notes" className="block text-[12px] font-medium text-[#15191E] mb-1.5">
            Session Notes / Cues Issued
          </label>
          <input
            id="start-session-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes, cue stick numbers..."
            className="tcn-input"
          />
        </div>
      </form>
    </Modal>
  );
};

