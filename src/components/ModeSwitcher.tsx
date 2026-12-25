import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Settings2 } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { MODE_KIND_META, accentGradient, modeAccent } from '../lib/brand';
import { cn } from '../lib/utils';
import { ModeManager } from './ModeManager';

interface ModeSwitcherProps {
  variant?: 'sidebar' | 'topbar' | 'profile';
  className?: string;
}

export function ModeSwitcher({ variant = 'topbar', className }: ModeSwitcherProps) {
  const { state, activeLayer, activeMode, switchMode } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [busyModeId, setBusyModeId] = useState<string | null>(null);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const toggleOpen = useCallback(() => {
    setOpen((wasOpen) => {
      if (wasOpen) return false;
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        const width = variant === 'topbar' ? 288 : Math.max(rect.width, 264);
        const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
        const top = Math.min(rect.bottom + 8, window.innerHeight - 180);
        setMenuStyle({ position: 'fixed', top, left, width, zIndex: 80, maxHeight: `calc(100vh - ${top + 16}px)`, overflowY: 'auto' });
      }
      return true;
    });
  }, [variant]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (!containerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onViewportChange = () => setOpen(false);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open]);

  if (!state || !activeLayer) return null;

  const modes = state.lifeModes ?? [];
  const modeName = activeMode?.name ?? 'Mode';
  const modeIcon = activeMode?.icon ?? activeLayer.emoji ?? '🌙';
  const modeAccentKey = activeMode?.accent ?? 'violet';
  const modeKindLabel = activeMode ? (MODE_KIND_META[activeMode.kind]?.label ?? 'Custom') : 'Mode';
  const meta = modeAccent(modeAccentKey);
  const selectable = modes.filter((mode) => !mode.deactivated || mode.layerId === state.activeLayerId);

  const handleSwitch = async (modeId: string, layerId: string) => {
    if (layerId === state.activeLayerId) {
      setOpen(false);
      return;
    }
    setBusyModeId(modeId);
    const result = await switchMode(modeId);
    setBusyModeId(null);
    if (result.ok) {
      setOpen(false);
      if (location.pathname !== '/') navigate('/');
    }
  };

  const trigger =
    variant === 'sidebar' ? (
      <button
        type="button"
        onClick={toggleOpen}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Active mode: ${modeName}. Mode switch karo`}
        className={cn(
          'tap group flex w-full items-center gap-2.5 rounded-2xl border bg-white/[0.03] px-2.5 py-2 text-left transition hover:bg-white/[0.06]',
          meta.border,
          className,
        )}
      >
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-base shadow-lg', accentGradient(modeAccentKey), meta.glow)}>
          {modeIcon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted/70">Active mode</span>
          <span className="block truncate text-[13px] font-extrabold leading-tight text-cream">{modeName}</span>
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted transition', open && 'rotate-180 text-cream')} />
      </button>
    ) : variant === 'profile' ? (
      <button
        type="button"
        onClick={toggleOpen}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Active mode: ${modeName}. Mode switch karo`}
        className={cn(
          'tap inline-flex items-center gap-2 rounded-2xl border bg-white/[0.04] px-3 py-2 text-left transition hover:bg-white/[0.07]',
          meta.border,
          className,
        )}
      >
        <span className={cn('grid size-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-base', accentGradient(modeAccentKey), meta.glow)}>
          {modeIcon}
        </span>
        <span className="min-w-0">
          <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-muted/70">Active mode</span>
          <span className="block max-w-[130px] truncate text-[13px] font-extrabold leading-tight text-cream">{modeName}</span>
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted transition', open && 'rotate-180 text-cream')} />
      </button>
    ) : (
      <button
        type="button"
        onClick={toggleOpen}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Active mode: ${modeName}. Mode switch karo`}
        title={`${modeKindLabel} mode — switch karne ke liye click karo`}
        className={cn(
          'tap inline-flex h-10 items-center gap-1.5 rounded-2xl border bg-white/[0.035] px-2 text-muted transition hover:text-cream sm:gap-2 sm:px-2.5',
          meta.border,
          className,
        )}
      >
        <span className={cn('grid size-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-sm', accentGradient(modeAccentKey))}>
          {modeIcon}
        </span>
        <span className="hidden max-w-[96px] truncate text-xs font-extrabold text-cream sm:inline">{modeName}</span>
        <ChevronDown className={cn('size-3.5 shrink-0 transition', open && 'rotate-180 text-cream')} />
      </button>
    );

  return (
    <div ref={containerRef} className={cn('relative', variant === 'sidebar' && 'w-full', className && variant !== 'sidebar' ? '' : '')}>
      {trigger}

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Life Modes"
            style={menuStyle}
            className="mode-pop thin-scrollbar rounded-2xl border border-white/[0.09] bg-[#141421]/98 p-1.5 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
          >
          <p className="px-2.5 pb-1 pt-1.5 text-[9.5px] font-bold uppercase tracking-[0.18em] text-muted/65">Apna mode chuno</p>
          <div className="space-y-0.5">
            {selectable.map((mode) => {
              const isActive = mode.layerId === state.activeLayerId;
              const layer = state.layers.find((item) => item.id === mode.layerId);
              const modeMeta = modeAccent(mode.accent);
              const kind = MODE_KIND_META[mode.kind] ?? MODE_KIND_META.custom;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  disabled={busyModeId === mode.id}
                  onClick={() => void handleSwitch(mode.id, mode.layerId)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition disabled:opacity-60',
                    isActive ? cn('bg-white/[0.06]', modeMeta.soft) : 'hover:bg-white/[0.045]',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-sm',
                      accentGradient(mode.accent),
                      modeMeta.glow,
                    )}
                  >
                    {mode.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[12.5px] font-extrabold text-cream">{mode.name}</span>
                      {mode.kind !== 'custom' && (
                        <span className="rounded-full bg-white/[0.06] px-1.5 py-px text-[8.5px] font-bold uppercase tracking-wide text-muted">
                          {kind.label}
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-[10.5px] font-medium text-muted">
                      {layer ? `${layer.name} · ${layer.handle}` : mode.description}
                    </span>
                  </span>
                  {isActive && (
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-1 border-t border-white/[0.06] p-1 pt-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                setManagerOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left text-[12px] font-bold text-muted transition hover:bg-white/[0.05] hover:text-cream"
            >
              <span className="grid size-8 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03]">
                <Settings2 className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block">Manage Life Modes</span>
                <span className="block text-[10px] font-medium text-muted/70">Naya banao, edit karo ya preferences badlo</span>
              </span>
            </button>
          </div>
          </div>,
          document.body,
        )}

      <ModeManager open={managerOpen} onClose={() => setManagerOpen(false)} />
    </div>
  );
}
