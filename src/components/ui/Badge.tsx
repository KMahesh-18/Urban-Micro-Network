import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'teal' | 'navy' | 'success' | 'warning' | 'danger' | 'neutral';
  className?: string;
}

const VARIANTS: Record<NonNullable<BadgeProps['variant']>, string> = {
  default: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  teal: 'bg-[#f0f6fc] text-[#1d3f63] border-[#bed6ee] dark:bg-slate-800 dark:text-sky-200 dark:border-slate-600',
  navy: 'bg-[#f4f7fb] text-[#1e334a] border-[#cbd8e6] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  warning: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  danger: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
  neutral: 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'default', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${VARIANTS[variant]} ${className}`}
  >
    {children}
  </span>
);
