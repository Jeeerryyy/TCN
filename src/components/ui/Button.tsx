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
  // Brex high-contrast minimalist interactive styling with eased transitions & touch feedback
  const baseStyles = 'inline-flex items-center justify-center max-w-full min-w-0 whitespace-nowrap font-normal select-none transition-[background-color,color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:opacity-50 disabled:bg-[#B9BBC6] disabled:text-[#60646C] disabled:active:scale-100 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5900] focus-visible:ring-offset-2 focus-visible:ring-offset-white';

  const sizeStyles = {
    sm: 'h-[44px] min-h-[44px] text-[12px] px-3.5 gap-1.5 rounded-[6px]',
    md: 'h-[44px] min-h-[44px] text-[13px] px-4 gap-2 rounded-[8px]',
    lg: 'h-[48px] min-h-[48px] text-[14px] px-6 gap-2.5 rounded-[8px]',
  };

  const variantStyles = {
    // Primary Action Orange (#FF5900) with tinted orange elevation
    primary: 'bg-[#FF5900] [@media(hover:hover)]:hover:bg-[#E64E00] active:bg-[#CC4400] text-white border border-[#42578A]/15 shadow-[0px_4px_12px_rgba(255,89,0,0.22)] font-normal',
    // Secondary Transparent with #15191E stroke
    secondary: 'bg-transparent [@media(hover:hover)]:hover:bg-[#15191E]/[0.08] active:bg-[#15191E]/[0.15] text-[#15191E] border border-[#15191E] rounded-[6px]',
    // Accent Action Gold / Orange
    gold: 'bg-[#FF5900] [@media(hover:hover)]:hover:bg-[#E64E00] active:bg-[#CC4400] text-white border border-[#42578A]/15 shadow-[0px_4px_12px_rgba(255,89,0,0.22)] font-medium',
    // Destructive Bright Orange / Red (#FF3D00)
    danger: 'bg-[#FF3D00] [@media(hover:hover)]:hover:bg-[#E63500] active:bg-[#CC2F00] text-white shadow-[0px_4px_12px_rgba(255,61,0,0.20)] font-normal rounded-[8px]',
    // Ghost Button (links)
    ghost: 'bg-transparent [@media(hover:hover)]:hover:text-[#006EF5] [@media(hover:hover)]:hover:underline text-[#15191E] px-2',
    // Standard Outline
    outline: 'bg-transparent border border-[#B9BBC6] text-[#15191E] [@media(hover:hover)]:hover:bg-[#15191E]/[0.08] rounded-[6px]',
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
