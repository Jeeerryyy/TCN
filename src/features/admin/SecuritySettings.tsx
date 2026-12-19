/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import {
  ShieldCheck,
  KeyRound,
  Eye,
  EyeOff,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Lock,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';

export const SecuritySettings: React.FC = () => {
  const { pins, updatePins, resetPinsToDefault, isAdmin } = useAuth();
  const { addToast } = useToast();

  // Visibility toggle for inspecting current active PINs
  const [showAdminCurrentPin, setShowAdminCurrentPin] = useState(false);
  const [showStaffCurrentPin, setShowStaffCurrentPin] = useState(false);

  // Form states
  const [currentAdminPin, setCurrentAdminPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [confirmAdminPin, setConfirmAdminPin] = useState('');
  const [newStaffPin, setNewStaffPin] = useState('');
  const [confirmStaffPin, setConfirmStaffPin] = useState('');

  // Password visibility for form fields
  const [showNewAdminPin, setShowNewAdminPin] = useState(false);
  const [showNewStaffPin, setShowNewStaffPin] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  if (!isAdmin) {
    return (
      <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[10px] p-8 sm:p-12 text-center max-w-md mx-auto my-12 space-y-4 shadow-[0px_8px_24px_rgba(0,0,0,0.15)]">
        <div className="w-12 h-12 rounded-[6px] bg-[#FFF1F0] text-[#CF1322] flex items-center justify-center mx-auto border border-[#CF1322]/25">
          <ShieldAlert className="w-6 h-6" aria-hidden="true" />
        </div>
        <h3 className="text-[16px] font-medium text-[#000000]">Executive Clearance Required</h3>
        <p className="text-[13px] text-[#60646C]">
          Only authenticated Administrators have permission to modify terminal passcodes.
        </p>
      </div>
    );
  }

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // 1. Verify current admin PIN
      if (currentAdminPin.trim() !== pins.admin) {
        addToast({
          type: 'error',
          title: 'Authorization Failed',
          message: 'The current Admin PIN entered is incorrect.',
        });
        setIsSubmitting(false);
        return;
      }

      // Check if user specified any changes
      const willChangeAdmin = newAdminPin.trim().length > 0;
      const willChangeStaff = newStaffPin.trim().length > 0;

      if (!willChangeAdmin && !willChangeStaff) {
        addToast({
          type: 'warning',
          title: 'No Changes Specified',
          message: 'Please provide a new Admin PIN or new Staff PIN to update.',
        });
        setIsSubmitting(false);
        return;
      }

      // Validate Admin PIN if changing
      if (willChangeAdmin) {
        if (!/^\d{4}$/.test(newAdminPin.trim())) {
          addToast({
            type: 'error',
            title: 'Invalid Admin PIN',
            message: 'Admin PIN must be exactly 4 numeric digits (0-9).',
          });
          setIsSubmitting(false);
          return;
        }
        if (newAdminPin.trim() !== confirmAdminPin.trim()) {
          addToast({
            type: 'error',
            title: 'Admin PIN Mismatch',
            message: 'The new Admin PIN and confirmation do not match.',
          });
          setIsSubmitting(false);
          return;
        }
      }

      // Validate Staff PIN if changing
      if (willChangeStaff) {
        if (!/^\d{4}$/.test(newStaffPin.trim())) {
          addToast({
            type: 'error',
            title: 'Invalid Staff PIN',
            message: 'Staff PIN must be exactly 4 numeric digits (0-9).',
          });
          setIsSubmitting(false);
          return;
        }
        if (newStaffPin.trim() !== confirmStaffPin.trim()) {
          addToast({
            type: 'error',
            title: 'Staff PIN Mismatch',
            message: 'The new Staff PIN and confirmation do not match.',
          });
          setIsSubmitting(false);
          return;
        }
      }

      const targetAdmin = willChangeAdmin ? newAdminPin.trim() : pins.admin;
      const targetStaff = willChangeStaff ? newStaffPin.trim() : pins.staff;

      if (targetAdmin === targetStaff) {
        addToast({
          type: 'error',
          title: 'Security Conflict',
          message: 'Admin PIN and Staff PIN cannot be identical.',
        });
        setIsSubmitting(false);
        return;
      }

      const result = updatePins({ admin: targetAdmin, staff: targetStaff });

      if (result.success) {
        addToast({
          type: 'success',
          title: 'Passcodes Updated & Synced',
          message: 'Terminal PINs updated and synchronized across all connected devices.',
        });
        // Clear sensitive inputs
        setCurrentAdminPin('');
        setNewAdminPin('');
        setConfirmAdminPin('');
        setNewStaffPin('');
        setConfirmStaffPin('');
      } else {
        addToast({
          type: 'error',
          title: 'Update Error',
          message: result.error || 'Failed to update passcodes.',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetDefaults = () => {
    setIsResetConfirmOpen(true);
  };

  const confirmResetDefaults = () => {
    resetPinsToDefault();
    addToast({
      type: 'info',
      title: 'Initial Defaults Restored',
      message: 'Terminal passcodes restored to initial setup defaults. Change both PINs immediately.',
    });
    setCurrentAdminPin('');
    setNewAdminPin('');
    setConfirmAdminPin('');
    setNewStaffPin('');
    setConfirmStaffPin('');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#B9BBC6] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[8px] bg-[#FF5900]/10 flex items-center justify-center text-[#FF5900] border border-[#FF5900]/20 shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[20px] font-medium text-[#000000]">
              Terminal Access & PIN Management
            </h1>
            <p className="text-[13px] text-[#60646C]">
              Configure 4-digit floor passcodes for terminal logins and shift changes.
            </p>
          </div>
        </div>
      </div>

      {/* Active PINs Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Administrator Card */}
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[10px] p-4 sm:p-5 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] relative overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#15191E] text-[#FFFFFF] font-medium text-[14px] flex items-center justify-center shrink-0">
                AD
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] font-medium text-[#000000]">Administrator</h3>
                <p className="text-[12px] text-[#60646C]">General Operations &amp; Management</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#096B1A] bg-[#D1F4D2] px-2.5 py-0.5 rounded-full border border-[#096B1A]/20 shrink-0">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Active
            </span>
          </div>

          <div className="mt-5 pt-4 border-t border-[#B9BBC6]/60 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[12px] text-[#60646C] font-medium block">
                Current Terminal PIN
              </span>
              <span className="text-[20px] font-mono tabular-nums font-medium tracking-widest text-[#000000]">
                {showAdminCurrentPin ? pins.admin : '••••'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAdminCurrentPin(!showAdminCurrentPin)}
              className="min-h-[44px] px-3.5 rounded-[6px] border border-[#B9BBC6] text-[12px] font-medium text-[#15191E] hover:bg-[#F3F3F7] transition-colors flex items-center gap-1.5 shrink-0"
            >
              {showAdminCurrentPin ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
              {showAdminCurrentPin ? 'Hide PIN' : 'Reveal PIN'}
            </button>
          </div>
        </div>

        {/* Floor Staff Card */}
        <div className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[10px] p-4 sm:p-5 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] relative overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#C44200] text-[#FFFFFF] font-medium text-[14px] flex items-center justify-center shrink-0">
                ST
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] font-medium text-[#000000]">Floor Staff</h3>
                <p className="text-[12px] text-[#60646C]">Floor Operations, POS &amp; KOTs</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#096B1A] bg-[#D1F4D2] px-2.5 py-0.5 rounded-full border border-[#096B1A]/20 shrink-0">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Active
            </span>
          </div>

          <div className="mt-5 pt-4 border-t border-[#B9BBC6]/60 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[12px] text-[#60646C] font-medium block">
                Current Terminal PIN
              </span>
              <span className="text-[20px] font-mono tabular-nums font-medium tracking-widest text-[#000000]">
                {showStaffCurrentPin ? pins.staff : '••••'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowStaffCurrentPin(!showStaffCurrentPin)}
              className="min-h-[44px] px-3.5 rounded-[6px] border border-[#B9BBC6] text-[12px] font-medium text-[#15191E] hover:bg-[#F3F3F7] transition-colors flex items-center gap-1.5 shrink-0"
            >
              {showStaffCurrentPin ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
              {showStaffCurrentPin ? 'Hide PIN' : 'Reveal PIN'}
            </button>
          </div>
        </div>
      </div>

      {/* PIN Change Form */}
      <form onSubmit={handleUpdate} className="bg-[#FFFFFF] border border-[#B9BBC6] rounded-[10px] p-4 sm:p-6 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] space-y-6">
        <div>
          <h2 className="text-[16px] font-medium text-[#000000]">Change Access Passcodes</h2>
          <p className="text-[13px] text-[#60646C]">
            Passcodes must contain 4 numeric digits. Administrator and Floor Staff PINs must be distinct.
          </p>
        </div>

        {/* Current Admin Verification */}
        <div className="bg-[#F3F3F7] border border-[#B9BBC6] rounded-[8px] p-4">
          <label htmlFor="sec-current-admin-pin" className="block text-[12px] font-medium text-[#000000] mb-1 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#FF5900]" aria-hidden="true" />
            Current Admin PIN (Required) <span className="text-[#CF1322]">*</span>
          </label>
          <p className="text-[12px] text-[#60646C] mb-2">
            Enter your existing Administrator passcode to authorize updates.
          </p>
          <input
            id="sec-current-admin-pin"
            type="password"
            maxLength={4}
            inputMode="numeric"
            value={currentAdminPin}
            onChange={(e) => setCurrentAdminPin(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            required
            className="tcn-input sm:w-64 font-mono tabular-nums font-medium tracking-widest text-[#000000]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 pt-2">
          {/* Admin PIN Block */}
          <div className="space-y-4 border border-[#B9BBC6] rounded-[8px] p-4 bg-[#FFFFFF]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold text-[#000000] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0052CC]" aria-hidden="true" />
                New Administrator PIN
              </h3>
              <span className="text-[12px] text-[#60646C]">Optional if unchanged</span>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="sec-new-admin-pin" className="block text-[12px] font-medium text-[#15191E] mb-1">
                  New 4-Digit Passcode
                </label>
                <div className="relative">
                  <input
                    id="sec-new-admin-pin"
                    type={showNewAdminPin ? 'text' : 'password'}
                    maxLength={4}
                    inputMode="numeric"
                    value={newAdminPin}
                    onChange={(e) => setNewAdminPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 4 digits"
                    className="tcn-input pr-12 font-mono tabular-nums font-medium tracking-widest text-[#000000]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewAdminPin(!showNewAdminPin)}
                    className="min-w-[44px] min-h-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#60646C] hover:text-[#000000]"
                    aria-label="Toggle Admin PIN visibility"
                  >
                    {showNewAdminPin ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="sec-confirm-admin-pin" className="block text-[12px] font-medium text-[#15191E] mb-1">
                  Confirm Administrator PIN
                </label>
                <input
                  id="sec-confirm-admin-pin"
                  type="password"
                  maxLength={4}
                  inputMode="numeric"
                  value={confirmAdminPin}
                  onChange={(e) => setConfirmAdminPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Re-enter 4 digits"
                  disabled={newAdminPin.length === 0}
                  className="tcn-input font-mono tabular-nums font-medium tracking-widest text-[#000000] disabled:bg-[#F3F3F7] disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Staff PIN Block */}
          <div className="space-y-4 border border-[#B9BBC6] rounded-[8px] p-4 bg-[#FFFFFF]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-medium text-[#000000] flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#FF5900]" aria-hidden="true" />
                New Floor Staff PIN
              </h3>
              <span className="text-[12px] text-[#60646C]">Optional if unchanged</span>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="sec-new-staff-pin" className="block text-[12px] font-medium text-[#15191E] mb-1">
                  New 4-Digit Passcode
                </label>
                <div className="relative">
                  <input
                    id="sec-new-staff-pin"
                    type={showNewStaffPin ? 'text' : 'password'}
                    maxLength={4}
                    inputMode="numeric"
                    value={newStaffPin}
                    onChange={(e) => setNewStaffPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 4 digits"
                    className="tcn-input pr-12 font-mono tabular-nums font-medium tracking-widest text-[#000000]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewStaffPin(!showNewStaffPin)}
                    className="min-w-[44px] min-h-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#60646C] hover:text-[#000000]"
                    aria-label="Toggle Staff PIN visibility"
                  >
                    {showNewStaffPin ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="sec-confirm-staff-pin" className="block text-[12px] font-medium text-[#15191E] mb-1">
                  Confirm Floor Staff PIN
                </label>
                <input
                  id="sec-confirm-staff-pin"
                  type="password"
                  maxLength={4}
                  inputMode="numeric"
                  value={confirmStaffPin}
                  onChange={(e) => setConfirmStaffPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Re-enter 4 digits"
                  disabled={newStaffPin.length === 0}
                  className="tcn-input font-mono tabular-nums font-medium tracking-widest text-[#000000] disabled:bg-[#F3F3F7] disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="pt-4 border-t border-[#B9BBC6]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[12px] text-[#60646C]">
            Changes take effect immediately on this kiosk and persist across reloads.
          </p>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting || currentAdminPin.length !== 4}
            className="w-full sm:w-auto"
          >
            <KeyRound className="w-4 h-4 mr-2" aria-hidden="true" />
            {isSubmitting ? 'Saving Passcodes...' : 'Save Updated Passcodes'}
          </Button>
        </div>
      </form>

      {/* Danger Zone: Factory Reset */}
      <div className="bg-[#FFFFFF] border border-[#CF1322]/30 rounded-[10px] p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
          <div className="w-9 h-9 rounded-[6px] bg-[#FFF1F0] text-[#CF1322] flex items-center justify-center shrink-0 border border-[#CF1322]/25">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-[15px] font-semibold text-[#000000]">Emergency Reset to Factory Defaults</h3>
            <p className="text-[13px] text-[#60646C] mt-0.5">
              If passcodes are forgotten or staff turnover occurs, this restores initial setup passcodes for Administrator and Floor Staff. Rotate custom PINs immediately after reset.
            </p>
          </div>
          <Button
            type="button"
            variant="danger"
            onClick={handleResetDefaults}
            className="w-full sm:w-auto shrink-0 text-[13px]"
          >
            <RotateCcw className="w-4 h-4 mr-1.5" aria-hidden="true" />
            Restore Defaults
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={confirmResetDefaults}
        title="Restore Factory Default Passcodes"
        message="Are you sure you want to restore initial default terminal passcodes for Administrator and Floor Staff? Update both PINs immediately afterward."
        confirmLabel="Restore Defaults"
        variant="danger"
      />
    </div>
  );
};
