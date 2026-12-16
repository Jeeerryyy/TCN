/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'emerald' | 'amber' | 'rose' | 'blue' | 'purple' | 'slate' | 'gold';
  size?: 'sm' | 'md';
  dot?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'slate',
  size = 'md',
  dot = false,
  className,
}) => {
  // Brex semantic badges: 6px radius, bold 600 weight, WCAG AA contrast (>= 4.5:1) & >=12px readability
  const variantStyles = {
    emerald: 'bg-[#D1F4D2] text-[#096B1A] border border-[#0D9926]/25',
    amber: 'bg-[#FFF8E6] text-[#875200] border border-[#FFA500]/40',
    rose: 'bg-[#FFF1F0] text-[#CF1322] border border-[#CF1322]/25',
    blue: 'bg-[#D5E8FB] text-[#0052CC] border border-[#006EF5]/25',
    purple: 'bg-[#E6E2FF] text-[#3C16D5] border border-[#3C16D5]/25',
    slate: 'bg-[#F3F3F7] text-[#60646C] border border-[#B9BBC6]',
    gold: 'bg-[#FFF4ED] text-[#C44200] border border-[#FF5900]/30',
  };

  const dotColors = {
    emerald: 'bg-[#0D9926]',
    amber: 'bg-[#FFA500]',
    rose: 'bg-[#CF1322]',
    blue: 'bg-[#006EF5]',
    purple: 'bg-[#3C16D5]',
    slate: 'bg-[#60646C]',
    gold: 'bg-[#FF5900]',
  };

  const sizeStyles = {
    sm: 'text-[12px] px-2 py-0.5 rounded-[6px] font-semibold leading-tight',
    md: 'text-[12px] px-2.5 py-1 rounded-[6px] font-semibold leading-tight',
  };

  return (
    <span
      className={twMerge(
        clsx(
          'inline-flex items-center gap-1.5 whitespace-nowrap',
          variantStyles[variant],
          sizeStyles[size],
          className
        )
      )}
    >
      {dot && <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', dotColors[variant])} aria-hidden="true" />}
      {children}
    </span>
  );
};
