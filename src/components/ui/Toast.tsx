import { CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { cn } from '../../lib/utils';

export function ToastHost() {
  const { toast, dismissToast } = useApp();
  if (!toast) return null;
  const isSuccess = toast.tone === 'success';
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[120] flex justify-center px-4 sm:bottom-8">
      <div
        key={toast.id}
        role="status"
        aria-live="polite"
        className={cn(
          'pointer-events-auto flex max-w-[min(440px,calc(100vw-2rem))] items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-[0_20px_60px_-16px_rgba(0,0,0,0.9)] backdrop-blur-2xl animate-fade-up',
          isSuccess
            ? 'border-emerald-400/25 bg-[#11251f]/95 text-emerald-50'
            : toast.tone === 'info'
              ? 'border-sky-400/25 bg-[#101f2e]/95 text-sky-50'
              : 'border-white/12 bg-[#1d1d30]/95 text-cream',
        )}
      >
        {isSuccess ? (
          <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-emerald-300" />
        ) : (
          <Info className="mt-0.5 size-4.5 shrink-0 text-sky-300" />
        )}
        <span className="leading-snug">{toast.message}</span>
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Dismiss notification"
          className="-mr-1 ml-1 grid size-6 shrink-0 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
