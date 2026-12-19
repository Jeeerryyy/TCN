/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState } from 'react';
import { useTables } from '../../context/TableContext';
import { TableBooking } from '../../types/table.types';
import { formatINR, getLocalDateString } from '../../utils/formatters';
import {
  Calendar,
  Clock,
  User,
  Phone,
  Plus,
  CheckCircle2,
  XCircle,
  Play,
  X,
  AlertCircle,
  Trash2,
  FileSpreadsheet,
  FileText,
  Search,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useCustomers } from '../../context/CustomerContext';
import { useAuth } from '../../context/AuthContext';
import { useIsDesktop } from '../../hooks/useMediaQuery';
import { CustomerAutoSuggestInput } from '../../components/ui/CustomerAutoSuggestInput';
import { KnownCustomerSummary } from '../../hooks/useCustomerLookup';
import { exportBookingsToCSV, exportBookingsToPDF } from '../../utils/exportBookings';

export const BookingManager: React.FC = () => {
  const {
    tables,
    bookings,
    addBooking,
    cancelBooking,
    checkInBooking,
    clearAllBookings,
    isNewBookingModalOpen,
    openNewBookingModal,
    closeNewBookingModal,
  } = useTables();
  const { customers, addCustomer, updateCustomer } = useCustomers();
  const { isAdmin } = useAuth();
  const isDesktop = useIsDesktop();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const isModalOpen = isAddModalOpen || isNewBookingModalOpen;
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form states
  const [tableId, setTableId] = useState<string>(tables[0]?.id || '');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<KnownCustomerSummary | null>(null);
  const [bookingDate, setBookingDate] = useState(() => getLocalDateString());
  const [startTime, setStartTime] = useState('18:00');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [advanceDeposit, setAdvanceDeposit] = useState('');
  const [playersCount, setPlayersCount] = useState('2');
  const [notes, setNotes] = useState('');

  // Table ledger search & filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmed' | 'checked-in' | 'cancelled'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [cancellingBooking, setCancellingBooking] = useState<TableBooking | null>(null);
  const [isClearAllOpen, setIsClearAllOpen] = useState(false);

  // Reset page on search or status change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  const confirmedBookings = bookings.filter((b) => (b.status || 'confirmed').toLowerCase() === 'confirmed');
  const checkedInBookings = bookings.filter((b) => (b.status || '').toLowerCase() === 'checked-in');
  const cancelledBookings = bookings.filter((b) => (b.status || '').toLowerCase() === 'cancelled');

  const totalDepositCollected = bookings
    .filter((b) => (b.status || '').toLowerCase() !== 'cancelled')
    .reduce((sum, b) => sum + (Number(b.advanceDeposit) || 0), 0);

  // Filtered bookings for the Reservation Book table
  const filteredBookings = React.useMemo(() => {
    return bookings
      .filter((b) => {
        if (statusFilter !== 'all') {
          const norm = (b.status || 'confirmed').toLowerCase();
          if (norm !== statusFilter) return false;
        }
        if (searchQuery.trim()) {
          const query = searchQuery.toLowerCase().trim();
          const matchName = b.customerName?.toLowerCase().includes(query);
          const matchPhone = b.customerPhone?.includes(query);
          const matchTable = b.tableName?.toLowerCase().includes(query);
          const matchNotes = b.notes?.toLowerCase().includes(query);
          const matchDate = b.bookingDate?.includes(query);
          const matchId = b.id?.toLowerCase().includes(query);
          if (!matchName && !matchPhone && !matchTable && !matchNotes && !matchDate && !matchId) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Sort newest / upcoming first
        const dateA = `${a.bookingDate || ''} ${a.startTime || ''}`;
        const dateB = `${b.bookingDate || ''} ${b.startTime || ''}`;
        return dateB.localeCompare(dateA);
      });
  }, [bookings, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / pageSize));
  const paginatedBookings = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBookings.slice(start, start + pageSize);
  }, [filteredBookings, currentPage, pageSize]);

  const resetForm = () => {
    setCustomerName('');
    setCustomerPhone('');
    setSelectedCustomer(null);
    setStartTime('18:00');
    setDurationMinutes('60');
    setAdvanceDeposit('');
    setPlayersCount('2');
    setNotes('');
    setErrorMessage(null);
  };

  const handleOpenModal = () => {
    resetForm();
    setIsAddModalOpen(true);
    openNewBookingModal();
  };

  const handleCloseModal = () => {
    setIsAddModalOpen(false);
    closeNewBookingModal();
  };

  // Sync when opened externally via global footer CTA
  React.useEffect(() => {
    if (isNewBookingModalOpen) {
      resetForm();
    }
  }, [isNewBookingModalOpen]);

  const handleCreateBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMessage('Please provide customer name and phone number.');
      return;
    }

    const selectedTable = tables.find((t) => t.id === tableId);
    if (!selectedTable) {
      setErrorMessage('Please select a valid table.');
      return;
    }

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    let matchedCustomerId = selectedCustomer?.id;

    // Check if customer is registered by selected CRM entry or >= 6 numeric phone digits
    const cleanPhoneDigits = cleanPhone.replace(/\D/g, '');
    const existingCrm = selectedCustomer
      ? customers.find((c) => c.id === selectedCustomer.id)
      : cleanPhoneDigits.length >= 6
      ? customers.find((c) => c.phone.replace(/\D/g, '') === cleanPhoneDigits)
      : undefined;

    if (existingCrm) {
      matchedCustomerId = existingCrm.id;
      updateCustomer(existingCrm.id, {
        lastVisit: new Date().toISOString(),
        notes: notes.trim()
          ? existingCrm.notes
            ? `${existingCrm.notes}; ${notes.trim()}`
            : notes.trim()
          : existingCrm.notes,
      });
    } else {
      // Register customer into CRM so details are permanently auto-fetched in the future
      const newCust = addCustomer({
        name: cleanName,
        phone: cleanPhone,
        tier: 'standard',
        notes: notes.trim() || undefined,
      });
      matchedCustomerId = newCust.id;
    }

    addBooking({
      tableId: selectedTable.id,
      tableName: selectedTable.name,
      customerId: matchedCustomerId,
      customerName: cleanName,
      customerPhone: cleanPhone,
      bookingDate,
      startTime,
      durationMinutes: parseInt(durationMinutes, 10) || 60,
      advanceDeposit: parseInt(advanceDeposit, 10) || 0,
      playersCount: parseInt(playersCount, 10) || 2,
      notes: notes.trim(),
    });

    handleCloseModal();
    resetForm();
    setSuccessMessage(`Reservation for ${cleanName} confirmed on ${selectedTable.name}.`);
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const handleCheckIn = async (booking: TableBooking) => {
    const success = await checkInBooking(booking.id);
    if (!success) {
      setErrorMessage(`Cannot check in: ${booking.tableName} is currently occupied or unavailable.`);
      setTimeout(() => setErrorMessage(null), 4000);
    } else {
      setSuccessMessage(`Session started on ${booking.tableName} for ${booking.customerName}.`);
      setTimeout(() => setSuccessMessage(null), 3000);
    }
  };

  const handleCancel = (booking: TableBooking) => {
    setCancellingBooking(booking);
  };

  const confirmCancelBooking = () => {
    if (!cancellingBooking) return;
    cancelBooking(cancellingBooking.id);
    setSuccessMessage(`Reservation #${cancellingBooking.id.slice(-4)} cancelled.`);
    setTimeout(() => setSuccessMessage(null), 3000);
    setCancellingBooking(null);
  };

  const confirmClearAllBookings = () => {
    clearAllBookings();
    setSuccessMessage('All booking records have been cleared.');
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-medium text-[#000000]">
            Table Reservations & Bookings
          </h2>
          <p className="text-[13px] text-[#60646C] mt-0.5">
            Book slots in advance, track advance deposits, and check guests into games.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && bookings.length > 0 && (
            <button
              type="button"
              onClick={() => setIsClearAllOpen(true)}
              className="min-h-[44px] px-3.5 rounded-[8px] bg-[#FFFFFF] hover:bg-[#FFF1F0] text-[#CF1322] text-[13px] font-medium transition-colors border border-[#B9BBC6] flex items-center gap-1.5 shrink-0"
              title="Clear all reservations from ledger"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Clear All</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenModal}
            className="min-h-[44px] px-4 rounded-[8px] bg-[#C44200] hover:bg-[#B84100] active:bg-[#9E3400] text-white text-[13px] font-medium transition-colors duration-150 border border-[rgba(66,87,138,0.15)] flex items-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> New Reservation
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="bg-[#D1F4D2] border border-[#096B1A]/30 rounded-[6px] p-3 text-xs font-semibold text-[#096B1A] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#096B1A] shrink-0" aria-hidden="true" /> {successMessage}
        </div>
      )}
      {errorMessage && (
        <div className="bg-[#FFF1F0] border border-[#CF1322]/30 rounded-[6px] p-3 text-xs font-semibold text-[#CF1322] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#CF1322] shrink-0" aria-hidden="true" /> {errorMessage}
        </div>
      )}

      {/* Booking Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-5 sm:p-6 space-y-1 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="text-xs text-[#60646C] font-semibold uppercase tracking-wider">
            Active Bookings
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#C44200]">
            {confirmedBookings.length}
          </div>
          <div className="text-[12px] text-[#60646C]">Scheduled upcoming reservations</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-5 sm:p-6 space-y-1 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="text-xs text-[#60646C] font-semibold uppercase tracking-wider">
            Advance Deposits
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#096B1A]">
            {formatINR(totalDepositCollected)}
          </div>
          <div className="text-[12px] text-[#60646C]">Collected for upcoming games</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-5 sm:p-6 space-y-1 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="text-xs text-[#60646C] font-semibold uppercase tracking-wider">
            Total History
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#15191E]">
            {bookings.length}
          </div>
          <div className="text-[12px] text-[#60646C]">Recorded booking records</div>
        </div>
      </div>

      {/* Bookings Ledger Table */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] overflow-hidden shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
        {/* Card Header with Quick Export Actions */}
        <div className="px-4 sm:px-6 py-4 border-b border-[#B9BBC6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-medium text-[#000000]">
              Reservation Book ({filteredBookings.length})
            </h3>
            <p className="text-[12px] text-[#60646C] mt-0.5">
              Advance bookings and customer deposits ledger
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportBookingsToCSV(filteredBookings.length > 0 ? filteredBookings : bookings)}
              title="Download bookings in Excel CSV format"
              className="min-h-[44px] px-3.5 rounded-[6px] bg-[#FFFFFF] hover:bg-[#F3F3F7] text-[#15191E] border border-[#0D9926]/40 hover:border-[#0D9926] text-[12px] font-normal transition-colors flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#0D9926]" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const res = exportBookingsToPDF(
                  filteredBookings.length > 0 ? filteredBookings : bookings
                );
                if (!res.ok && res.error) {
                  setErrorMessage(res.error);
                }
              }}
              title="Print or save PDF report of bookings"
              className="min-h-[44px] px-3.5 rounded-[6px] bg-[#FFFFFF] hover:bg-[#F3F3F7] text-[#15191E] border border-[#FF5900]/40 hover:border-[#FF5900] text-[12px] font-normal transition-colors flex items-center gap-1.5"
            >
              <FileText className="w-4 h-4 text-[#FF5900]" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {/* Ledger Filter & Search Bar */}
        <div className="px-4 sm:px-6 py-3 bg-[#F3F3F7] border-b border-[#B9BBC6] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#60646C] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="booking-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, phone, table..."
              aria-label="Search reservations by customer, phone, or table"
              className="tcn-input pl-9 pr-11"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear booking search"
                className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-xs text-[#60646C] hover:text-[#15191E]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Status Filter Buttons */}
          <div className="flex flex-wrap gap-2 text-[12px]">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-[44px] px-3 py-1.5 rounded-[6px] border transition-colors whitespace-nowrap ${
                statusFilter === 'all'
                  ? 'bg-[#C44200] border-[#C44200] text-white font-medium'
                  : 'bg-[#FFFFFF] border-[#B9BBC6] text-[#60646C] hover:text-[#15191E]'
              }`}
            >
              All ({bookings.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('confirmed')}
              className={`min-h-[44px] px-3 py-1.5 rounded-[6px] border transition-colors whitespace-nowrap ${
                statusFilter === 'confirmed'
                  ? 'bg-[#0052CC] border-[#0052CC] text-white font-medium'
                  : 'bg-[#FFFFFF] border-[#B9BBC6] text-[#60646C] hover:text-[#15191E]'
              }`}
            >
              Confirmed ({confirmedBookings.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('checked-in')}
              className={`min-h-[44px] px-3 py-1.5 rounded-[6px] border transition-colors whitespace-nowrap ${
                statusFilter === 'checked-in'
                  ? 'bg-[#096B1A] border-[#096B1A] text-white font-medium'
                  : 'bg-[#FFFFFF] border-[#B9BBC6] text-[#60646C] hover:text-[#15191E]'
              }`}
            >
              Checked In ({checkedInBookings.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('cancelled')}
              className={`min-h-[44px] px-3 py-1.5 rounded-[6px] border transition-colors whitespace-nowrap ${
                statusFilter === 'cancelled'
                  ? 'bg-[#15191E] border-[#15191E] text-white font-medium'
                  : 'bg-[#FFFFFF] border-[#B9BBC6] text-[#60646C] hover:text-[#15191E]'
              }`}
            >
              Cancelled ({cancelledBookings.length})
            </button>
          </div>
        </div>

        {bookings.length === 0 ? (
          <div className="p-12 text-center text-[#60646C]">
            <Calendar className="w-8 h-8 mx-auto mb-2 opacity-60 text-[#60646C]" aria-hidden="true" />
            <p className="text-[13px] font-medium text-[#15191E]">No advance bookings recorded yet.</p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="p-12 text-center text-[#60646C] space-y-2">
            <Search className="w-8 h-8 mx-auto opacity-60 text-[#60646C]" aria-hidden="true" />
            <p className="text-[13px] font-medium text-[#15191E]">No reservations match your search or filter.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="min-h-[44px] px-4 text-[13px] text-[#0052CC] hover:underline font-medium"
            >
              Clear filters
            </button>
          </div>
        ) : !isDesktop ? (
            <div className="divide-y divide-[#B9BBC6]">
              {paginatedBookings.map((booking) => (
                <div key={booking.id} className="p-4 space-y-2.5 text-[13px]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-[#000000] flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-[#FF5900] shrink-0" aria-hidden="true" />
                        <span className="truncate">{booking.customerName}</span>
                      </div>
                      <div className="text-[12px] text-[#60646C] font-mono tabular-nums flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-[#60646C] shrink-0" aria-hidden="true" /> {booking.customerPhone}
                      </div>
                    </div>
                    <div className="shrink-0">
                      {booking.status === 'confirmed' && <Badge variant="blue" dot size="sm">Confirmed</Badge>}
                      {booking.status === 'checked-in' && <Badge variant="emerald" dot size="sm">Checked In</Badge>}
                      {booking.status === 'cancelled' && <Badge variant="slate" size="sm">Cancelled</Badge>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#60646C]">
                    <span className="font-medium text-[#15191E]">{booking.tableName}</span>
                    <span className="font-mono tabular-nums">{booking.bookingDate} · {booking.startTime}</span>
                  </div>

                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[#60646C]">
                      {booking.durationMinutes} mins ({booking.playersCount} players)
                    </span>
                    <span className="font-mono tabular-nums font-medium text-[#096B1A]">
                      Deposit: {formatINR(booking.advanceDeposit)}
                    </span>
                  </div>

                  {booking.status === 'confirmed' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCheckIn(booking)}
                        className="flex-1 min-h-[44px] px-3 rounded-[6px] bg-[#D1F4D2] hover:bg-[#096B1A]/20 text-[#096B1A] font-medium text-[12px] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" /> Check-In
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(booking)}
                        className="min-w-[44px] min-h-[44px] px-3 rounded-[6px] border border-[#FFCCC7] bg-[#FFF1F0] hover:bg-[#CF1322] hover:text-white text-[#CF1322] text-[12px] font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                        title="Cancel Reservation"
                      >
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
        ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-[13px]">
                <thead>
                  <tr className="bg-[#F3F3F7] border-b border-[#B9BBC6] text-[#60646C] font-medium text-[12px]">
                    <th className="px-6 py-3">Customer</th>
                    <th className="px-6 py-3">Table</th>
                    <th className="px-6 py-3">Date & Time</th>
                    <th className="px-6 py-3">Duration</th>
                    <th className="px-6 py-3">Advance Deposit</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B9BBC6]">
                  {paginatedBookings.map((booking) => (
                    <tr
                      key={booking.id}
                      className="hover:bg-[#15191E]/[0.02] transition-colors duration-150"
                    >
                      <td className="px-6 py-4">
                        <div className="font-medium text-[#000000] flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-[#FF5900] shrink-0" aria-hidden="true" />
                          {booking.customerName}
                        </div>
                        <div className="text-[12px] text-[#60646C] font-mono tabular-nums flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3 text-[#60646C] shrink-0" aria-hidden="true" /> {booking.customerPhone}
                        </div>
                      </td>
                      <td className="px-6 py-4 font-medium text-[#15191E]">
                        {booking.tableName}
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-[#15191E] font-mono tabular-nums">{booking.bookingDate}</div>
                        <div className="text-[12px] text-[#60646C] font-mono tabular-nums flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#FF5900]" aria-hidden="true" /> {booking.startTime}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-[#60646C]">
                        {booking.durationMinutes} mins ({booking.playersCount} players)
                      </td>
                      <td className="px-6 py-4 font-mono tabular-nums font-medium text-[#096B1A] whitespace-nowrap">
                        {formatINR(booking.advanceDeposit)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {booking.status === 'confirmed' && (
                          <Badge variant="blue" dot size="sm">Confirmed</Badge>
                        )}
                        {booking.status === 'checked-in' && (
                          <Badge variant="emerald" dot size="sm">Checked In</Badge>
                        )}
                        {booking.status === 'cancelled' && (
                          <Badge variant="slate" size="sm">Cancelled</Badge>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        {booking.status === 'confirmed' && (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleCheckIn(booking)}
                              className="min-h-[44px] px-3.5 rounded-[6px] bg-[#D1F4D2] hover:bg-[#096B1A]/20 text-[#096B1A] font-medium text-[12px] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" /> Check-In
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancel(booking)}
                              aria-label={`Cancel reservation for ${booking.customerName}`}
                              className="min-w-[44px] min-h-[44px] rounded-[6px] hover:bg-[#FFF1F0] text-[#CF1322] flex items-center justify-center transition-colors"
                              title="Cancel Reservation"
                            >
                              <XCircle className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
        )}

        {/* Ledger Pagination Bar */}
        {filteredBookings.length > 0 && (
          <div className="px-4 sm:px-6 py-3 border-t border-[#B9BBC6] bg-[#FCFCFD] flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px]">
            <div className="text-[#60646C]">
              Showing <span className="font-medium text-[#15191E]">{(currentPage - 1) * pageSize + 1}</span> to{' '}
              <span className="font-medium text-[#15191E]">{Math.min(currentPage * pageSize, filteredBookings.length)}</span> of{' '}
              <span className="font-medium text-[#15191E]">{filteredBookings.length}</span> bookings
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="booking-rows-per-page" className="text-[#60646C]">Rows:</label>
                <select
                  id="booking-rows-per-page"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[6px] px-2 min-h-[44px] text-[16px] md:text-[12px] text-[#15191E] outline-none"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={500}>All ({filteredBookings.length})</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="min-h-[44px] px-3 rounded-[4px] border border-[#B9BBC6] bg-[#FFFFFF] hover:bg-[#F3F3F7] disabled:opacity-40 disabled:cursor-not-allowed font-normal text-[#15191E] transition-colors"
              >
                Previous
              </button>
              <span className="text-[#60646C] px-1 font-mono">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="min-h-[44px] px-3 rounded-[4px] border border-[#B9BBC6] bg-[#FFFFFF] hover:bg-[#F3F3F7] disabled:opacity-40 disabled:cursor-not-allowed font-normal text-[#15191E] transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* New Reservation Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title="New Table Reservation"
        maxWidth="lg"
        footer={
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 w-full">
            <Button type="button" variant="secondary" size="md" onClick={handleCloseModal} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button type="submit" form="new-booking-form" variant="primary" size="md" className="w-full sm:w-auto">
              Confirm Reservation
            </Button>
          </div>
        }
      >
        <form id="new-booking-form" onSubmit={handleCreateBooking} className="space-y-4 text-xs">
          {errorMessage && (
            <div className="bg-[#FFF1F0] border border-[#CF1322]/30 text-[#CF1322] p-3 rounded-[6px] font-semibold">
              {errorMessage}
            </div>
          )}

          <CustomerAutoSuggestInput
            customerName={customerName}
            setCustomerName={setCustomerName}
            customerPhone={customerPhone}
            setCustomerPhone={setCustomerPhone}
            selectedCustomer={selectedCustomer}
            setSelectedCustomer={setSelectedCustomer}
            onCustomerSelected={(cust) => {
              if (cust.notes && !notes) {
                setNotes(cust.notes);
              }
              if (cust.preferredGame) {
                const matchTable = tables.find((t) => t.type === cust.preferredGame);
                if (matchTable) setTableId(matchTable.id);
              }
            }}
          />

          <div>
            <label htmlFor="booking-target-table" className="block font-medium text-xs text-[#15191E] mb-1">
              Target Table
            </label>
            <select
              id="booking-target-table"
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              className="tcn-input"
            >
              <option value="" disabled>Select a table</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.shortCode} - {t.name} ({t.type.toUpperCase()} · ₹{t.ratePerHour}/hr)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="booking-date" className="block font-medium text-xs text-[#15191E] mb-1">
                Booking Date
              </label>
              <input
                id="booking-date"
                type="date"
                required
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                className="tcn-input"
              />
            </div>
            <div>
              <label htmlFor="booking-start-time" className="block font-medium text-xs text-[#15191E] mb-1">
                Start Time
              </label>
              <input
                id="booking-start-time"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="tcn-input font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="booking-duration" className="block font-medium text-xs text-[#15191E] mb-1">
                Duration (Minutes)
              </label>
              <select
                id="booking-duration"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="tcn-input"
              >
                <option value="" disabled>Select duration</option>
                <option value="30">30 Minutes</option>
                <option value="60">1 Hour (60 mins)</option>
                <option value="90">1.5 Hours (90 mins)</option>
                <option value="120">2 Hours (120 mins)</option>
                <option value="180">3 Hours (180 mins)</option>
              </select>
            </div>
            <div>
              <label htmlFor="booking-advance-deposit" className="block font-medium text-xs text-[#15191E] mb-1">
                Advance Deposit (₹)
              </label>
              <input
                id="booking-advance-deposit"
                type="number"
                min={0}
                step="any"
                value={advanceDeposit}
                onChange={(e) => setAdvanceDeposit(e.target.value)}
                placeholder="Enter the amount"
                className="tcn-input font-mono tabular-nums font-medium"
              />
            </div>
          </div>

          <div>
            <label htmlFor="booking-notes" className="block font-medium text-xs text-[#15191E] mb-1">
              Special Notes / Cues Request
            </label>
            <input
              id="booking-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Enter your message"
              className="tcn-input"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!cancellingBooking}
        onClose={() => setCancellingBooking(null)}
        onConfirm={confirmCancelBooking}
        title="Cancel Reservation"
        message={
          cancellingBooking
            ? `Cancel reservation for ${cancellingBooking.customerName} on ${cancellingBooking.tableName} (${cancellingBooking.bookingDate} at ${cancellingBooking.startTime})?`
            : ''
        }
        confirmLabel="Cancel Reservation"
        cancelLabel="Keep Reservation"
        variant="warning"
      />

      <ConfirmDialog
        isOpen={isClearAllOpen}
        onClose={() => setIsClearAllOpen(false)}
        onConfirm={confirmClearAllBookings}
        title="Clear All Advance Bookings"
        message="This will remove every reservation record from the bookings ledger and cannot be undone."
        confirmLabel="Clear All Bookings"
        variant="danger"
        requireTypedText="CLEAR"
      />
    </div>
  );
};
