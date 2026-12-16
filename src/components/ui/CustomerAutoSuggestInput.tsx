/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState, useRef, useEffect } from 'react';
import { useCustomerLookup, KnownCustomerSummary } from '../../hooks/useCustomerLookup';
import { User, Phone, CheckCircle2, Sparkles, X, ChevronRight } from 'lucide-react';

interface CustomerAutoSuggestInputProps {
  customerName: string;
  setCustomerName: (name: string) => void;
  customerPhone: string;
  setCustomerPhone: (phone: string) => void;
  onCustomerSelected?: (customer: KnownCustomerSummary) => void;
  selectedCustomer?: KnownCustomerSummary | null;
  setSelectedCustomer?: (customer: KnownCustomerSummary | null) => void;
  nameLabel?: string;
  phoneLabel?: string;
  required?: boolean;
}

export const CustomerAutoSuggestInput: React.FC<CustomerAutoSuggestInputProps> = ({
  customerName,
  setCustomerName,
  customerPhone,
  setCustomerPhone,
  onCustomerSelected,
  selectedCustomer,
  setSelectedCustomer,
  nameLabel = 'Customer Name',
  phoneLabel = 'Phone Number',
  required = true,
}) => {
  const { searchCustomers, findCustomerByPhone, findCustomerByName } = useCustomerLookup();

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [matchedPhoneCustomer, setMatchedPhoneCustomer] = useState<KnownCustomerSummary | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Suggestions based on active name input
  const suggestions = customerName.trim() ? searchCustomers(customerName, 5) : [];

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // When phone changes, check if it matches an existing customer
  useEffect(() => {
    if (!selectedCustomer && customerPhone.trim().length >= 4) {
      const match = findCustomerByPhone(customerPhone);
      if (match && match.name.toLowerCase() !== customerName.toLowerCase()) {
        setMatchedPhoneCustomer(match);
      } else {
        setMatchedPhoneCustomer(null);
      }
    } else {
      setMatchedPhoneCustomer(null);
    }
  }, [customerPhone, customerName, selectedCustomer, findCustomerByPhone]);

  const handleSelect = (cust: KnownCustomerSummary) => {
    setCustomerName(cust.name);
    setCustomerPhone(cust.phone);
    if (setSelectedCustomer) {
      setSelectedCustomer(cust);
    }
    if (onCustomerSelected) {
      onCustomerSelected(cust);
    }
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
    setMatchedPhoneCustomer(null);
  };

  const handleClear = () => {
    setCustomerName('');
    setCustomerPhone('');
    if (setSelectedCustomer) {
      setSelectedCustomer(null);
    }
    setMatchedPhoneCustomer(null);
    setIsDropdownOpen(false);
    setTimeout(() => {
      nameInputRef.current?.focus();
    }, 50);
  };

  // Keyboard navigation inside dropdown
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen || suggestions.length === 0) {
      if (e.key === 'ArrowDown' && suggestions.length > 0) {
        setIsDropdownOpen(true);
        setHighlightedIndex(0);
        e.preventDefault();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      if (highlightedIndex >= 0 && highlightedIndex < suggestions.length) {
        e.preventDefault();
        handleSelect(suggestions[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false);
      setHighlightedIndex(-1);
    }
  };

  // On blur, if an exact name match exists and phone is empty, auto-fill it
  const handleNameBlur = () => {
    setTimeout(() => {
      if (!selectedCustomer && customerName.trim() && !customerPhone.trim()) {
        const exactMatch = findCustomerByName(customerName.trim());
        if (exactMatch) {
          handleSelect(exactMatch);
        }
      }
    }, 200);
  };

  const getTierColor = (tier: string) => {
    switch (tier?.toLowerCase()) {
      case 'platinum':
        return 'bg-[#D5E8FB] text-[#0052CC] border-[#006EF5]/30';
      case 'gold':
        return 'bg-[#FFF8E6] text-[#875200] border-[#FFA500]/40';
      case 'silver':
        return 'bg-[#F3F3F7] text-[#15191E] border-[#B9BBC6]';
      case 'standard':
        return 'bg-[#F3F3F7] text-[#60646C] border-[#B9BBC6]';
      default:
        return 'bg-[#FFF4ED] text-[#C44200] border-[#FF5900]/30';
    }
  };

  return (
    <div ref={containerRef} className="space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Customer Name Input with Live Auto-Suggest */}
        <div className="relative">
          <div className="flex items-center justify-between gap-2 mb-1 min-h-[28px]">
            <label htmlFor="suggest-customer-name" className="font-medium text-xs text-[#15191E] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#C44200]" aria-hidden="true" /> {nameLabel} {required && '*'}
            </label>
            {selectedCustomer && (
              <button
                type="button"
                onClick={handleClear}
                className="min-h-[44px] -my-2 px-2 text-[12px] font-medium text-[#0052CC] hover:underline flex items-center gap-1 shrink-0"
              >
                Clear / Change
              </button>
            )}
          </div>

          <div className="relative">
            <input
              id="suggest-customer-name"
              ref={nameInputRef}
              type="text"
              required={required}
              autoComplete="off"
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                if (selectedCustomer && selectedCustomer.name !== e.target.value) {
                  if (setSelectedCustomer) setSelectedCustomer(null);
                }
                setIsDropdownOpen(true);
                setHighlightedIndex(-1);
              }}
              onFocus={() => {
                if (suggestions.length > 0) setIsDropdownOpen(true);
              }}
              onBlur={handleNameBlur}
              onKeyDown={handleKeyDown}
              placeholder="Start typing name (e.g. Kushal, Rohit)..."
              className={`w-full min-h-[44px] px-3 pr-9 rounded-[8px] bg-[#FFFFFF] border text-[16px] md:text-sm text-[#15191E] placeholder-[#60646C] focus:outline-none focus:border-[#FF5900] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.22)] transition-all ${
                selectedCustomer
                  ? 'border-[#0D9926] bg-[#D1F4D2]/25'
                  : 'border-[#B9BBC6]'
              }`}
            />

            {selectedCustomer && (
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#096B1A]" title="Existing customer profile verified">
                <CheckCircle2 className="w-5 h-5 fill-[#D1F4D2]" aria-hidden="true" />
              </span>
            )}

            {/* Autocomplete Dropdown Menu anchored reliably to input wrapper */}
            {isDropdownOpen && suggestions.length > 0 && (
              <div className="absolute top-full mt-1.5 left-0 right-0 z-[60] bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] shadow-tcn-overlay overflow-hidden divide-y divide-[#F3F3F7]">
                <div className="px-3 py-1.5 bg-[#F3F3F7] text-[12px] font-semibold text-[#60646C] flex items-center justify-between">
                  <span>Matches ({suggestions.length})</span>
                  <span className="font-normal">Tab / Enter</span>
                </div>

                <div className="max-h-[220px] overflow-y-auto">
                  {suggestions.map((cust, idx) => {
                    const isHighlighted = idx === highlightedIndex;
                    return (
                      <button
                        key={cust.id || `${cust.phone}_${idx}`}
                        type="button"
                        onMouseDown={(e) => {
                          // Prevent blur before selection
                          e.preventDefault();
                          handleSelect(cust);
                        }}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        className={`w-full min-h-[48px] px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isHighlighted ? 'bg-[#FFF4ED]' : '[@media(hover:hover)]:hover:bg-[#F3F3F7]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* Initials badge */}
                          <div className="w-8 h-8 rounded-full bg-[#FFF4ED] border border-[#FF5900]/25 text-[#C44200] text-[12px] font-bold flex items-center justify-center shrink-0">
                            {cust.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[13px] text-[#15191E] truncate flex items-center gap-1.5">
                              {cust.name}
                              {cust.isCrmMember && (
                                <span title="Registered CRM Member">
                                  <Sparkles className="w-3.5 h-3.5 text-[#C44200] shrink-0" aria-hidden="true" />
                                </span>
                              )}
                            </div>
                            <div className="text-[12px] text-[#60646C] font-mono tabular-nums flex items-center gap-1">
                              <Phone className="w-3 h-3 text-[#60646C]" aria-hidden="true" /> {cust.phone || 'No phone recorded'}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`inline-block text-[12px] px-1.5 py-0.5 rounded-[4px] font-semibold uppercase border ${getTierColor(
                              cust.tier
                            )}`}
                          >
                            {cust.tier}
                          </span>
                          <div className="text-[12px] text-[#60646C] mt-0.5 tabular-nums">
                            {cust.totalVisits} {cust.totalVisits === 1 ? 'visit' : 'visits'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Customer Phone Input */}
        <div>
          <label htmlFor="suggest-customer-phone" className="block font-medium text-xs text-[#15191E] mb-1 min-h-[28px] flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-[#C44200]" aria-hidden="true" /> {phoneLabel} {required && '*'}
          </label>
          <input
            id="suggest-customer-phone"
            type="tel"
            inputMode="tel"
            required={required}
            autoComplete="off"
            value={customerPhone}
            onChange={(e) => {
              setCustomerPhone(e.target.value);
            }}
            placeholder="Auto-filled from customer name..."
            className={`w-full min-h-[44px] px-3 rounded-[8px] bg-[#FFFFFF] border text-[16px] md:text-sm text-[#15191E] font-mono tabular-nums placeholder-[#60646C] focus:outline-none focus:border-[#FF5900] focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.22)] transition-all ${
              selectedCustomer
                ? 'border-[#0D9926] bg-[#D1F4D2]/25'
                : 'border-[#B9BBC6]'
            }`}
          />
        </div>
      </div>

      {/* Verified Returning Customer Status Pill */}
      {selectedCustomer && (
        <div className="bg-[#D1F4D2]/50 border border-[#0D9926]/30 rounded-[8px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#096B1A] shrink-0" aria-hidden="true" />
            <span className="font-semibold text-[#096B1A]">Customer:</span>
            <span className="font-semibold text-[#15191E]">{selectedCustomer.name}</span>
            <span className="text-[#60646C] font-mono tabular-nums">({selectedCustomer.phone})</span>
            <span
              className={`text-[12px] px-2 py-0.5 rounded-[6px] font-semibold uppercase border ${getTierColor(
                selectedCustomer.tier
              )}`}
            >
              {selectedCustomer.tier} · {selectedCustomer.totalVisits} visits
            </span>
          </div>

          <button
            type="button"
            onClick={handleClear}
            className="min-h-[44px] px-2.5 text-[12px] font-medium text-[#60646C] hover:text-[#CF1322] rounded-[6px] flex items-center gap-1 transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" /> Remove
          </button>
        </div>
      )}

      {/* Quick Prompt if Phone Matches an Existing Record */}
      {!selectedCustomer && matchedPhoneCustomer && (
        <div className="bg-[#FFF8E6] border border-[#FFA500]/40 rounded-[8px] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#875200] shrink-0" aria-hidden="true" />
            <span className="text-[#875200]">
              Returning customer:{' '}
              <strong className="text-[#15191E] font-semibold">{matchedPhoneCustomer.name}</strong> ({matchedPhoneCustomer.totalVisits} visits)
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleSelect(matchedPhoneCustomer)}
            className="min-h-[44px] px-3.5 bg-[#C44200] [@media(hover:hover)]:hover:bg-[#B84100] text-white rounded-[6px] text-[12px] font-semibold transition-colors flex items-center gap-1"
          >
            Auto-fill <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};
