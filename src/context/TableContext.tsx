/* Apple UI Design System – Verified: 8pt Grid, SF Pro Typography, Material-Depth, Natural Spring Motion */

import React, { useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createHmrContext } from '../utils/hmrContext';
import { Table, TableSession, TableStatus, TableBooking } from '../types/table.types';
import { INITIAL_TABLES, INITIAL_SESSIONS, INITIAL_BOOKINGS } from '../data/initialTables';
import { loadFromStorage, saveToStorage, clearBookingsStorage } from '../utils/storage';
import { dbService, mergeRemoteWithPending, getAdaptivePollMs } from '../services/db';
import { useAuth } from './AuthContext';
import { generateEntityId } from '../utils/formatters';

interface StartSessionParams {
  tableId: string;
  primaryCustomerName: string;
  primaryCustomerPhone?: string;
  customerId?: string;
  playersCount: number;
  playerNames: string[];
  notes?: string;
}

interface TableContextType {
  tables: Table[];
  sessions: TableSession[];
  activeSessionsMap: Record<string, TableSession>; // tableId -> TableSession
  bookings: TableBooking[];
  startSession: (params: StartSessionParams) => Promise<{ ok: boolean; error?: string }>;
  pauseSession: (tableId: string) => void;
  resumeSession: (tableId: string) => void;
  transferSession: (fromTableId: string, toTableId: string, reason?: string) => boolean;
  endSession: (tableId: string) => TableSession | null;
  softDeleteSession: (sessionId: string, reason: string, adminPin: string, staffName: string) => Promise<{ success: boolean; error?: string }>;
  linkCafeOrderToTable: (tableId: string, orderId: string) => void;
  setTableStatus: (tableId: string, status: TableStatus) => void;
  // Admin Table Studio Capabilities
  addTable: (tableData: Omit<Table, 'id' | 'status'>) => void;
  updateTable: (tableId: string, updates: Partial<Table>) => void;
  deleteTable: (tableId: string) => { success: boolean; message?: string };
  // Booking & Reservation Ledger
  addBooking: (bookingData: Omit<TableBooking, 'id' | 'status' | 'createdAt'>) => void;
  cancelBooking: (bookingId: string) => void;
  checkInBooking: (bookingId: string) => Promise<boolean>;
  clearAllBookings: () => void;
  isNewBookingModalOpen: boolean;
  openNewBookingModal: () => void;
  closeNewBookingModal: () => void;
  refreshTables: () => Promise<void>;
  isLoading: boolean;
  isSyncing: boolean;
}

const TableContext = createHmrContext<TableContextType>('TableContext');

