import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Compass,
  EyeOff,
  Home,
  LockKeyhole,
  LogOut,
  MessageCircle,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserRound,
  Zap,
} from 'lucide-react';
import { Logo } from './ui/Logo';
import { Avatar } from './ui/Avatar';
import { ModeSwitcher } from './ModeSwitcher';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';
import { unreadBlinkCount } from '../lib/blinks';
import { calculatePrivacyScore, cn, privacyLabel } from '../lib/utils';

interface NavItemProps {
  to: string;
  icon: typeof Home;
  label: string;
  hint: string;
  badge?: number;
  end?: boolean;
  accent?: 'violet' | 'sky' | 'pink' | 'emerald' | 'amber';
}

const ACCENTS: Record<NonNullable<NavItemProps['accent']>, string> = {
  violet: 'text-violet-300 bg-violet-500/15',
  sky: 'text-sky-300 bg-sky-500/15',
  pink: 'text-pink-300 bg-pink-500/15',
  emerald: 'text-emerald-300 bg-emerald-500/15',
  amber: 'text-amber-300 bg-amber-500/15',
};

function SideNavItem({ to, icon: Icon, label, hint, badge, end, accent = 'violet' }: NavItemProps) {
  const { pathname } = useLocation();
  const active = end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);
  return (
    <NavLink
      to={to}
      end={end}
      className={cn(
        'group relative flex items-center gap-3 rounded-2xl px-2.5 py-2 transition',
        active ? 'bg-white/[0.065]' : 'hover:bg-white/[0.04]',
      )}
    >
      {active && <span className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-primary to-sky" />}
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-xl transition',
          active ? ACCENTS[accent] : 'bg-white/[0.035] text-muted group-hover:text-cream',
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-[13.5px] font-bold leading-tight', active ? 'text-cream' : 'text-muted group-hover:text-cream')}>
          {label}
        </span>
        <span className="mt-0.5 block truncate text-[10.5px] font-medium text-muted/65">{hint}</span>
      </span>
      {typeof badge === 'number' && badge > 0 && (
        <span className="grid min-w-5 place-items-center rounded-full bg-pink px-1.5 py-0.5 text-[10px] font-extrabold text-[#2b0b1d]">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </NavLink>
  );
}

export function Sidebar() {
  const { state, activeLayer, activeMode, logout } = useApp();
  const { openComposer, openGlossary } = useUi();
  const navigate = useNavigate();
  if (!state || !activeLayer) return null;

  const unreadMessages = state.conversations.reduce((total, conversation) => total + conversation.unread, 0);
  const unreadNotifications = state.notifications.filter((notification) => !notification.read).length;
  const unreadBlinks = activeMode?.kind === 'friends' ? unreadBlinkCount(state) : 0;
  const score = calculatePrivacyScore(state.privacy);
  const label = privacyLabel(score);

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] flex-col border-r border-white/[0.06] bg-[#0c0c15]/92 backdrop-blur-2xl lg:flex">
      <div className="px-5 pb-3 pt-5">
        <button type="button" onClick={() => navigate('/')} className="text-left" aria-label="Open NOVA Home">
          <Logo />
        </button>
      </div>

      <div className="px-4 pb-2">
        <ModeSwitcher variant="sidebar" className="mb-2" />
        <button
          type="button"
          onClick={() => openComposer()}
          className="tap group flex w-full items-center gap-2.5 rounded-2xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-3.5 py-2.5 text-left text-white shadow-[0_14px_34px_-14px_rgba(139,92,246,0.95)] hover:brightness-110"
        >
          <span className="grid size-7 place-items-center rounded-full bg-white/20">
            <Plus className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-extrabold leading-tight">New Post</span>
            <span className="block text-[10px] font-medium text-white/75">Create a Post or Story</span>
          </span>
          <Sparkles className="size-4 text-white/80 transition group-hover:rotate-12" />
        </button>
      </div>

      <nav className="thin-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-3 pt-2" aria-label="Main navigation">
        <div className="space-y-1">
          <p className="px-2.5 pb-1 text-[9.5px] font-bold uppercase tracking-[0.2em] text-muted/55">Explore</p>
          <SideNavItem to="/" end icon={Home} label="Home" hint="Home feed" accent="violet" />
          <SideNavItem to="/khoj" icon={Compass} label="Discover" hint="Search & interests" accent="sky" />
          <SideNavItem to="/sanket" icon={Bell} label="Notifications" hint="Likes, comments & more" badge={unreadNotifications} accent="amber" />
        </div>

        <div className="space-y-1">
          <p className="px-2.5 pb-1 text-[9.5px] font-bold uppercase tracking-[0.2em] text-muted/55">Social</p>
          <SideNavItem to="/baat" icon={MessageCircle} label="Chat" hint="Private messages" badge={unreadMessages} accent="sky" />
          <SideNavItem to="/blink" icon={Zap} label="Blinks" hint="Friends-only disappearing photo / video" badge={unreadBlinks} accent="amber" />
          <SideNavItem to="/circle" icon={LockKeyhole} label="Circles" hint="Private friend groups" accent="pink" />
          <SideNavItem to="/gumnaam" icon={EyeOff} label="Anonymous" hint="Ask without a name" accent="emerald" />
        </div>

        <div className="space-y-1">
          <p className="px-2.5 pb-1 text-[9.5px] font-bold uppercase tracking-[0.2em] text-muted/55">Account & Privacy</p>
          <SideNavItem to="/roop" icon={UserRound} label="Profile" hint="Active mode's Profile" accent="violet" />
          <SideNavItem to="/nijta" icon={ShieldCheck} label="Privacy" hint="Settings, data & safety" accent="emerald" />
        </div>

        {state.account.isModerator && (
          <div className="space-y-1">
            <p className="px-2.5 pb-1 text-[9.5px] font-bold uppercase tracking-[0.2em] text-muted/55">Moderation</p>
            <SideNavItem to="/moderation" icon={ShieldAlert} label="Report queue" hint="Reviews & actions" accent="amber" />
          </div>
        )}
      </nav>

      <div className="border-t border-white/[0.06] p-3">
        <button
          type="button"
          onClick={() => navigate('/nijta')}
          className="tap mb-2 flex w-full items-center gap-2.5 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.06] px-3 py-2.5 text-left hover:bg-emerald-400/[0.1]"
        >
          <div className="relative grid size-9 shrink-0 place-items-center">
            <svg viewBox="0 0 36 36" className="absolute inset-0 size-9 -rotate-90">
              <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                stroke="#34D399"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={`${(score / 100) * 94.2} 94.2`}
              />
            </svg>
            <span className="text-[10px] font-extrabold text-emerald-200">{score}</span>
          </div>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-cream">Privacy</span>
            <span className={cn('block truncate text-[10px] font-semibold', label.tone)}>{label.label}</span>
          </span>
        </button>

        <button
          type="button"
          onClick={openGlossary}
          className="tap flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-muted hover:bg-white/[0.04] hover:text-cream"
        >
          <BookOpen className="size-4" />
          Feature Guide
          <span className="ml-auto text-[10px] font-medium text-muted/60">In simple words</span>
        </button>

        <div className="mt-1.5 flex items-center gap-2 rounded-2xl bg-white/[0.03] p-2">
          <Avatar name={state.account.name} gradient="from-slate-500 via-slate-600 to-slate-800" initials={state.account.name.slice(0, 1)} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-cream">{state.account.name}</p>
            <p className="truncate text-[10px] text-muted">Account · {state.account.email || 'Private login'}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label="Log out"
            title="Log out"
            className="tap grid size-8 shrink-0 place-items-center rounded-xl text-muted hover:bg-rose-500/15 hover:text-rose-300"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
