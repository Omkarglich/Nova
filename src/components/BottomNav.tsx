import { NavLink, useLocation } from 'react-router-dom';
import { Compass, Home, MessageCircle, Plus, UserRound, Zap } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';
import { unreadBlinkCount } from '../lib/blinks';
import { cn } from '../lib/utils';

export function BottomNav() {
  const { state, activeMode } = useApp();
  const { openComposer } = useUi();
  const { pathname } = useLocation();
  if (!state) return null;
  const unread = state.conversations.reduce((total, conversation) => total + conversation.unread, 0);
  const unreadBlinks = activeMode?.kind === 'friends' ? unreadBlinkCount(state) : 0;
  const baatActive = pathname === '/baat' || pathname.startsWith('/baat/');
  const blinkActive = pathname === '/blink' || pathname.startsWith('/blink/');
  const roopActive = pathname === '/roop' || pathname.startsWith('/roop/');

  const itemClass = (active: boolean) =>
    cn('flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[10px] font-bold transition', active ? 'text-cream' : 'text-muted');

  return (
    <nav
      className="glass-strong safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] lg:hidden"
      aria-label="Mobile navigation"
    >
      <div className="mx-auto flex h-[64px] max-w-md items-stretch px-2">
        <NavLink to="/" end className={({ isActive }) => itemClass(isActive)}>
          {({ isActive }) => (
            <>
              <span className={cn('grid h-7 w-11 place-items-center rounded-full transition', isActive && 'bg-primary/20 text-primary-soft')}>
                <Home className="size-[19px]" />
              </span>
              Home
            </>
          )}
        </NavLink>
        <NavLink to="/khoj" className={({ isActive }) => itemClass(isActive)}>
          {({ isActive }) => (
            <>
              <span className={cn('grid h-7 w-11 place-items-center rounded-full transition', isActive && 'bg-sky-400/15 text-sky-300')}>
                <Compass className="size-[19px]" />
              </span>
              Discover
            </>
          )}
        </NavLink>

        <div className="flex flex-1 items-center justify-center">
          <button
            type="button"
            onClick={() => openComposer()}
            aria-label="Create a new Post or Story"
            className="tap -mt-6 grid size-14 place-items-center rounded-[20px] bg-gradient-to-br from-primary via-fuchsia-500 to-sky-400 text-white shadow-[0_14px_34px_-10px_rgba(139,92,246,0.95)] ring-4 ring-[#0f0f19]"
          >
            <Plus className="size-6" strokeWidth={2.6} />
          </button>
        </div>

        <NavLink to="/blink" className={() => itemClass(blinkActive)}>
          <span className={cn('relative grid h-7 w-11 place-items-center rounded-full transition', blinkActive && 'bg-violet-500/15 text-violet-300')}>
            <Zap className="size-[19px]" />
            {unreadBlinks > 0 && (
              <span className="absolute right-0.5 top-0 grid min-w-4 place-items-center rounded-full bg-pink px-1 text-[8px] font-extrabold leading-4 text-[#2b0b1d]">
                {unreadBlinks > 9 ? '9+' : unreadBlinks}
              </span>
            )}
          </span>
          Blinks
        </NavLink>

        <NavLink to="/baat" className={() => itemClass(baatActive)}>
          <span className={cn('relative grid h-7 w-11 place-items-center rounded-full transition', baatActive && 'bg-sky-400/15 text-sky-300')}>
            <MessageCircle className="size-[19px]" />
            {unread > 0 && (
              <span className="absolute right-0.5 top-0 grid min-w-4 place-items-center rounded-full bg-pink px-1 text-[8px] font-extrabold leading-4 text-[#2b0b1d]">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </span>
          Chat
        </NavLink>
        <NavLink to="/roop" className={() => itemClass(roopActive)}>
          <span className={cn('grid h-7 w-11 place-items-center rounded-full transition', roopActive && 'bg-primary/20 text-primary-soft')}>
            <UserRound className="size-[19px]" />
          </span>
          Profile
        </NavLink>
      </div>
    </nav>
  );
}
