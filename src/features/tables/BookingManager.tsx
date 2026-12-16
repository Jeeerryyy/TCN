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
import { useCustomers } from '../../context/CustomerContext';
import { CustomerAutoSuggestInput } from '../../components/ui/CustomerAutoSuggestInput';
import { KnownCustomerSummary } from '../../hooks/useCustomerLookup';
import { exportBookingsToCSV, exportBookingsToPDF } from '../../utils/exportBookings';
import { useEscapeKey } from '../../hooks/useEscapeKey';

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

  useEscapeKey(isModalOpen, handleCloseModal);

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

    // Check if customer is registered in CRM or register them automatically
    const existingCrm = customers.find(
      (c) =>
        c.phone.replace(/\D/g, '') === cleanPhone.replace(/\D/g, '') ||
        c.name.toLowerCase().trim() === cleanName.toLowerCase()
    );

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

  const handleCheckIn = (booking: TableBooking) => {
    const success = checkInBooking(booking.id);
    if (!success) {
      setErrorMessage(`Cannot check in: ${booking.tableName} is currently occupied or unavailable.`);
      setTimeout(() => setErrorMessage(null), 4000);
    } else {
      setSuccessMessage(`Session started on ${booking.tableName} for ${booking.customerName}.`);
      setTimeout(() => setSuccessMessage(null), 3000);
    }
  };

  const handleCancel = (booking: TableBooking) => {
    if (confirm(`Cancel reservation for ${booking.customerName}?`)) {
      cancelBooking(booking.id);
      setSuccessMessage(`Reservation #${booking.id.slice(-4)} cancelled.`);
      setTimeout(() => setSuccessMessage(null), 3000);
    }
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
          {bookings.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (confirm('Clear all advance booking records? This will leave your booking schedule completely empty and clean for live reservations.')) {
                  clearAllBookings();
                  setSuccessMessage('All booking records have been cleared.');
                  setTimeout(() => setSuccessMessage(null), 3000);
                }
              }}
              className="min-h-[44px] px-3.5 rounded-[8px] bg-[#FFFFFF] hover:bg-[#F3F3F7] text-[#FF3D00] text-[12px] font-normal transition-colors border border-[#B9BBC6] flex items-center gap-1.5 shrink-0"
              title="Clear all reservations from ledger"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear All</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenModal}
            className="min-h-[44px] px-4 rounded-[8px] bg-[#FF5900] hover:bg-[#E64E00] active:bg-[#CC4400] text-white text-[13px] font-normal transition-colors duration-150 border border-[rgba(66,87,138,0.15)] flex items-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" /> New Reservation
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="bg-[#D1F4D2] border border-[#0D9926]/30 rounded-[6px] p-3 text-xs font-semibold text-[#0D9926] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#0D9926]" /> {successMessage}
        </div>
      )}
      {errorMessage && (
        <div className="bg-[rgba(255,61,0,0.10)] border border-[#FF3D00]/30 rounded-[6px] p-3 text-xs font-semibold text-[#FF3D00] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#FF3D00]" /> {errorMessage}
        </div>
      )}

      {/* Booking Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-6 space-y-1 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="text-xs text-[#60646C] font-semibold uppercase tracking-wider">
            Active Bookings
          </div>
          <div className="text-2xl font-mono font-bold text-[#FF5900]">
            {confirmedBookings.length}
          </div>
          <div className="text-[11px] text-[#8B8D98]">Scheduled upcoming reservations</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-6 space-y-1 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="text-xs text-[#60646C] font-semibold uppercase tracking-wider">
            Advance Deposits
          </div>
          <div className="text-2xl font-mono font-bold text-[#0D9926]">
            {formatINR(totalDepositCollected)}
          </div>
          <div className="text-[11px] text-[#8B8D98]">Collected for upcoming games</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-6 space-y-1 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="text-xs text-[#60646C] font-semibold uppercase tracking-wider">
            Total History
          </div>
          <div className="text-2xl font-mono font-bold text-[#15191E]">
            {bookings.length}
          </div>
          <div className="text-[11px] text-[#8B8D98]">Recorded booking records</div>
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
              onClick={() => exportBookingsToPDF(filteredBookings.length > 0 ? filteredBookings : bookings)}
              title="Print or save PDF report of bookings"
              className="min-h-[44px] px-3.5 rounded-[6px] bg-[#FFFFFF] hover:bg-[#F3F3F7] text-[#15191E] border border-[#FF5900]/40 hover:border-[#FF5900] text-[12px] font-normal transition-colors flex items-center gap-1.5"
            >
              <FileText className="w-4 h-4 text-[#FF5900]" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {/* Ledger Filter & Search Bar */}
        <div className="px-4 sm:px-6 py-3 bg-[#F8F9FA] border-b border-[#B9BBC6] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
              className="w-full min-h-[44px] pl-9 pr-11 bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] text-[13px] text-[#15191E] outline-none focus:border-[#006EF5] placeholder:text-[#60646C]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear booking search"
                className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-xs text-[#60646C] hover:text-[#15191E]"
              >
                ✕
              </button>
            )}
          </div>

          {/* Status Filter Buttons */}
          <div className="flex flex-wrap gap-1.5 text-[12px]">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-[44px] px-3 py-1.5 rounded-[6px] border transition-colors whitespace-nowrap ${
                statusFilter === 'all'
                  ? 'bg-[#FF5900] border-[#FF5900] text-white font-medium'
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
                  ? 'bg-[#006EF5] border-[#006EF5] text-white font-medium'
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
                  ? 'bg-[#0D9926] border-[#0D9926] text-white font-medium'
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
          <div className="p-12 text-center text-[#8B8D98]">
            <Calendar className="w-8 h-8 mx-auto mb-2 opacity-40 text-[#60646C]" />
            <p className="text-[13px] font-medium">No advance bookings recorded yet.</p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="p-12 text-center text-[#8B8D98] space-y-2">
            <Search className="w-8 h-8 mx-auto opacity-40 text-[#60646C]" />
            <p className="text-[13px] font-medium text-[#15191E]">No reservations match your search or filter.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="min-h-[44px] px-4 text-[12px] text-[#006EF5] hover:underline font-medium"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card Layout (< md) */}
            <div className="md:hidden divide-y divide-[#B9BBC6]">
              {paginatedBookings.map((booking) => (
                <div key={booking.id} className="p-4 space-y-2.5 text-[13px]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-[#000000] flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-[#FF5900]" />
                        <span>{booking.customerName}</span>
                      </div>
                      <div className="text-[12px] text-[#60646C] font-mono flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-[#8B8D98]" /> {booking.customerPhone}
                      </div>
                    </div>
                    <div>
                      {booking.status === 'confirmed' && <Badge variant="blue" dot size="sm">Confirmed</Badge>}
                      {booking.status === 'checked-in' && <Badge variant="emerald" dot size="sm">Checked In</Badge>}
                      {booking.status === 'cancelled' && <Badge variant="slate" size="sm">Cancelled</Badge>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#60646C]">
                    <span className="font-medium text-[#15191E]">{booking.tableName}</span>
                    <span className="font-mono">{booking.bookingDate} · {booking.startTime}</span>
                  </div>

                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[#60646C]">
                      {booking.durationMinutes} mins ({booking.playersCount} players)
                    </span>
                    <span className="font-mono font-medium text-[#0D9926]">
                      Deposit: {formatINR(booking.advanceDeposit)}
                    </span>
                  </div>

                  {booking.status === 'confirmed' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCheckIn(booking)}
                        className="flex-1 min-h-[44px] px-3 rounded-[6px] bg-[#D1F4D2] hover:bg-[#0D9926]/20 text-[#0D9926] font-medium text-[12px] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" /> Check-In
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(booking)}
                        className="min-w-[44px] min-h-[44px] px-3 rounded-[6px] border border-[#FFCCC7] bg-[#FFF1F0] hover:bg-[#FF3D00] hover:text-white text-[#FF3D00] text-[12px] flex items-center justify-center gap-1 transition-colors"
                        title="Cancel Reservation"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Table View (>= md) */}
            <div className="hidden md:block overflow-x-auto">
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
                          <User className="w-3.5 h-3.5 text-[#FF5900]" />
                          {booking.customerName}
                        </div>
                        <div className="text-[12px] text-[#60646C] font-mono flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3 text-[#8B8D98]" /> {booking.customerPhone}
                        </div>
                      </td>
                      <td className="px-6 py-4 font-medium text-[#15191E]">
                        {booking.tableName}
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-[#15191E]">{booking.bookingDate}</div>
                        <div className="text-[12px] text-[#60646C] font-mono flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#FF5900]" /> {booking.startTime}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-[#60646C]">
                        {booking.durationMinutes} mins ({booking.playersCount} players)
                      </td>
                      <td className="px-6 py-4 font-mono font-medium text-[#0D9926]">
                        {formatINR(booking.advanceDeposit)}
                      </td>
                      <td className="px-6 py-4">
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
                      <td className="px-6 py-4 text-right">
                        {booking.status === 'confirmed' && (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleCheckIn(booking)}
                              className="min-h-[44px] px-3.5 rounded-[6px] bg-[#D1F4D2] hover:bg-[#0D9926]/20 text-[#0D9926] font-medium text-[12px] flex items-center gap-1.5 transition-colors"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" /> Check-In
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancel(booking)}
                              className="min-w-[44px] min-h-[44px] rounded-[6px] hover:bg-[rgba(255,61,0,0.12)] text-[#FF3D00] flex items-center justify-center transition-colors"
                              title="Cancel Reservation"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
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
                  className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[6px] px-2 min-h-[44px] text-[12px] text-[#15191E] outline-none"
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
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[1300] bg-[#15191E]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onKeyDown={(e) => {
            if (e.key === 'Escape') handleCloseModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-modal-heading"
            className="w-full max-w-lg bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] shadow-[0px_14px_36px_rgba(21,25,30,0.22)] overflow-hidden flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh] tcn-reveal"
          >
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#B9BBC6] flex items-center justify-between shrink-0">
              <h3 id="booking-modal-heading" className="text-[16px] font-medium text-[#000000]">
                New Table Reservation
              </h3>
              <button
                type="button"
                onClick={handleCloseModal}
                aria-label="Close new reservation dialog"
                className="min-w-[44px] min-h-[44px] rounded-[8px] [@media(hover:hover)]:hover:bg-[#15191E]/[0.08] text-[#60646C] inline-flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateBooking} className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto flex-1">
              {errorMessage && (
                <div className="bg-[rgba(255,61,0,0.10)] border border-[#FF3D00]/30 text-[#FF3D00] p-3 rounded-[6px] font-semibold">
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
                  className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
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
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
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
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] font-mono tabular-nums focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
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
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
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
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] font-mono tabular-nums font-medium placeholder-[#60646C] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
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
                  className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] placeholder-[#60646C] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
                />
              </div>

              <div className="pt-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 border-t border-[#B9BBC6]">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="min-h-[44px] px-4 rounded-[6px] border border-[#15191E] text-[#15191E] font-normal hover:bg-[#15191E]/[0.08] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-[8px] bg-[#FF5900] hover:bg-[#E64E00] active:bg-[#CC4400] text-white font-normal transition-colors border border-[rgba(66,87,138,0.15)] shadow-none"
                >
                  Confirm Reservation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
