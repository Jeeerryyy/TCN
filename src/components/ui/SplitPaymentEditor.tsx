import React from 'react';
import { Split, Plus, Trash2 } from 'lucide-react';
import { PaymentMethod, SplitPaymentShare } from '../../types/billing.types';
import { formatINR } from '../../utils/formatters';

interface SplitPaymentEditorProps {
  totalAmount: number;
  shares: SplitPaymentShare[];
  onChange: (nextShares: SplitPaymentShare[]) => void;
  allowWallet?: boolean;
  allowPending?: boolean;
  idPrefix?: string;
}

export const SplitPaymentEditor: React.FC<SplitPaymentEditorProps> = ({
  totalAmount,
  shares,
  onChange,
  allowWallet = true,
  allowPending = true,
  idPrefix = 'split',
}) => {
  const allocated = shares.reduce((sum, s) => sum + (Number.isFinite(s.amount) ? s.amount : 0), 0);
  const remaining = Math.round((totalAmount - allocated) * 100) / 100;

  const methodOptions: { value: Exclude<PaymentMethod, 'split'>; label: string }[] = [
    { value: 'cash', label: 'Cash' },
    { value: 'upi', label: 'UPI / QR' },
    { value: 'card', label: 'Card POS' },
    ...(allowWallet ? [{ value: 'wallet' as const, label: 'Member Wallet' }] : []),
    ...(allowPending ? [{ value: 'pending' as const, label: 'Pending / Credit' }] : []),
  ];

  const handleEvenSplit = () => {
    if (shares.length === 0) return;
    const base = Math.floor(totalAmount / shares.length);
    let rem = Math.round((totalAmount - base * shares.length) * 100) / 100;
    onChange(
      shares.map((s) => {
        const extra = rem > 0 ? Math.min(1, rem) : 0;
        rem = Math.max(0, rem - extra);
        return { ...s, amount: base + extra };
      })
    );
  };

  return (
    <div className="bg-[#F3F3F7] border border-[#B9BBC6] rounded-[8px] p-3 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-[#15191E] flex items-center gap-1.5">
          <Split className="w-4 h-4 text-[#0052CC]" aria-hidden="true" />
          Split Breakdown
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleEvenSplit}
            className="min-h-[44px] px-3 rounded-[6px] bg-[#FFFFFF] border border-[#B9BBC6] text-[12px] font-semibold text-[#0052CC] hover:bg-[#D5E8FB]/40 whitespace-nowrap"
          >
            Split Evenly
          </button>
          <button
            type="button"
            onClick={() => {
              const nextDefault = remaining > 0 ? remaining : 0;
              const nextMethod: Exclude<PaymentMethod, 'split'> =
                shares.some((s) => s.method === 'upi') ? 'card' : 'upi';
              onChange([...shares, { method: nextMethod, amount: nextDefault }]);
            }}
            className="min-h-[44px] px-3 rounded-[6px] bg-[#FFFFFF] border border-[#B9BBC6] text-[12px] font-semibold text-[#15191E] hover:bg-[#FFFFFF] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Mode
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {shares.map((share, idx) => (
          <div key={idx} className="grid grid-cols-[135px_1fr_auto] sm:grid-cols-[160px_1fr_auto] gap-2 items-center">
            <select
              id={`${idPrefix}-method-${idx}`}
              aria-label={`Split payment ${idx + 1} method`}
              value={share.method}
              onChange={(e) => {
                const nextMethod = e.target.value as Exclude<PaymentMethod, 'split'>;
                onChange(shares.map((s, i) => (i === idx ? { ...s, method: nextMethod } : s)));
              }}
              className="tcn-input px-2.5"
            >
              {methodOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <input
              id={`${idPrefix}-amount-${idx}`}
              aria-label={`Split payment ${idx + 1} amount`}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={share.amount || ''}
              placeholder="0"
              onChange={(e) => {
                const val = Number(e.target.value);
                const safe = Number.isFinite(val) ? Math.max(0, val) : 0;
                onChange(shares.map((s, i) => (i === idx ? { ...s, amount: safe } : s)));
              }}
              className="tcn-input font-mono tabular-nums font-semibold"
            />

            <button
              type="button"
              disabled={shares.length <= 1}
              aria-label={`Remove split entry ${idx + 1}`}
              onClick={() => onChange(shares.filter((_, i) => i !== idx))}
              className="min-w-[44px] min-h-[44px] rounded-[6px] border border-[#CF1322]/25 bg-[#FFF1F0] text-[#CF1322] disabled:opacity-40 inline-flex items-center justify-center"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between pt-1 text-[12px] font-medium">
        <span className="text-[#60646C]">Remaining to allocate:</span>
        <span
          className={`font-mono tabular-nums font-bold ${
            Math.abs(remaining) <= 0.5 ? 'text-[#096B1A]' : 'text-[#CF1322]'
          }`}
        >
          {formatINR(remaining)} ({formatINR(allocated)} / {formatINR(totalAmount)})
        </span>
      </div>
    </div>
  );
};
