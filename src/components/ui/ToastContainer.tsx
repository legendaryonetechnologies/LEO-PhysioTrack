import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useToastStore } from '../../store/useToastStore';
import { cn } from '../../utils/domainRules';

export function ToastContainer() {
  const { toasts, dismissToast } = useToastStore();
  if (toasts.length === 0) return null;

  return (
    <div className="no-print fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
      {toasts.map((t) => {
        const Icon =
          t.variant === 'success'
            ? CheckCircle2
            : t.variant === 'error'
            ? AlertCircle
            : t.variant === 'warning'
            ? AlertTriangle
            : Info;
        const styles =
          t.variant === 'success'
            ? 'border-emerald-200 bg-white text-emerald-900 dark:border-emerald-900 dark:bg-slate-900 dark:text-emerald-200'
            : t.variant === 'error'
            ? 'border-rose-200 bg-white text-rose-900 dark:border-rose-900 dark:bg-slate-900 dark:text-rose-200'
            : t.variant === 'warning'
            ? 'border-amber-200 bg-white text-amber-900 dark:border-amber-900 dark:bg-slate-900 dark:text-amber-200'
            : 'border-brand-200 bg-white text-brand-900 dark:border-brand-900 dark:bg-slate-900 dark:text-brand-200';
        return (
          <div
            key={t.id}
            role="status"
            className={cn(
              'flex items-start gap-2.5 rounded-xl border p-3 shadow-lg animate-fade-in',
              styles
            )}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold">{t.title}</div>
              {t.description && (
                <div className="mt-0.5 text-[11px] opacity-80">{t.description}</div>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 opacity-60 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
