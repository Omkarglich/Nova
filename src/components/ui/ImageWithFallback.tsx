import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '../../lib/utils';

interface ImageWithFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackGradient?: string;
  eager?: boolean;
  onClick?: () => void;
}

export function ImageWithFallback({
  src,
  alt,
  className,
  fallbackGradient = 'from-violet-600 via-fuchsia-600 to-sky-500',
  eager,
  onClick,
}: ImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={cn(
          'relative flex items-center justify-center overflow-hidden bg-gradient-to-br text-white/90',
          fallbackGradient,
          className,
        )}
        role="img"
        aria-label={alt}
        onClick={onClick}
      >
        <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_20%_20%,white,transparent_35%),radial-gradient(circle_at_80%_70%,white,transparent_30%)]" />
        <div className="relative flex flex-col items-center gap-2 px-6 text-center">
          <Sparkles className="size-8 drop-shadow" />
          <span className="max-w-[280px] font-display text-sm font-semibold leading-snug drop-shadow line-clamp-2">{alt}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('relative overflow-hidden bg-gradient-to-br', fallbackGradient, className)} onClick={onClick}>
      {!loaded && <div className="absolute inset-0 shimmer" aria-hidden="true" />}
      <img
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={cn(
          'size-full object-cover transition-opacity duration-500',
          loaded ? 'opacity-100' : 'opacity-0',
        )}
      />
    </div>
  );
}