export const TableProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isAdmin, pins } = useAuth();
  const [tables, setTables] = useState<Table[]>(() =>
    loadFromStorage('tables', INITIAL_TABLES)
  );

  const [sessions, setSessions] = useState<TableSession[]>(() =>
    loadFromStorage('sessions', INITIAL_SESSIONS)
  );

  const [bookings, setBookings] = useState<TableBooking[]>(() => {
    // 1. Try primary storage 'bookings'
    const stored = loadFromStorage<TableBooking[]>('bookings', []);
    if (stored && stored.length > 0) return stored;

    // 2. Check for backup storage keys
    try {
      const backupRaw =
        localStorage.getItem('tcn_bookings_backup') ||
        localStorage.getItem('tcn_bookings_archive') ||
        localStorage.getItem('bookings_backup') ||
        localStorage.getItem('tcn_bookings') ||
        localStorage.getItem('bookings');
      if (backupRaw) {
        const parsed = JSON.parse(backupRaw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.warn('[TableContext] Failed to load backup bookings:', e);
    }

    return INITIAL_BOOKINGS;
  });

  // Global new reservation modal state (accessible via footer CTA anywhere)
  const [isNewBookingModalOpen, setIsNewBookingModalOpen] = useState(false);
  const openNewBookingModal = () => setIsNewBookingModalOpen(true);
  const closeNewBookingModal = () => setIsNewBookingModalOpen(false);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const inFlightStartsRef = useRef<Set<string>>(new Set());
  const missingSessionSyncAtRef = useRef<number>(0);
  const tablesRef = useRef<Table[]>(tables);
  tablesRef.current = tables;

  const refreshTables = useCallback(async () => {
    setIsSyncing(true);
    try {
      await Promise.all([
        dbService.fetchTables().then((remoteTables) => {
          if (remoteTables && remoteTables.length > 0) {
            const pending = dbService.getPendingEntityIds('table');
            setTables((prev) => mergeRemoteWithPending(remoteTables, prev, pending));
          }
        }),
        dbService.fetchSessions().then((remoteSessions) => {
          if (remoteSessions) {
            const pending = dbService.getPendingEntityIds('session');
            setSessions((prev) => mergeRemoteWithPending(remoteSessions, prev, pending));
          }
        }),
        dbService.fetchBookings().then((remoteBookings) => {
          if (remoteBookings !== null) {
            const pending = dbService.getPendingEntityIds('booking');
            setBookings((prev) => {
              const merged = mergeRemoteWithPending(remoteBookings, prev, pending);
              saveToStorage('bookings', merged);
              return merged;
            });
          }
        }),
      ]);
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  }, []);

  // Real-time synchronization between Staff and Admin terminals (authenticated sessions only)
  useEffect(() => {
    if (!currentUser) {
      setIsLoading(false);
      setIsSyncing(false);
      return;
    }

    // Initialize realtime WebSocket listener
    const unsubRealtime = dbService.initRealtimeSubscription();

    // Initial fetch on mount
    refreshTables();

    // Adaptive cloud sync: 20s pulse while Realtime WebSocket is live, 4s fallback otherwise
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNext = () => {
      pollTimer = setTimeout(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          refreshTables();
        }
        scheduleNext();
      }, getAdaptivePollMs());
    };
    scheduleNext();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshTables();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    // Listen to live table changes
    const unsubTable = dbService.onTableChange((tbl, action) => {
      if (action === 'DELETE') {
        setTables((prev) => prev.filter((t) => t.id !== tbl.id));
      } else {
        setTables((prev) => {
          const idx = prev.findIndex((t) => t.id === tbl.id);
          if (idx > -1) {
            const next = [...prev];
            next[idx] = { ...next[idx], ...tbl };
            return next;
          }
          return [...prev, tbl];
        });
      }
    });

    // Listen to live session changes (starts, pauses, resumes, settlements)
    const unsubSession = dbService.onSessionChange((sess, action) => {
      if (action === 'DELETE') {
        setSessions((prev) => prev.filter((s) => s.id !== sess.id));
      } else {
        setSessions((prev) => {
          const idx = prev.findIndex((s) => s.id === sess.id);
          if (idx > -1) {
            const next = [...prev];
            next[idx] = sess;
            return next;
          }
          return [sess, ...prev];
        });
      }
    });

    // Listen to live booking changes
    const unsubBooking = dbService.onBookingChange((bkg, action) => {
      if (action === 'DELETE') {
        setBookings((prev) => prev.filter((b) => b.id !== bkg.id));
      } else {
        setBookings((prev) => {
          const idx = prev.findIndex((b) => b.id === bkg.id);
          if (idx > -1) {
            const next = [...prev];
            next[idx] = bkg;
            return next;
          }
          return [bkg, ...prev];
        });
      }
    });

    return () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibility);
      unsubRealtime();
      unsubTable();
      unsubSession();
      unsubBooking();
    };
  }, [currentUser?.id]);

  // Sync to local storage
  useEffect(() => {
    saveToStorage('tables', tables);
  }, [tables]);

  useEffect(() => {
    saveToStorage('sessions', sessions);
  }, [sessions]);

  useEffect(() => {
    saveToStorage('bookings', bookings);
  }, [bookings]);

  // Fast hashmap of active table sessions with guaranteed fallback for occupied/paused tables
  const activeSessionsMap = useMemo(() => {
    const map: Record<string, TableSession> = {};
    for (const sess of sessions) {
      if (sess.status !== 'completed' && !sess.isDeleted && !map[sess.tableId]) {
        map[sess.tableId] = sess;
      }
    }

    // Guarantee that if a table is occupied or paused in cloud, an active session entry always exists
    for (const table of tables) {
      if ((table.status === 'occupied' || table.status === 'paused') && !map[table.id]) {
        const latestSession =
          (table.currentSessionId
            ? sessions.find((s) => s.id === table.currentSessionId && !s.isDeleted)
            : undefined) ||
          sessions.find((s) => s.tableId === table.id && s.status !== 'completed' && !s.isDeleted);
        if (latestSession) {
          map[table.id] = latestSession;
        } else {
          map[table.id] = {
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
          // Immediately trigger targeted session hydration once so true startTime snaps in cleanly
          if (currentUser && Date.now() - missingSessionSyncAtRef.current > 3000) {
            missingSessionSyncAtRef.current = Date.now();
            void dbService.fetchSessions(25).then((recentSessions) => {
              if (recentSessions && recentSessions.length > 0) {
                const pending = dbService.getPendingEntityIds('session');
                setSessions((prev) => mergeRemoteWithPending(recentSessions, prev, pending));
              }
            });
          }
        }
      }
    }
    return map;
  }, [sessions, tables, currentUser]);

  const startSession = async (params: StartSessionParams): Promise<{ ok: boolean; error?: string }> => {
    if (inFlightStartsRef.current.has(params.tableId)) {
      return { ok: false, error: 'Table start already in progress.' };
    }
    const targetTable = tablesRef.current.find((t) => t.id === params.tableId);
    if (!targetTable) {
      return { ok: false, error: 'Selected table was not found.' };
    }
    if (targetTable.status !== 'available') {
      return {
        ok: false,
        error: `${targetTable.name} is already ${targetTable.status}. Refreshing latest floor state.`,
      };
    }

    inFlightStartsRef.current.add(params.tableId);
    try {
      const newSessionId = generateEntityId('sess');
      const newSession: TableSession = {
        id: newSessionId,
        tableId: targetTable.id,
        tableName: targetTable.name,
        tableType: targetTable.type,
        ratePerHour: targetTable.ratePerHour,
        ratePerMinute: targetTable.ratePerMinute ?? Number((targetTable.ratePerHour / 60).toFixed(2)),
        startTime: new Date().toISOString(),
        totalPausedDurationMs: 0,
        primaryCustomerName: params.primaryCustomerName || 'Walk-in Guest',
        primaryCustomerPhone: params.primaryCustomerPhone,
        customerId: params.customerId,
        playersCount: params.playersCount || 2,
        playerNames: params.playerNames.length > 0 ? params.playerNames : [params.primaryCustomerName || 'Player 1'],
        status: 'active',
        notes: params.notes,
        linkedCafeOrderIds: [],
      };
      const updatedTable: Table = { ...targetTable, status: 'occupied', currentSessionId: newSessionId };

      setSessions((prev) => [newSession, ...prev]);
      setTables((prev) => prev.map((t) => (t.id === targetTable.id ? updatedTable : t)));

      const res = await dbService.startTableSessionAtomic(newSession, updatedTable);
      if (!res.ok) {
        // Another terminal started this table concurrently: roll back local optimistic state and refresh live table
        setSessions((prev) => prev.filter((s) => s.id !== newSessionId));
        setTables((prev) => prev.map((t) => (t.id === targetTable.id ? targetTable : t)));
        void refreshTables();
        return {
          ok: false,
          error: res.error || `${targetTable.name} was just started on another terminal.`,
        };
      }
      return { ok: true };
    } finally {
      inFlightStartsRef.current.delete(params.tableId);
    }
  };

  const pauseSession = (tableId: string) => {
    const active = activeSessionsMap[tableId];
    if (!active || active.status !== 'active') return;

    const pausedAt = new Date().toISOString();
    const updatedSession: TableSession = { ...active, status: 'paused', pausedAt };
    setSessions((prev) =>
      prev.map((s) => (s.id === active.id ? updatedSession : s))
    );
    const targetTable = tables.find((t) => t.id === tableId);
    const updatedTable: Table | undefined = targetTable
      ? { ...targetTable, status: 'paused', currentSessionId: active.id }
      : undefined;
    if (updatedTable) {
      setTables((prev) =>
        prev.map((t) => (t.id === tableId ? updatedTable : t))
      );
      dbService.syncTable(updatedTable);
    }
    dbService.syncSession(updatedSession);
  };

  const resumeSession = (tableId: string) => {
    const active = activeSessionsMap[tableId];
    if (!active || active.status !== 'paused' || !active.pausedAt) return;

    const pauseEnd = Date.now();
    const pauseStart = new Date(active.pausedAt).getTime();
    const additionalPausedMs = Math.max(0, pauseEnd - pauseStart);

    const updatedSession: TableSession = {
      ...active,
      status: 'active',
      pausedAt: undefined,
      totalPausedDurationMs: (active.totalPausedDurationMs || 0) + additionalPausedMs,
    };

    setSessions((prev) =>
      prev.map((s) => (s.id === active.id ? updatedSession : s))
    );
    const targetTable = tables.find((t) => t.id === tableId);
    const updatedTable: Table | undefined = targetTable
      ? { ...targetTable, status: 'occupied', currentSessionId: active.id }
      : undefined;
    if (updatedTable) {
      setTables((prev) =>
        prev.map((t) => (t.id === tableId ? updatedTable : t))
      );
      dbService.syncTable(updatedTable);
    }
    dbService.syncSession(updatedSession);
  };

  const transferSession = (fromTableId: string, toTableId: string, reason?: string): boolean => {
    const sourceTable = tables.find((t) => t.id === fromTableId);
    const destTable = tables.find((t) => t.id === toTableId);
    const active = activeSessionsMap[fromTableId];

    if (!sourceTable || !destTable || !active || destTable.status !== 'available') {
      return false;
    }

    const updatedSession: TableSession = {
      ...active,
      tableId: destTable.id,
      tableName: destTable.name,
      tableType: destTable.type,
      ratePerHour: destTable.ratePerHour,
      ratePerMinute: destTable.ratePerMinute ?? Number((destTable.ratePerHour / 60).toFixed(2)),
      notes: active.notes
        ? `${active.notes} | Transferred from ${sourceTable.name}: ${reason || 'Customer request'}`
        : `Transferred from ${sourceTable.name}: ${reason || 'Customer request'}`,
    };

    setSessions((prev) =>
      prev.map((s) => (s.id === active.id ? updatedSession : s))
    );

    const updatedSource = { ...sourceTable, status: 'available' as TableStatus, currentSessionId: undefined };
    const updatedDest = {
      ...destTable,
      status: (active.status === 'paused' ? 'paused' : 'occupied') as TableStatus,
      currentSessionId: active.id,
    };

    setTables((prev) =>
      prev.map((t) => {
        if (t.id === fromTableId) return updatedSource;
        if (t.id === toTableId) return updatedDest;
        return t;
      })
    );

    dbService.syncSession(updatedSession);
    dbService.syncTable(updatedSource);
    dbService.syncTable(updatedDest);

    return true;
  };

  const endSession = (tableId: string): TableSession | null => {
    const active = activeSessionsMap[tableId];
    if (!active) return null;

    const endTime = new Date().toISOString();
    const finalSession: TableSession = {
      ...active,
      endTime,
      status: 'completed',
    };

    setSessions((prev) =>
      prev.map((s) => (s.id === active.id ? finalSession : s))
    );

    setTables((prev) =>
      prev.map((t) =>
        t.id === tableId
          ? { ...t, status: 'available', currentSessionId: undefined }
          : t
      )
    );

    dbService.syncSession(finalSession);
    const tbl = tables.find((t) => t.id === tableId);
    if (tbl) {
      dbService.syncTable({ ...tbl, status: 'available', currentSessionId: undefined });
    }

    return finalSession;
  };

  const softDeleteSession = async (
    sessionId: string,
    reason: string,
    adminPin: string,
    staffName: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (adminPin.trim() !== pins.admin) {
      return { success: false, error: 'Incorrect Administrator PIN. Authorization denied.' };
    }
    if (!reason.trim()) {
      return { success: false, error: 'A valid audit reason is required to void or delete a session.' };
    }
    const target = sessions.find((s) => s.id === sessionId);
    if (!target) return { success: false, error: 'Session not found' };

    const updated: TableSession = {
      ...target,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: staffName,
      deleteReason: reason,
    };

    setSessions((prev) => {
      const next = prev.map((s) => (s.id === sessionId ? updated : s));
      saveToStorage('sessions', next);
      return next;
    });

    // If this session was active on a table, free the table!
    const table = tables.find((t) => t.id === target.tableId);
    if (table && (table.currentSessionId === sessionId || table.status === 'occupied' || table.status === 'paused')) {
      const updatedTable: Table = {
        ...table,
        status: 'available',
        currentSessionId: undefined,
      };
      setTables((prev) => prev.map((t) => (t.id === table.id ? updatedTable : t)));
      dbService.syncTable(updatedTable);
    }

    await dbService.syncSession(updated);
    return { success: true };
  };

  const linkCafeOrderToTable = (tableId: string, orderId: string) => {
    const active = activeSessionsMap[tableId];
    if (!active) return;

    const updatedSession: TableSession = {
      ...active,
      linkedCafeOrderIds: active.linkedCafeOrderIds?.includes(orderId)
        ? active.linkedCafeOrderIds
        : [...(active.linkedCafeOrderIds || []), orderId],
    };

    setSessions((prev) =>
      prev.map((s) => (s.id === active.id ? updatedSession : s))
    );

    dbService.syncSession(updatedSession);
  };

  const setTableStatus = (tableId: string, status: TableStatus) => {
    setTables((prev) =>
      prev.map((t) => {
        if (t.id === tableId) {
          const updated = { ...t, status };
          dbService.syncTable(updated);
          return updated;
        }
        return t;
      })
    );
  };

  // --- ADMIN TABLE STUDIO FUNCTIONS ---
  const addTable = (tableData: Omit<Table, 'id' | 'status'>) => {
    const newId = generateEntityId('tbl');
    const newTable: Table = {
      ...tableData,
      id: newId,
      status: 'available',
    };
    setTables((prev) => [...prev, newTable]);
    dbService.syncTable(newTable);
  };

  const updateTable = (tableId: string, updates: Partial<Table>) => {
    setTables((prev) =>
      prev.map((t) => {
        if (t.id === tableId) {
          const updated = { ...t, ...updates };
          dbService.syncTable(updated);
          return updated;
        }
        return t;
      })
    );
  };

  const deleteTable = (tableId: string): { success: boolean; message?: string } => {
    const targetTable = tables.find((t) => t.id === tableId);
    if (!targetTable) {
      return { success: false, message: 'Table not found.' };
    }
    if (targetTable.status === 'occupied' || targetTable.status === 'paused') {
      return {
        success: false,
        message: `Cannot delete ${targetTable.name} while a live session is in progress. Please settle and close the table first.`,
      };
    }
    setTables((prev) => prev.filter((t) => t.id !== tableId));
    dbService.deleteTableRemote(tableId);
    return { success: true };
  };

  // --- BOOKING & RESERVATION FUNCTIONS ---
  const addBooking = (bookingData: Omit<TableBooking, 'id' | 'status' | 'createdAt'>) => {
    const newBooking: TableBooking = {
      ...bookingData,
      id: generateEntityId('bkg'),
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };
    setBookings((prev) => [newBooking, ...prev]);
    dbService.syncBooking(newBooking);
  };

  const cancelBooking = (bookingId: string) => {
    setBookings((prev) =>
      prev.map((b) => {
        if (b.id === bookingId) {
          const updated = { ...b, status: 'cancelled' as const };
          dbService.syncBooking(updated);
          return updated;
        }
        return b;
      })
    );
  };

  const checkInBooking = async (bookingId: string): Promise<boolean> => {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking) return false;

    const targetTable = tablesRef.current.find((t) => t.id === booking.tableId);
    if (!targetTable || targetTable.status !== 'available') {
      return false;
    }

    // Start session atomically on this table before marking checked-in
    const startRes = await startSession({
      tableId: targetTable.id,
      primaryCustomerName: booking.customerName,
      primaryCustomerPhone: booking.customerPhone,
      customerId: booking.customerId,
      playersCount: booking.playersCount,
      playerNames: [booking.customerName],
      notes: `Checked in from Reservation #${booking.id.slice(-4)} (Advance Paid: ₹${booking.advanceDeposit}). ${booking.notes || ''}`,
    });

    if (!startRes.ok) {
      return false;
    }

    // Mark booking checked-in
    setBookings((prev) =>
      prev.map((b) => {
        if (b.id === bookingId) {
          const updated = { ...b, status: 'checked-in' as const };
          dbService.syncBooking(updated);
          return updated;
        }
        return b;
      })
    );

    return true;
  };

  const clearAllBookings = () => {
    if (!isAdmin) return;
    setBookings([]);
    clearBookingsStorage();
    dbService.clearAllBookingsRemote();
  };

  return (
    <TableContext.Provider
      value={{
        tables,
        sessions,
        activeSessionsMap,
        bookings,
        startSession,
        pauseSession,
        resumeSession,
        transferSession,
        endSession,
        softDeleteSession,
        linkCafeOrderToTable,
        setTableStatus,
        addTable,
        updateTable,
        deleteTable,
        addBooking,
        cancelBooking,
        checkInBooking,
        clearAllBookings,
        isNewBookingModalOpen,
        openNewBookingModal,
        closeNewBookingModal,
        refreshTables,
        isLoading,
        isSyncing,
      }}
    >
      {children}
    </TableContext.Provider>
  );
};

export const useTables = (): TableContextType => {
  const context = useContext(TableContext);
  if (!context) {
    throw new Error('useTables must be used within a TableProvider');
  }
  return context;
};
