import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, BookOpen, Search, ShieldAlert } from 'lucide-react';
import { Logo } from './ui/Logo';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';
import { ModeSwitcher } from './ModeSwitcher';
import { cn } from '../lib/utils';

function getPageMeta(pathname: string, modeName?: string, modeKind?: string) {
  if (pathname === '/') {
    if (modeKind === 'secret') return { title: 'Secret', subtitle: 'Anonymous discussions — bina naam ke, secret mode mein' };
    return {
      title: 'Home',
      subtitle: modeName
        ? `${modeName} mode ka feed — ${
            modeKind === 'friends'
              ? 'aapke logon ke Posts aur Stories'
              : modeKind === 'campus'
                ? 'college, classmates aur campus activities'
                : modeKind === 'creator'
                  ? 'public creator content aur discovery'
                  : 'is pehchaan ke apne log, apna feed aur apni preferences'
          }`
        : 'Aapke logon ke Posts aur Stories, ek hi jagah',
    };
  }
  if (pathname.startsWith('/khoj')) return { title: 'Discover', subtitle: modeName ? `${modeName} mode ki identity se search — alag preferences, alag results` : 'New Profiles, Interests aur Posts dhoondo' };
  if (pathname.startsWith('/sanket')) return { title: 'Notifications', subtitle: modeName ? `Sirf ${modeName} mode ki notifications — doosre modes ki private info hidden` : 'Likes, Comments, Followers aur Privacy ke updates' };
  if (pathname.startsWith('/baat')) return { title: 'Chat', subtitle: modeName ? `${modeName} mode ki identity se private chats — doosre modes ki chats yahan nahi` : 'Private messages — sirf aapke aur unke beech' };
  if (pathname.startsWith('/circle/')) return { title: 'Circles', subtitle: 'Circle ke Posts, Chat aur members' };
  if (pathname.startsWith('/circle')) return { title: 'Circles', subtitle: 'Sirf apne logon ke liye private groups — Friends mode' };
  if (pathname.startsWith('/gumnaam/')) return { title: 'Anonymous', subtitle: 'Ek thread, ek naya Anonymous Name — Secret mode' };
  if (pathname.startsWith('/gumnaam')) return { title: 'Anonymous', subtitle: 'Bina naam ke discussions — sirf Secret mode mein' };
  if (pathname.startsWith('/nijta')) return { title: 'Privacy', subtitle: 'Aapka data, aapki marzi — har mode ki apni privacy' };
  if (pathname.startsWith('/moderation')) return { title: 'Moderation', subtitle: 'Report review queue — sirf moderators ke liye' };
  if (pathname.startsWith('/roop')) return { title: 'Profile', subtitle: 'Har mode ki apni Profile — bio, privacy aur settings' };
  return { title: 'NOVA', subtitle: 'Apni marzi se social' };
}

export function Topbar() {
  const { state, activeLayer, activeMode } = useApp();
  const { openGlossary } = useUi();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const meta = getPageMeta(pathname, activeMode?.name, activeMode?.kind);
  const unread =
    state?.notifications.filter(
      (notification) => !notification.read && (!notification.recipientLayerId || notification.recipientLayerId === activeLayer?.id),
    ).length ?? 0;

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
            title="Feature Guide — NOVA features, simple matlab"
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
