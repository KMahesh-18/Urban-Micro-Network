import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  accent?: 'navy' | 'teal' | 'green' | 'orange' | 'red' | 'slate';
}

const ACCENTS: Record<NonNullable<StatCardProps['accent']>, string> = {
  navy: 'bg-[#f4f7fb] text-[#1e334a] dark:bg-slate-800 dark:text-slate-200',
  teal: 'bg-[#f0f6fc] text-[#2c5e92] dark:bg-slate-800 dark:text-sky-300',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  orange: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  red: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  icon,
  accent = 'teal',
}) => (
  <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
    <div className="flex items-start justify-between gap-2.5">
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate">{label}</p>
        <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
          {value}
        </p>
        {subtext && (
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">{subtext}</p>
        )}
      </div>
      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${ACCENTS[accent]}`}>
        {icon}
      </div>
    </div>
  </div>
);
