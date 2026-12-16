/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, #FF5900 action orange */

import React, { useState } from 'react';
import { useTables } from '../../context/TableContext';
import { Table, TableType } from '../../types/table.types';
import { formatINR } from '../../utils/formatters';
import {
  Plus,
  Edit2,
  Trash2,
  Wrench,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { useEscapeKey } from '../../hooks/useEscapeKey';

export const TableStudio: React.FC = () => {
  const { tables, addTable, updateTable, deleteTable, activeSessionsMap } = useTables();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<Table | null>(null);

  useEscapeKey(Boolean(isAddModalOpen || editingTable), () => {
    setIsAddModalOpen(false);
    setEditingTable(null);
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form states
  const [tableName, setTableName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [tableType, setTableType] = useState<TableType | ''>('');
  const [tableSize, setTableSize] = useState('');
  const [clothColor, setClothColor] = useState('');
  const [ratePerHour, setRatePerHour] = useState('');
  const [ratePerMinute, setRatePerMinute] = useState('');
  const [minMinutes, setMinMinutes] = useState('');
  const [locationZone, setLocationZone] = useState('');

  const poolCount = tables.filter((t) => t.type === 'pool').length;
  const snookerCount = tables.filter((t) => t.type === 'snooker').length;
  const avgRate = Math.round(
    tables.reduce((sum, t) => sum + t.ratePerHour, 0) / (tables.length || 1)
  );

  const resetForm = () => {
    setTableName('');
    setShortCode('');
    setTableType('');
    setTableSize('');
    setClothColor('');
    setRatePerHour('');
    setRatePerMinute('');
    setMinMinutes('');
    setLocationZone('');
    setErrorMessage(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (table: Table) => {
    setEditingTable(table);
    setTableName(table.name);
    setShortCode(table.shortCode);
    setTableType(table.type);
    setTableSize(table.size);
    setClothColor(table.clothColor);
    setRatePerHour(table.ratePerHour.toString());
    setRatePerMinute(
      table.ratePerMinute !== undefined
        ? table.ratePerMinute.toString()
        : (table.ratePerHour / 60).toFixed(2)
    );
    setMinMinutes(table.minMinutes.toString());
    setLocationZone(table.locationZone || '');
    setErrorMessage(null);
  };

  const handleSaveNewTable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableName.trim() || !shortCode.trim()) {
      setErrorMessage('Please provide both a Table Name and a Short Code.');
      return;
    }

    if (!tableType) {
      setErrorMessage('Please select a game type.');
      return;
    }

    const rate = parseFloat(ratePerHour);
    const minMins = parseInt(minMinutes, 10);
    const customPerMin = parseFloat(ratePerMinute);

    if (isNaN(rate) || rate <= 0) {
      setErrorMessage('Hourly rate must be a valid positive number.');
      return;
    }

    const calculatedPerMin =
      !isNaN(customPerMin) && customPerMin > 0
        ? customPerMin
        : Number((rate / 60).toFixed(2));

    addTable({
      name: tableName.trim(),
      shortCode: shortCode.trim().toUpperCase(),
      type: tableType,
      size: tableSize,
      clothColor,
      ratePerHour: rate,
      ratePerMinute: calculatedPerMin,
      minMinutes: isNaN(minMins) ? 0 : minMins,
      locationZone,
    });

    setIsAddModalOpen(false);
    resetForm();
    setSuccessMessage(`Table "${tableName}" added successfully.`);
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const handleSaveEditTable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTable) return;

    if (!tableType) {
      setErrorMessage('Please select a game type.');
      return;
    }

    const rate = parseFloat(ratePerHour);
    const minMins = parseInt(minMinutes, 10);
    const customPerMin = parseFloat(ratePerMinute);

    if (isNaN(rate) || rate <= 0) {
      setErrorMessage('Hourly rate must be a valid positive number.');
      return;
    }

    const calculatedPerMin =
      !isNaN(customPerMin) && customPerMin > 0
        ? customPerMin
        : Number((rate / 60).toFixed(2));

    updateTable(editingTable.id, {
      name: tableName.trim(),
      shortCode: shortCode.trim().toUpperCase(),
      type: tableType,
      size: tableSize,
      clothColor,
      ratePerHour: rate,
      ratePerMinute: calculatedPerMin,
      minMinutes: isNaN(minMins) ? 0 : minMins,
      locationZone,
    });

    setEditingTable(null);
    resetForm();
    setSuccessMessage(`Table "${tableName}" updated successfully.`);
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const handleDelete = (table: Table) => {
    if (confirm(`Are you sure you want to delete ${table.name}?`)) {
      const res = deleteTable(table.id);
      if (!res.success) {
        setErrorMessage(res.message || 'Failed to delete table.');
        setTimeout(() => setErrorMessage(null), 5000);
      } else {
        setSuccessMessage(`Table ${table.name} has been removed.`);
        setTimeout(() => setSuccessMessage(null), 3000);
      }
    }
  };

  const handleToggleMaintenance = (table: Table) => {
    if (table.status === 'occupied' || table.status === 'paused') {
      setErrorMessage(`Cannot mark ${table.name} under maintenance while session is live.`);
      setTimeout(() => setErrorMessage(null), 4000);
      return;
    }
    const newStatus = table.status === 'maintenance' ? 'available' : 'maintenance';
    updateTable(table.id, { status: newStatus });
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-medium text-[#000000]">
            Table Studio & Configuration
          </h2>
          <p className="text-[13px] text-[#60646C] mt-0.5">
            Manage rates, table dimensions, and venue board inventory.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="min-h-[44px] px-4 rounded-[8px] bg-[#FF5900] hover:bg-[#E64E00] active:bg-[#CC4400] text-white text-[13px] font-normal transition-colors duration-150 border border-[rgba(66,87,138,0.15)] flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" /> Add New Table
        </button>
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

      {/* Arena Inventory Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-6 space-y-1 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="text-xs text-[#60646C] font-semibold uppercase tracking-wider">
            Total Arena Tables
          </div>
          <div className="text-2xl font-mono font-bold text-[#15191E]">{tables.length}</div>
          <div className="text-[11px] text-[#8B8D98]">Pool & Snooker boards active</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-6 space-y-1 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="text-xs text-[#60646C] font-semibold uppercase tracking-wider">
            Pool Tables
          </div>
          <div className="text-2xl font-mono font-bold text-[#FF5900]">{poolCount}</div>
          <div className="text-[11px] text-[#8B8D98]">Standard 7ft & 8ft Pro Series</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-6 space-y-1 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="text-xs text-[#60646C] font-semibold uppercase tracking-wider">
            Snooker Tables
          </div>
          <div className="text-2xl font-mono font-bold text-[#006EF5]">{snookerCount}</div>
          <div className="text-[11px] text-[#8B8D98]">10ft & 12ft Championship Riley</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-6 space-y-1 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="text-xs text-[#60646C] font-semibold uppercase tracking-wider">
            Average Hourly Rate
          </div>
          <div className="text-2xl font-mono font-bold text-[#0D9926]">{formatINR(avgRate)}/hr</div>
          <div className="text-[11px] text-[#8B8D98]">Across all active inventory</div>
        </div>
      </div>

      {/* Editable Table Catalog List */}
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] overflow-hidden shadow-[0px_2px_8px_rgba(0,0,0,0.06)]">
        <div className="px-4 sm:px-6 py-4 border-b border-[#B9BBC6] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-medium text-[#000000]">
            Configured Tables ({tables.length})
          </h3>
          <span className="text-[12px] text-[#60646C]">Live floor inventory</span>
        </div>

        {/* Mobile Cards View (< md) */}
        <div className="md:hidden divide-y divide-[#B9BBC6]">
          {tables.map((table) => {
            const hasSession = !!activeSessionsMap[table.id];
            return (
              <div key={table.id} className="p-4 space-y-3 text-[13px]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-medium text-[#FF5900]">{table.shortCode}</span>
                      <span className="font-medium text-[#000000]">{table.name}</span>
                    </div>
                    <div className="text-[12px] text-[#60646C] mt-0.5 capitalize">
                      {table.type} · {table.size} · {table.clothColor}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-medium text-[#15191E]">{formatINR(table.ratePerHour)}/hr</div>
                    <div className="text-[11px] font-mono text-[#FF5900]">
                      ₹{(table.ratePerMinute ?? (table.ratePerHour / 60)).toFixed(2)}/min
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    {table.status === 'available' && <Badge variant="emerald" dot size="sm">Available</Badge>}
                    {table.status === 'occupied' && <Badge variant="rose" dot size="sm">Live Session</Badge>}
                    {table.status === 'paused' && <Badge variant="amber" dot size="sm">Paused</Badge>}
                    {table.status === 'maintenance' && <Badge variant="slate" size="sm">Maintenance</Badge>}
                  </div>
                  <span className="text-[12px] text-[#60646C]">Min {table.minMinutes} mins</span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleToggleMaintenance(table)}
                    className="flex-1 min-h-[44px] px-2.5 rounded-[6px] border border-[#B9BBC6] bg-[#FFFFFF] hover:bg-[#F3F3F7] text-[#15191E] text-[12px] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Wrench className="w-3.5 h-3.5" /> Maint.
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(table)}
                    className="flex-1 min-h-[44px] px-2.5 rounded-[6px] bg-[#D5E8FB] hover:bg-[#006EF5]/20 text-[#006EF5] text-[12px] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    disabled={hasSession}
                    onClick={() => handleDelete(table)}
                    className={`min-w-[44px] min-h-[44px] rounded-[6px] inline-flex items-center justify-center transition-colors ${
                      hasSession
                        ? 'bg-[#F3F3F7] text-[#8B8D98] cursor-not-allowed opacity-50'
                        : 'bg-[rgba(255,61,0,0.12)] hover:bg-[rgba(255,61,0,0.20)] text-[#FF3D00]'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-[13px]">
            <thead>
              <tr className="bg-[#F3F3F7] border-b border-[#B9BBC6] text-[#60646C] font-medium text-[12px]">
                <th className="px-6 py-3">Code</th>
                <th className="px-6 py-3">Table Name</th>
                <th className="px-6 py-3">Type & Size</th>
                <th className="px-6 py-3">Cloth / Felt</th>
                <th className="px-6 py-3">Hourly Rate</th>
                <th className="px-6 py-3">Min Duration</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#B9BBC6]">
              {tables.map((table) => {
                const hasSession = !!activeSessionsMap[table.id];
                return (
                  <tr
                    key={table.id}
                    className="hover:bg-[#15191E]/[0.02] transition-colors duration-150"
                  >
                    <td className="px-6 py-4 font-mono font-medium text-[#FF5900]">
                      {table.shortCode}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-[#000000]">{table.name}</div>
                      <div className="text-[12px] text-[#60646C]">{table.locationZone || 'Main Hall'}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="capitalize font-medium text-[#15191E]">
                        {table.type}
                      </span>
                      <div className="text-[12px] text-[#60646C]">{table.size}</div>
                    </td>
                    <td className="px-6 py-4 text-[#60646C]">
                      {table.clothColor}
                    </td>
                    <td className="px-6 py-4 font-mono font-medium text-[#15191E]">
                      <div>{formatINR(table.ratePerHour)}/hr</div>
                      <div className="text-[11px] text-[#FF5900] font-normal">
                        ₹{(table.ratePerMinute ?? (table.ratePerHour / 60)).toFixed(2)}/min
                      </div>
                    </td>
                    <td className="px-6 py-4 text-[#60646C]">
                      {table.minMinutes} mins
                    </td>
                    <td className="px-6 py-4">
                      {table.status === 'available' && (
                        <Badge variant="emerald" dot size="sm">Available</Badge>
                      )}
                      {table.status === 'occupied' && (
                        <Badge variant="rose" dot size="sm">Live Session</Badge>
                      )}
                      {table.status === 'paused' && (
                        <Badge variant="amber" dot size="sm">Paused</Badge>
                      )}
                      {table.status === 'maintenance' && (
                        <Badge variant="slate" size="sm">Maintenance</Badge>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleMaintenance(table)}
                          title="Toggle Maintenance"
                          className="min-w-[44px] min-h-[44px] rounded-[6px] border border-[#B9BBC6] bg-[#FFFFFF] hover:bg-[#F3F3F7] text-[#60646C] hover:text-[#15191E] inline-flex items-center justify-center transition-colors"
                        >
                          <Wrench className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(table)}
                          title="Edit Table Details"
                          className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#D5E8FB] hover:bg-[#006EF5]/20 text-[#006EF5] inline-flex items-center justify-center transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={hasSession}
                          onClick={() => handleDelete(table)}
                          title={hasSession ? 'Cannot delete live table' : 'Delete Table'}
                          className={`min-w-[44px] min-h-[44px] rounded-[6px] inline-flex items-center justify-center transition-colors ${
                            hasSession
                              ? 'bg-[#F3F3F7] text-[#8B8D98] cursor-not-allowed opacity-50'
                              : 'bg-[rgba(255,61,0,0.12)] hover:bg-[rgba(255,61,0,0.20)] text-[#FF3D00]'
                          }`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Add or Edit Table */}
      {(isAddModalOpen || editingTable) && (
        <div
          className="fixed inset-0 z-[1300] bg-[#15191E]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsAddModalOpen(false);
              setEditingTable(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="table-studio-modal-heading"
            className="w-full max-w-lg bg-[#FFFFFF] border border-[#B9BBC6] rounded-[12px] shadow-[0px_14px_36px_rgba(21,25,30,0.22)] overflow-hidden flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh] tcn-reveal"
          >
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#B9BBC6] flex items-center justify-between shrink-0">
              <h3 id="table-studio-modal-heading" className="text-[16px] font-medium text-[#000000]">
                {editingTable ? `Edit ${editingTable.name}` : 'Add New Table'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingTable(null);
                }}
                aria-label="Close table configuration dialog"
                className="min-w-[44px] min-h-[44px] rounded-[8px] [@media(hover:hover)]:hover:bg-[#15191E]/[0.08] text-[#60646C] inline-flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={editingTable ? handleSaveEditTable : handleSaveNewTable}
              className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto flex-1"
            >
              {errorMessage && (
                <div className="bg-[rgba(255,61,0,0.10)] border border-[#FF3D00]/30 text-[#FF3D00] p-3 rounded-[6px] font-medium">
                  {errorMessage}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ts-table-name" className="block font-medium text-xs text-[#15191E] mb-1">
                    Table Name
                  </label>
                  <input
                    id="ts-table-name"
                    type="text"
                    required
                    value={tableName}
                    onChange={(e) => setTableName(e.target.value)}
                    placeholder="Enter table name"
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] placeholder-[#60646C] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
                  />
                </div>
                <div>
                  <label htmlFor="ts-short-code" className="block font-medium text-xs text-[#15191E] mb-1">
                    Short Code (2-3 chars)
                  </label>
                  <input
                    id="ts-short-code"
                    type="text"
                    required
                    maxLength={4}
                    value={shortCode}
                    onChange={(e) => setShortCode(e.target.value)}
                    placeholder="Enter short code"
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] font-mono tabular-nums font-medium uppercase placeholder-[#60646C] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ts-game-type" className="block font-medium text-xs text-[#15191E] mb-1">
                    Game Type
                  </label>
                  <select
                    id="ts-game-type"
                    value={tableType}
                    onChange={(e) => setTableType(e.target.value as TableType)}
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
                  >
                    <option value="" disabled>Select game type</option>
                    <option value="pool">Pool Table</option>
                    <option value="snooker">Snooker Table</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ts-table-size" className="block font-medium text-xs text-[#15191E] mb-1">
                    Table Size
                  </label>
                  <input
                    id="ts-table-size"
                    type="text"
                    value={tableSize}
                    onChange={(e) => setTableSize(e.target.value)}
                    placeholder="Enter table size"
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] placeholder-[#60646C] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="ts-rate-hour" className="block font-medium text-xs text-[#15191E] mb-1">
                    Hourly Rate (₹)
                  </label>
                  <input
                    id="ts-rate-hour"
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={ratePerHour}
                    onChange={(e) => {
                      setRatePerHour(e.target.value);
                      const num = Number(e.target.value);
                      if (!isNaN(num) && num > 0) {
                        setRatePerMinute((num / 60).toFixed(2));
                      }
                    }}
                    placeholder="e.g. 150"
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] font-mono tabular-nums font-medium placeholder-[#60646C] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
                  />
                </div>
                <div>
                  <label htmlFor="ts-rate-min" className="block font-medium text-xs text-[#15191E] mb-1">
                    Rate / Minute (₹)
                  </label>
                  <input
                    id="ts-rate-min"
                    type="number"
                    step="any"
                    min="0"
                    value={ratePerMinute}
                    onChange={(e) => {
                      setRatePerMinute(e.target.value);
                      const num = Number(e.target.value);
                      if (!isNaN(num) && num > 0) {
                        setRatePerHour(Math.round(num * 60).toString());
                      }
                    }}
                    placeholder="e.g. 2.50"
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#FF5900] font-mono tabular-nums font-medium placeholder-[#60646C] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
                  />
                </div>
                <div>
                  <label htmlFor="ts-min-duration" className="block font-medium text-xs text-[#15191E] mb-1">
                    Min Duration (mins)
                  </label>
                  <input
                    id="ts-min-duration"
                    type="number"
                    min={0}
                    step="any"
                    value={minMinutes}
                    onChange={(e) => setMinMinutes(e.target.value)}
                    placeholder="0 = Exact Time"
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] tabular-nums placeholder-[#60646C] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ts-cloth-color" className="block font-medium text-xs text-[#15191E] mb-1">
                    Cloth / Felt Color
                  </label>
                  <input
                    id="ts-cloth-color"
                    type="text"
                    value={clothColor}
                    onChange={(e) => setClothColor(e.target.value)}
                    placeholder="Enter cloth color"
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] placeholder-[#60646C] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
                  />
                </div>
                <div>
                  <label htmlFor="ts-location-zone" className="block font-medium text-xs text-[#15191E] mb-1">
                    Arena Location Zone
                  </label>
                  <input
                    id="ts-location-zone"
                    type="text"
                    value={locationZone}
                    onChange={(e) => setLocationZone(e.target.value)}
                    placeholder="Enter location zone"
                    className="w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border border-[#B9BBC6] text-sm text-[#15191E] placeholder-[#60646C] focus:outline-none focus:border-[#006EF5] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.18)] transition-all"
                  />
                </div>
              </div>

              <div className="pt-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 border-t border-[#B9BBC6]">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setEditingTable(null);
                  }}
                  className="min-h-[44px] px-4 rounded-[6px] border border-[#15191E] text-[#15191E] font-normal hover:bg-[#15191E]/[0.08] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-[8px] bg-[#FF5900] hover:bg-[#E64E00] active:bg-[#CC4400] text-white font-normal transition-colors border border-[rgba(66,87,138,0.15)] shadow-none"
                >
                  {editingTable ? 'Save Changes' : 'Create Table'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
