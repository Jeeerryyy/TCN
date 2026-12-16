/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useMemo, useState } from 'react';
import { Table } from '../../types/table.types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
import { calculateElapsedSeconds, calculateSessionCharge } from '../../utils/timer';
import { formatDurationHMS, formatINR, formatTimeOnly, getLocalDateString } from '../../utils/formatters';
import { Play, Pause, ArrowRightLeft, Utensils, User, AlertCircle, Phone, FileCheck, Trash2 } from 'lucide-react';
import { TableCafeItemsModal } from './TableCafeItemsModal';
import { AdminDeleteConfirmModal } from '../../components/ui/AdminDeleteConfirmModal';
import { useAuth } from '../../context/AuthContext';

interface TableCardProps {
  table: Table;
  onStartSession: (table: Table) => void;
  onTransfer: (table: Table) => void;
  onAddCafeOrder: (table: Table) => void;
  onSettleBill: (table: Table, autoPausedForPreview?: boolean) => void;
}

export const TableCard: React.FC<TableCardProps> = ({
  table,
  onStartSession,
  onTransfer,
  onAddCafeOrder: _onAddCafeOrder,
  onSettleBill,
}) => {
  const { activeSessionsMap, pauseSession, resumeSession, tickCounter, sessions, bookings, softDeleteSession } = useTables();
  const { orders } = useCafe();
  const { currentUser } = useAuth();
  const [isDeletingSession, setIsDeletingSession] = useState(false);

  // Find active session for this table
  let session = activeSessionsMap[table.id];

  // Robust live sync fallback: If table is marked occupied/paused in Supabase, but session row is still in flight,
  // find the latest matching session or synthesize a live session placeholder so "Start Game" is NEVER shown on an active table!
  if (!session && (table.status === 'occupied' || table.status === 'paused')) {
    const matchingSession = sessions.find((s) => s.tableId === table.id && s.status !== 'completed');
    if (matchingSession) {
      session = matchingSession;
    } else {
      session = {
        id: table.currentSessionId || `sess_${table.id}_live`,
        tableId: table.id,
        tableName: table.name,
        tableType: table.type,
        ratePerHour: table.ratePerHour,
        ratePerMinute: table.ratePerMinute ?? Number((table.ratePerHour / 60).toFixed(2)),
        startTime: new Date().toISOString(),
        totalPausedDurationMs: 0,
        primaryCustomerName: 'Live Game (Staff In-Progress)',
        playersCount: 1,
        playerNames: ['Player 1'],
        status: table.status === 'paused' ? 'paused' : 'active',
        linkedCafeOrderIds: [],
      };
    }
  }

  // Active confirmed booking for today
  const todayStr = getLocalDateString();
  const activeBooking = bookings.find(
    (b) => b.tableId === table.id && b.status === 'confirmed' && b.bookingDate === todayStr
  );

  // Most recent completed session for this table (provides proof even after settlement)
  const lastCompletedSession = useMemo(() => {
    if (session) return null;
    return sessions.find((s) => s.tableId === table.id && s.status === 'completed') || null;
  }, [session, sessions, table.id]);

  // Dynamic recalculation triggered by tickCounter
  const sessionRatePerHour = session?.ratePerHour;
  const sessionRatePerMinute = session?.ratePerMinute;
  const { elapsedSeconds, liveCharge, billedMinutes, ratePerMinute } = useMemo(() => {
    const tableRatePerMinute = table.ratePerMinute ?? Number((table.ratePerHour / 60).toFixed(2));
    if (!session) return { elapsedSeconds: 0, liveCharge: 0, billedMinutes: 0, ratePerMinute: tableRatePerMinute };
    const secs = calculateElapsedSeconds(session);
    const { billedMinutes: mins, amount, ratePerMinute: computedRate } = calculateSessionCharge(
      secs,
      sessionRatePerHour ?? table.ratePerHour,
      table.minMinutes,
      sessionRatePerMinute
    );
    return { elapsedSeconds: secs, liveCharge: amount, billedMinutes: mins, ratePerMinute: computedRate };
  }, [session, tickCounter, table.minMinutes, table.ratePerHour, sessionRatePerHour, sessionRatePerMinute]);

  const [isCafeModalOpen, setIsCafeModalOpen] = useState(false);

  // Total linked cafe items for this table (only active, unbilled orders explicitly attached)
  const linkedCafeOrders = orders.filter(
    (o) => !o.isBilled && !o.isDeleted && o.status !== 'cancelled' && Boolean(session?.linkedCafeOrderIds?.includes(o.id))
  );
  const cafeTotal = linkedCafeOrders.reduce((sum, o) => sum + o.subtotal, 0);
  const totalCafeItemsCount = linkedCafeOrders.reduce(
    (sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0),
    0
  );

  const isSnooker = table.type === 'snooker';

  return (
    <div
      className={`relative flex flex-col rounded-[12px] border transition-colors duration-150 overflow-hidden ${
        table.status === 'occupied'
          ? 'bg-[#FFFFFF] border-[#FF3D00] shadow-[0px_4px_16px_rgba(255,61,0,0.14)]'
          : table.status === 'paused'
          ? 'bg-[#FFFFFF] border-[#FFA500] shadow-[0px_2px_10px_rgba(21,25,30,0.08)]'
          : table.status === 'maintenance'
          ? 'bg-[#F3F3F7] border-[#B9BBC6] opacity-75'
          : 'bg-[#FFFFFF] border-[#B9BBC6] shadow-[0px_2px_10px_rgba(21,25,30,0.08)] [@media(hover:hover)]:hover:border-[#15191E]'
      }`}
    >
      {/* Table Header Bar (Brex padding: px-4 py-3 = 16px/12px) */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#B9BBC6] bg-[#FFFFFF]">
        <div className="flex items-center gap-2">
          <div
            className={`w-8 h-8 rounded-[6px] flex items-center justify-center font-medium text-xs ${
              isSnooker
                ? 'bg-[#D5E8FB] text-[#006EF5] border border-[#006EF5]/20'
                : 'bg-[#FF5900]/15 text-[#FF5900] border border-[#FF5900]/30'
            }`}
          >
            {table.shortCode}
          </div>
          <div className="min-w-0">
            <h4 className="text-[14px] font-medium text-[#000000] truncate">
              {table.name}
            </h4>
            <span className="text-[11px] text-[#60646C] font-mono">
              {table.size} · {formatINR(table.ratePerHour)}/hr
            </span>
          </div>
        </div>

        {/* Status Chip & Admin Action */}
        <div className="flex items-center gap-1.5 shrink-0">
          {table.status === 'available' && (
            <Badge variant="emerald" dot size="sm">Available</Badge>
          )}
          {table.status === 'occupied' && (
            <Badge variant="rose" dot size="sm">In Play</Badge>
          )}
          {table.status === 'paused' && (
            <Badge variant="amber" dot size="sm">Paused</Badge>
          )}
          {table.status === 'maintenance' && (
            <Badge variant="slate" size="sm">Maintenance</Badge>
          )}
          {session && (
            <button
              type="button"
              onClick={() => setIsDeletingSession(true)}
              className="min-w-[44px] min-h-[44px] -mr-2 rounded-[8px] [@media(hover:hover)]:hover:bg-[#FFF1F0] text-[#60646C] hover:text-[#CF1322] flex items-center justify-center transition-colors"
              title="Delete / Void this session (Admin PIN required)"
              aria-label={`Void active session on ${table.name}`}
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Main Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-4 text-[13px]">
        <div className="space-y-4">
          {/* Fixed Aspect Ratio Image Frame with Lazy Load & Async Decoding */}
          <div className="relative w-full aspect-[16/9] rounded-[8px] overflow-hidden bg-[#15191E] border border-[#B9BBC6]">
            <img
              src={
                isSnooker
                  ? '/images/Cinematic_Snooker_Hall_Break_Shot.png_20261024005214.jpg'
                  : '/images/Cinematic%20Overhead%20Pool%20Table%20Scene.png'
              }
              alt={`${table.name} ${table.type} table`}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover select-none"
            />
            <div
              className="absolute inset-x-0 bottom-0 px-3 py-2 flex items-center justify-between text-[11px] text-white"
              style={{
                background:
                  'linear-gradient(180deg, rgba(21,25,30,0) 0%, rgba(21,25,30,0.36) 45%, rgba(21,25,30,0.82) 100%)',
              }}
            >
              <span className="font-mono">{table.clothColor} Felt</span>
              <span className="font-mono tabular-nums slashed-zero">₹{ratePerMinute.toFixed(2)}/min</span>
            </div>
          </div>

          {session ? (
            /* Live Session Info Box (Brex Container Light: 8px inner radius, border #B9BBC6) */
            <div className="space-y-3">
              <div className="bg-[#F3F3F7] rounded-[8px] p-3 border border-[#B9BBC6] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] uppercase font-semibold text-[#60646C] tracking-wider tabular-nums">
                      Duration ({billedMinutes}m @ ₹{ratePerMinute.toFixed(2)}/min)
                    </div>
                    <div className="text-xl font-mono tabular-nums slashed-zero font-medium text-[#000000] mt-0.5">
                      {formatDurationHMS(elapsedSeconds)}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] uppercase font-semibold text-[#60646C] tracking-wider">
                      Running Tab
                    </div>
                    <div className="text-xl font-mono tabular-nums slashed-zero font-medium text-[#C44200] mt-0.5">
                      {formatINR(liveCharge + cafeTotal)}
                    </div>
                    {cafeTotal > 0 && (
                      <div className="text-[11px] text-[#60646C] font-medium tabular-nums">
                        Incl. {formatINR(cafeTotal)} café
                      </div>
                    )}
                  </div>
                </div>

                {/* Session Timings Proof: Start Time & End Time */}
                <div className="pt-2 border-t border-[#B9BBC6] flex items-center justify-between text-xs font-mono">
                  <div className="flex flex-col">
                    <span className="text-[9px] uppercase font-semibold text-[#60646C] tracking-wider">
                      Start Time
                    </span>
                    <span className="font-semibold text-[#15191E] text-[12px]">
                      {formatTimeOnly(session.startTime)}
                    </span>
                  </div>

                  <div className="h-6 w-px bg-[#B9BBC6]" />

                  <div className="flex flex-col text-right">
                    <span className="text-[9px] uppercase font-semibold text-[#60646C] tracking-wider">
                      End Time
                    </span>
                    <span className="font-semibold text-[12px]">
                      {session.endTime ? (
                        <span className="text-[#FF5900]">{formatTimeOnly(session.endTime)}</span>
                      ) : session.status === 'paused' && session.pausedAt ? (
                        <span className="text-[#FF5900]">Paused ({formatTimeOnly(session.pausedAt)})</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[#0D9926]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0D9926] animate-pulse"></span>
                          In Progress
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Players & Notes */}
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-[#15191E] font-medium truncate max-w-[65%]">
                    <User className="w-3.5 h-3.5 text-[#FF5900] shrink-0" />
                    <span className="truncate">{session.primaryCustomerName}</span>
                    {session.playersCount > 1 && (
                      <span className="text-[11px] text-[#60646C]">+{session.playersCount - 1}</span>
                    )}
                  </div>
                  {session.primaryCustomerPhone ? (
                    <div className="flex items-center gap-1 text-[11px] font-mono text-[#006EF5] bg-[#D5E8FB]/70 px-1.5 py-0.5 rounded shrink-0 border border-[#006EF5]/20">
                      <Phone className="w-3 h-3 text-[#006EF5]" />
                      <span>{session.primaryCustomerPhone}</span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#8B8D98] font-mono">No phone</span>
                  )}
                </div>
                {session.notes && (
                  <p className="text-[11px] text-[#60646C] truncate pl-5">
                    {session.notes}
                  </p>
                )}
              </div>
            </div>
          ) : (
            /* Vacant Table Info */
            <div className="py-2 text-center space-y-1">
              {activeBooking ? (
                <div className="bg-[#FFF4ED] border border-[#FF5900]/30 rounded-[6px] p-2 text-left space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#FF5900]">
                    <span>Reserved: {activeBooking.customerName}</span>
                    <span className="font-mono text-[11px]">{activeBooking.startTime}</span>
                  </div>
                  {activeBooking.customerPhone && (
                    <div className="flex items-center gap-1 text-[11px] font-mono text-[#15191E]">
                      <Phone className="w-3 h-3 text-[#FF5900]" />
                      <span>{activeBooking.customerPhone}</span>
                    </div>
                  )}
                  <div className="text-[11px] text-[#60646C]">
                    Deposit: {formatINR(activeBooking.advanceDeposit)} · {activeBooking.durationMinutes}m ({activeBooking.playersCount} players)
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs text-[#15191E] font-medium">Table ready for session</p>
                  <p className="text-[11px] text-[#60646C] font-mono">Cloth: {table.clothColor}</p>
                </>
              )}
              {lastCompletedSession && (
                <div className="mt-1.5 pt-1.5 border-t border-[#B9BBC6]/60 text-[11px] font-mono text-[#60646C] bg-[#F3F3F7] rounded-[6px] p-2 text-left">
                  <div className="text-[9px] uppercase font-semibold text-[#8B8D98] tracking-wider mb-0.5">
                    Previous: {lastCompletedSession.primaryCustomerName}
                    {lastCompletedSession.primaryCustomerPhone && ` (${lastCompletedSession.primaryCustomerPhone})`}
                  </div>
                  <div className="flex justify-between items-center text-[11px]">
                    <span>Start: <strong className="text-[#15191E]">{formatTimeOnly(lastCompletedSession.startTime)}</strong></span>
                    <span>End: <strong className="text-[#15191E]">{formatTimeOnly(lastCompletedSession.endTime || lastCompletedSession.pausedAt)}</strong></span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Action Controls: 2-up secondary controls + full-width café & settle CTAs */}
        <div className="pt-3 border-t border-[#B9BBC6]">
          {session ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                {session.status === 'active' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => pauseSession(table.id)}
                    icon={<Pause className="w-3.5 h-3.5 text-[#C44200]" aria-hidden="true" />}
                    title="Pause timer"
                    className="w-full"
                  >
                    Pause
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => resumeSession(table.id)}
                    icon={<Play className="w-3.5 h-3.5 fill-white" aria-hidden="true" />}
                    title="Resume timer"
                    className="w-full"
                  >
                    Resume
                  </Button>
                )}

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onTransfer(table)}
                  icon={<ArrowRightLeft className="w-3.5 h-3.5 text-[#15191E]" aria-hidden="true" />}
                  title="Transfer game to another table"
                  className="w-full"
                >
                  Shift
                </Button>
              </div>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsCafeModalOpen(true)}
                icon={<Utensils className={`w-3.5 h-3.5 ${totalCafeItemsCount > 0 ? 'text-[#C44200]' : 'text-[#15191E]'}`} aria-hidden="true" />}
                title="View, add, or edit café items attached to this table"
                className={
                  totalCafeItemsCount > 0
                    ? 'w-full border-[#FF5900]/45 bg-[#FFF4ED] text-[#C44200] font-semibold [@media(hover:hover)]:hover:bg-[#FFE6D6]'
                    : 'w-full'
                }
              >
                <span className="tabular-nums">
                  Café Items{totalCafeItemsCount > 0 ? ` (${totalCafeItemsCount})` : ''}
                </span>
              </Button>

              {/* Stop Timer & Preview Bill Primary Action */}
              <Button
                variant="primary"
                size="md"
                className="w-full"
                onClick={() => {
                  const wasRunning = Boolean(session && session.status === 'active');
                  if (wasRunning) {
                    pauseSession(table.id);
                  }
                  onSettleBill(table, wasRunning);
                }}
                icon={<FileCheck className="w-4 h-4" />}
              >
                Stop Timer & Preview Bill
              </Button>
            </div>
          ) : table.status === 'maintenance' ? (
            <Button
              variant="secondary"
              size="md"
              className="w-full text-[#8B8D98]"
              disabled
              icon={<AlertCircle className="w-4 h-4" />}
            >
              Table Under Maintenance
            </Button>
          ) : (
            <Button
              variant="primary"
              size="md"
              className="w-full"
              onClick={() => onStartSession(table)}
              icon={<Play className="w-4 h-4 fill-white" />}
            >
              Start Game Session
            </Button>
          )}
        </div>
      </div>

      {/* Interactive Café Items Sheet/Modal */}
      <TableCafeItemsModal
        table={table}
        session={session}
        isOpen={isCafeModalOpen}
        onClose={() => setIsCafeModalOpen(false)}
      />

      {/* Session Soft Delete Confirmation Modal */}
      {isDeletingSession && session && (
        <AdminDeleteConfirmModal
          isOpen={isDeletingSession}
          onClose={() => setIsDeletingSession(false)}
          title={`Delete Active Session - ${table.name}`}
          entityType="session"
          itemDetails={`${table.name} (${table.type.toUpperCase()}) · Guest: ${session.primaryCustomerName} · Started: ${formatTimeOnly(session.startTime)}`}
          onConfirm={async (reason, pin) => {
            return await softDeleteSession(
              session.id,
              reason,
              pin,
              currentUser?.name || 'Administrator'
            );
          }}
        />
      )}
    </div>
  );
};
