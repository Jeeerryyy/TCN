/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React from 'react';
import { Search, X } from 'lucide-react';

interface SearchInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Search',
  ariaLabel,
  className = '',
}) => {
  return (
    <div className={`relative flex items-center min-h-[44px] ${className}`}>
      <Search className="absolute left-3 w-4 h-4 text-[#60646C] pointer-events-none" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#B9BBC6] focus:border-[#FF5900] rounded-[8px] pl-9 pr-11 text-[16px] md:text-[13px] text-[#15191E] placeholder-[#60646C] focus:outline-none focus:shadow-[0px_0px_0px_3px_rgba(255,89,0,0.22)] transition-colors duration-150"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#60646C] hover:text-[#15191E] rounded-[8px] [@media(hover:hover)]:hover:bg-[#15191E]/[0.08] transition-colors"
          title="Clear search"
          aria-label="Clear search input"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
