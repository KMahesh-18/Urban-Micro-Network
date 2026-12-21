import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[1200] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0 no-print">
      {toasts.map((toast) => {
        const meta = {
          success: {
            icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />,
            cls: 'border-emerald-200 bg-white dark:border-emerald-800 dark:bg-slate-900',
          },
          error: {
            icon: <XCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />,
            cls: 'border-red-200 bg-white dark:border-red-800 dark:bg-slate-900',
          },
          warning: {
            icon: <AlertTriangle className="h-4 w-4 text-orange-600 dark:text-orange-400 shrink-0" />,
            cls: 'border-orange-200 bg-white dark:border-orange-800 dark:bg-slate-900',
          },
          info: {
            icon: <Info className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />,
            cls: 'border-teal-200 bg-white dark:border-teal-800 dark:bg-slate-900',
          },
        }[toast.type];

        return (
          <div
            key={toast.id}
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 shadow-lg ${meta.cls}`}
          >
            {meta.icon}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{toast.title}</p>
              {toast.message && (
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{toast.message}</p>
              )}
            </div>
            <button
              onClick={() => dismissToast(toast.id)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
