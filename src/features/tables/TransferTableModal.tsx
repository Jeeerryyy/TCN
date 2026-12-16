/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState } from 'react';
import { Table } from '../../types/table.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useTables } from '../../context/TableContext';
import { formatINR } from '../../utils/formatters';
import { ArrowRightLeft } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

interface TransferTableModalProps {
  sourceTable: Table | null;
  isOpen: boolean;
  onClose: () => void;
}

export const TransferTableModal: React.FC<TransferTableModalProps> = ({
  sourceTable,
  isOpen,
  onClose,
}) => {
  const { tables, transferSession } = useTables();
  const { warning, error: toastError, success: toastSuccess } = useToast();
  const [targetTableId, setTargetTableId] = useState('');
  const [reason, setReason] = useState('');

  if (!sourceTable) return null;

  // Tables that are free to accept transfers
  const availableTables = tables.filter(
    (t) => t.status === 'available' && t.id !== sourceTable.id
  );

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTableId) {
      warning('Please select an available destination table.', 'Target Required');
      return;
    }

    const ok = transferSession(sourceTable.id, targetTableId, reason);
    if (ok) {
      toastSuccess(`Session transferred successfully to destination table.`, 'Table Transferred');
      onClose();
    } else {
      toastError('Could not transfer table. Destination table might no longer be available.', 'Transfer Failed');
    }
  };

  const formId = 'transfer-table-form';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Transfer Table Session"
      subtitle={`Move active session from ${sourceTable.name} to another table`}
      maxWidth="md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 w-full">
          <Button variant="secondary" size="md" type="button" onClick={onClose} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            type="submit"
            form={formId}
            disabled={!targetTableId || availableTables.length === 0}
            icon={<ArrowRightLeft className="w-4 h-4" aria-hidden="true" />}
            className="w-full sm:w-auto"
          >
            Confirm Shift
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleTransfer} className="space-y-4">
        {availableTables.length === 0 ? (
          <div className="p-4 bg-[#FFF1F0] border border-[#CF1322]/30 rounded-[8px] text-center">
            <p className="text-[13px] text-[#CF1322] font-semibold">
              No other tables are currently available for transfer.
            </p>
          </div>
        ) : (
          <div>
            <label className="block text-[12px] font-semibold text-[#60646C] uppercase tracking-wider mb-2">
              Select Destination Table
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {availableTables.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setTargetTableId(t.id)}
                  aria-pressed={targetTableId === t.id}
                  className={`min-h-[56px] p-3 rounded-[8px] text-left transition-colors duration-150 ${
                    targetTableId === t.id
                      ? 'border-2 border-[#FF5900] bg-[#FFF4ED] text-[#15191E]'
                      : 'border border-[#B9BBC6] bg-[#FFFFFF] text-[#15191E] [@media(hover:hover)]:hover:bg-[#15191E]/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[14px] text-[#000000] truncate">{t.name}</span>
                    <span className="text-[12px] font-mono tabular-nums font-semibold text-[#C44200] shrink-0">
                      {formatINR(t.ratePerHour)}/hr
                    </span>
                  </div>
                  <div className="text-[12px] text-[#60646C] mt-1 font-mono tabular-nums">
                    {t.size} · {t.clothColor} · ₹{(t.ratePerMinute ?? (t.ratePerHour / 60)).toFixed(2)}/m
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="transfer-table-reason" className="block text-[12px] font-medium text-[#15191E] mb-1.5">
            Reason for Transfer
          </label>
          <input
            id="transfer-table-reason"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Guest switched to Snooker table"
            className="tcn-input"
          />
        </div>
      </form>
    </Modal>
  );
};
