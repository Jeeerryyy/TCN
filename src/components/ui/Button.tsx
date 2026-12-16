/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'gold' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className,
  variant = 'primary',
  size = 'md',
  icon,
  disabled,
  ...props
}) => {
  // Brex high-contrast interactive styling with WCAG AA contrast & tactile feedback
  const baseStyles = 'inline-flex items-center justify-center max-w-full min-w-0 whitespace-nowrap font-medium select-none transition-[background-color,color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:opacity-60 disabled:bg-[#F3F3F7] disabled:text-[#60646C] disabled:border-[#B9BBC6] disabled:shadow-none disabled:active:scale-100 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5900] focus-visible:ring-offset-2 focus-visible:ring-offset-white';

  const sizeStyles = {
    sm: 'h-[44px] min-h-[44px] text-[13px] px-3.5 gap-1.5 rounded-[6px]',
    md: 'h-[44px] min-h-[44px] text-[13px] px-4 gap-2 rounded-[8px]',
    lg: 'h-[48px] min-h-[48px] text-[14px] px-6 gap-2.5 rounded-[8px]',
  };

  const variantStyles = {
    // Primary CTA darkened Action Orange step (#C44200 -> #FFFFFF ink = 5.09:1 WCAG AA)
    primary: 'bg-[#C44200] [@media(hover:hover)]:hover:bg-[#B84100] active:bg-[#9E3400] text-white border border-[#9E3400]/25 shadow-tcn-accent font-semibold',
    // Secondary Transparent with #15191E stroke
    secondary: 'bg-[#FFFFFF] [@media(hover:hover)]:hover:bg-[#15191E]/[0.06] active:bg-[#15191E]/[0.12] text-[#15191E] border border-[#15191E] rounded-[8px]',
    // Accent CTA Highlight
    gold: 'bg-[#C44200] [@media(hover:hover)]:hover:bg-[#B84100] active:bg-[#9E3400] text-white border border-[#9E3400]/25 shadow-tcn-accent font-semibold',
    // Destructive High-Contrast Alert Red (#CF1322 -> #FFFFFF ink = 5.57:1 WCAG AA)
    danger: 'bg-[#CF1322] [@media(hover:hover)]:hover:bg-[#A8071A] active:bg-[#820014] text-white shadow-[0px_4px_12px_rgba(207,19,34,0.20)] font-semibold rounded-[8px]',
    // Ghost Button (links)
    ghost: 'bg-transparent [@media(hover:hover)]:hover:text-[#C44200] [@media(hover:hover)]:hover:underline text-[#15191E] px-2',
    // Standard Outline
    outline: 'bg-[#FFFFFF] border border-[#B9BBC6] text-[#15191E] [@media(hover:hover)]:hover:bg-[#15191E]/[0.06] rounded-[8px]',
  };

  return (
    <button
      className={twMerge(clsx(baseStyles, sizeStyles[size], variantStyles[variant], className))}
      disabled={disabled}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      {children}
    </button>
  );
};
