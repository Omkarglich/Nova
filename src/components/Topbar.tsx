import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, BookOpen, Search, ShieldAlert, Zap } from 'lucide-react';
import { Logo } from './ui/Logo';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';
import { ModeSwitcher } from './ModeSwitcher';
import { unreadBlinkCount } from '../lib/blinks';
import { cn } from '../lib/utils';

function getPageTitle(pathname: string, modeKind?: string) {
  if (pathname === '/') return modeKind === 'secret' ? 'Secret' : 'Home';
  if (pathname.startsWith('/khoj')) return 'Discover';
  if (pathname.startsWith('/sanket')) return 'Notifications';
  if (pathname.startsWith('/baat')) return 'Chat';
  if (pathname.startsWith('/blink')) return 'Blinks';
  if (pathname.startsWith('/circle')) return 'Circles';
  if (pathname.startsWith('/gumnaam')) return 'Anonymous';
  if (pathname.startsWith('/nijta')) return 'Privacy';
  if (pathname.startsWith('/moderation')) return 'Moderation';
  if (pathname.startsWith('/roop')) return 'Profile';
  return 'NOVA';
}

export function Topbar() {
  const { state, activeLayer, activeMode } = useApp();
  const { openGlossary } = useUi();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const title = getPageTitle(pathname, activeMode?.kind);
  const unread =
    state?.notifications.filter(
      (notification) => !notification.read && (!notification.recipientLayerId || notification.recipientLayerId === activeLayer?.id),
    ).length ?? 0;
  const unreadBlinks = state && activeMode?.kind === 'friends' ? unreadBlinkCount(state) : 0;

  return (
    <header className="glass sticky top-0 z-30 border-b border-white/[0.06]">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-3 px-3 sm:px-5 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/" className="shrink-0 lg:hidden" aria-label="NOVA Home">
            <Logo compact />
          </Link>
          <h1 className="min-w-0 truncate font-display text-[18px] font-extrabold tracking-tight text-cream sm:text-[22px]">{title}</h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ModeSwitcher variant="topbar" />
          <button
            type="button"
            onClick={() => navigate('/khoj')}
            aria-label="Open Discover"
            className="tap grid size-10 place-items-center rounded-2xl border border-white/[0.07] bg-white/[0.035] text-muted hover:border-sky-400/30 hover:text-sky-200 sm:hidden"
          >
            <Search className="size-[18px]" />
          </button>
          <button
            type="button"
            onClick={openGlossary}
            aria-label="Open feature guide"
            title="Feature Guide — NOVA features, in simple words"
            className="tap hidden h-10 items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-3 text-xs font-semibold text-muted hover:border-primary/35 hover:text-cream sm:inline-flex"
          >
            <BookOpen className="size-4" />
            <span className="hidden xl:inline">Feature Guide</span>
          </button>
          {state?.account.isModerator && (
            <button
              type="button"
              onClick={() => navigate('/moderation')}
              aria-label="Open moderation queue"
              title="Moderation queue"
              className={cn(
                'tap grid size-10 place-items-center rounded-2xl border transition',
                pathname.startsWith('/moderation')
                  ? 'border-amber-400/35 bg-amber-400/10 text-amber-200'
                  : 'border-white/[0.07] bg-white/[0.035] text-muted hover:border-amber-400/35 hover:text-amber-200',
              )}
            >
              <ShieldAlert className="size-[18px]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/blink')}
            aria-label={`Open Blinks — ${unreadBlinks} new`}
            title="Blinks"
            className={cn(
              'tap relative grid size-10 place-items-center rounded-2xl border transition',
              pathname.startsWith('/blink')
                ? 'border-violet-400/40 bg-violet-500/15 text-violet-200'
                : 'border-white/[0.07] bg-white/[0.035] text-muted hover:border-violet-400/35 hover:text-violet-200',
            )}
          >
            <Zap className="size-[18px]" />
            {unreadBlinks > 0 && (
              <span className="absolute -right-1 -top-1 grid min-w-4.5 place-items-center rounded-full border-2 border-ink bg-pink px-1 text-[9px] font-extrabold leading-4 text-[#2b0b1d]">
                {unreadBlinks > 9 ? '9+' : unreadBlinks}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => navigate('/sanket')}
            aria-label={`Open notifications — ${unread} unread`}
            title="Notifications"
            className="tap relative grid size-10 place-items-center rounded-2xl border border-white/[0.07] bg-white/[0.035] text-muted hover:border-amber-400/35 hover:text-amber-200"
          >
            <Bell className="size-[18px]" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 grid min-w-4.5 place-items-center rounded-full border-2 border-ink bg-pink px-1 text-[9px] font-extrabold leading-4 text-[#2b0b1d]">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
