import { useId } from 'react';
import { cn } from '../../lib/utils';

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-[14px] bg-gradient-to-br from-violet-500 via-fuchsia-500 to-sky-400 shadow-[0_8px_28px_-8px_rgba(139,92,246,0.9)]">
        <svg viewBox="0 0 40 40" className="size-10" aria-hidden="true">
          <defs>
            <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.72" />
            </linearGradient>
          </defs>
          <path
            d="M11.5 29V11.5l17 17V11"
            fill="none"
            stroke={`url(#${id}-shine)`}
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="29.5" cy="10.5" r="2.4" fill="#FDE68A" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <span className="font-display text-[22px] font-extrabold tracking-[-0.04em] text-cream">
            NOVA<span className="text-pink">.</span>
          </span>
          <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.24em] text-muted/70">On your own terms</span>
        </div>
      )}
    </div>
  );
}
