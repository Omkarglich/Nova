import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  headerExtra?: ReactNode;
  hideClose?: boolean;
}

const SIZES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
} as const;

export function Modal({ open, onClose, title, subtitle, children, size = 'md', headerExtra, hideClose }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-5" role="presentation">
      <button
        type="button"
        aria-label="Band karo"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/70 backdrop-blur-md animate-fade-in"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Dialog'}
        className={cn(
          'glass-strong relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-white/10 shadow-[0_32px_100px_-20px_rgba(0,0,0,0.9)] animate-scale-in sm:rounded-[28px]',
          SIZES[size],
        )}
      >
        {(title || !hideClose) && (
          <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] px-5 py-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
              {title && <h2 className="font-display text-lg font-bold tracking-tight text-cream sm:text-xl">{title}</h2>}
              {subtitle && <p className="mt-1 text-[13px] leading-relaxed text-muted">{subtitle}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {headerExtra}
              {!hideClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Band karo"
                  className="tap grid size-9 place-items-center rounded-full bg-white/[0.06] text-muted hover:bg-white/10 hover:text-cream"
                >
                  <X className="size-4.5" />
                </button>
              )}
            </div>
          </div>
        )}
        <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
