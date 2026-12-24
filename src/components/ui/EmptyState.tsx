import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
  className?: string;
  tone?: 'violet' | 'sky' | 'amber' | 'emerald' | 'pink';
}

const TONES = {
  violet: 'bg-primary/15 text-primary-soft',
  sky: 'bg-sky-400/15 text-sky-300',
  amber: 'bg-amber-400/15 text-amber-300',
  emerald: 'bg-emerald-400/15 text-emerald-300',
  pink: 'bg-pink-400/15 text-pink-300',
};

export function EmptyState({ icon, title, text, action, className, tone = 'violet' }: EmptyStateProps) {
  return (
    <div className={cn('surface-card flex flex-col items-center rounded-[26px] px-6 py-12 text-center', className)}>
      <div className={cn('grid size-14 place-items-center rounded-2xl', TONES[tone])}>{icon}</div>
      <h3 className="mt-4 font-display text-lg font-bold text-cream">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted pretty">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
