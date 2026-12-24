import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, BookOpen, Search } from 'lucide-react';
import { Logo } from './ui/Logo';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';

function getPageMeta(pathname: string) {
  if (pathname === '/') return { title: 'Home', subtitle: 'Aapke logon ke Posts aur Stories, ek hi jagah' };
  if (pathname.startsWith('/khoj')) return { title: 'Discover', subtitle: 'New Profiles, Interests aur Posts dhoondo' };
  if (pathname.startsWith('/sanket')) return { title: 'Notifications', subtitle: 'Likes, Comments, Followers aur Privacy ke updates' };
  if (pathname.startsWith('/baat')) return { title: 'Chat', subtitle: 'Private messages — sirf aapke aur unke beech' };
  if (pathname.startsWith('/circle/')) return { title: 'Circles', subtitle: 'Circle ke Posts, Chat aur members' };
  if (pathname.startsWith('/circle')) return { title: 'Circles', subtitle: 'Sirf apne logon ke liye private groups' };
  if (pathname.startsWith('/gumnaam/')) return { title: 'Anonymous', subtitle: 'Ek thread, ek naya Anonymous Name' };
  if (pathname.startsWith('/gumnaam')) return { title: 'Anonymous', subtitle: 'Bina naam ke discussions — apni pehchaan chhupa ke' };
  if (pathname.startsWith('/nijta')) return { title: 'Privacy', subtitle: 'Aapka data, aapki marzi — sab control yahan hai' };
  if (pathname.startsWith('/roop')) return { title: 'Profile', subtitle: 'Aapka ek Profile — bio, privacy aur settings' };
  return { title: 'NOVA', subtitle: 'Apni marzi se social' };
}

export function Topbar() {
  const { state } = useApp();
  const { openGlossary } = useUi();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const meta = getPageMeta(pathname);
  const unread = state?.notifications.filter((notification) => !notification.read).length ?? 0;

  return (
    <header className="glass sticky top-0 z-30 border-b border-white/[0.06]">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-3 px-3 sm:px-5 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/" className="shrink-0 lg:hidden" aria-label="NOVA Home">
            <Logo compact />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate font-display text-[17px] font-extrabold tracking-tight text-cream sm:text-[22px]">{meta.title}</h1>
            <p className="hidden truncate text-[11.5px] font-medium text-muted sm:block">{meta.subtitle}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
            title="Feature Guide — NOVA features, simple matlab"
            className="tap hidden h-10 items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-3 text-xs font-semibold text-muted hover:border-primary/35 hover:text-cream sm:inline-flex"
          >
            <BookOpen className="size-4" />
            <span className="hidden xl:inline">Feature Guide</span>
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
