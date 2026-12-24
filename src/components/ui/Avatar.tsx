import { cn } from '../../lib/utils';

const SIZES = {
  xs: 'size-7 text-[10px]',
  sm: 'size-9 text-xs',
  md: 'size-11 text-sm',
  lg: 'size-14 text-base',
  xl: 'size-20 text-xl',
  '2xl': 'size-24 text-2xl',
} as const;

export type AvatarSize = keyof typeof SIZES;

interface AvatarProps {
  name: string;
  gradient: string;
  initials?: string;
  emoji?: string;
  size?: AvatarSize;
  online?: boolean;
  className?: string;
  ring?: boolean;
}

export function Avatar({ name, gradient, initials, emoji, size = 'md', online, className, ring }: AvatarProps) {
  const text = initials || name.trim().slice(0, 1).toUpperCase();
  return (
    <div className={cn('relative shrink-0', className)}>
      <div
        className={cn(
          'grid place-items-center rounded-full bg-gradient-to-br font-display font-bold text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]',
          gradient,
          SIZES[size],
          ring && 'ring-2 ring-ink',
        )}
        aria-label={name}
        title={name}
      >
        {emoji ? <span className="drop-shadow-sm">{emoji}</span> : <span className="drop-shadow-sm">{text}</span>}
      </div>
      {online && (
        <span
          className={cn(
            'absolute bottom-0 right-0 rounded-full border-[2.5px] border-ink bg-emerald-400',
            size === 'xs' ? 'size-2.5' : size === 'sm' || size === 'md' ? 'size-3' : 'size-4',
          )}
          aria-label="Active Now"
        />
      )}
    </div>
  );
}
