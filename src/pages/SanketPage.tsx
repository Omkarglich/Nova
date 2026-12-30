import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  EyeOff,
  Heart,
  LockKeyhole,
  MessageCircle,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { EmptyState } from '../components/ui/EmptyState';
import { cn, timeAgo } from '../lib/utils';
import type { AppNotification, NotificationType } from '../types';
import { MODE_KIND_META, accentGradient, modeAccent } from '../lib/brand';

type SanketFilter = 'sab' | 'unread' | 'dil' | 'boli' | 'sathi' | 'charcha' | 'nijta' | 'kissa';

const TYPE_META: Record<NotificationType, { label: string; icon: ReactNode; tone: string; ring: string }> = {
  dil: { label: 'Like', icon: <Heart className="size-4" />, tone: 'bg-pink-400/15 text-pink-300', ring: 'border-pink-400/20' },
  boli: { label: 'Comment', icon: <MessageCircle className="size-4" />, tone: 'bg-sky-400/15 text-sky-300', ring: 'border-sky-400/20' },
  sathi: { label: 'Follows', icon: <UserPlus className="size-4" />, tone: 'bg-primary/15 text-primary-soft', ring: 'border-primary/20' },
  kissa: { label: 'Post', icon: <Sparkles className="size-4" />, tone: 'bg-amber-400/15 text-amber-300', ring: 'border-amber-400/20' },
  charcha: { label: 'Discussions', icon: <EyeOff className="size-4" />, tone: 'bg-emerald-400/15 text-emerald-300', ring: 'border-emerald-400/20' },
  nijta: { label: 'Privacy', icon: <ShieldCheck className="size-4" />, tone: 'bg-teal-400/15 text-teal-300', ring: 'border-teal-400/20' },
};

export function SanketPage() {
  const { state, activeLayer, activeMode, markNotificationRead, markAllNotificationsRead } = useApp();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<SanketFilter>('sab');

  const notifications = useMemo(() => {
    if (!state || !activeLayer) return [];
    // Mode-scoped notifications only appear in the mode whose identity received them.
    return state.notifications
      .filter((item) => !item.recipientLayerId || item.recipientLayerId === activeLayer.id)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [state, activeLayer]);

  if (!state || !activeLayer) return null;

  const modeKind = activeMode?.kind ?? 'friends';
  const modeMeta = modeAccent(activeMode?.accent);
  const modeKindMeta = MODE_KIND_META[modeKind] ?? MODE_KIND_META.custom;

  const unread = notifications.filter((item) => !item.read);
  const countByType = (type: NotificationType) => notifications.filter((item) => item.type === type).length;

  const filtered = notifications.filter((item) => {
    if (filter === 'sab') return true;
    if (filter === 'unread') return !item.read;
    return item.type === filter;
  });

  const filters: Array<{ id: SanketFilter; label: string; count: number }> = [
    { id: 'sab', label: 'All', count: notifications.length },
    { id: 'unread', label: 'New', count: unread.length },
    { id: 'dil', label: 'Like', count: countByType('dil') },
    { id: 'boli', label: 'Comment', count: countByType('boli') },
    { id: 'sathi', label: 'Follows', count: countByType('sathi') },
    { id: 'charcha', label: 'Discussions', count: countByType('charcha') },
    { id: 'nijta', label: 'Privacy', count: countByType('nijta') },
    { id: 'kissa', label: 'Post', count: countByType('kissa') },
  ];

  const targetFor = (notification: AppNotification) => {
    const layer = notification.layerId ? state.layers.find((item) => item.id === notification.layerId) : undefined;
    if (notification.postId) {
      const post = state.posts.find((item) => item.id === notification.postId);
      if (post) {
        const postLayer = state.layers.find((item) => item.id === post.layerId);
        if (postLayer && postLayer.id === activeLayer.id) return '/';
        return '/';
      }
      return '/';
    }
    if (notification.type === 'charcha') return '/gumnaam';
    if (notification.type === 'nijta') return '/nijta';
    if (notification.type === 'kissa') return layer ? `/roop/${layer.handle.replace('@', '')}` : '/roop';
    if (layer) return `/roop/${layer.handle.replace('@', '')}`;
    return '/';
  };

  const openNotification = (notification: AppNotification) => {
    if (!notification.read) markNotificationRead(notification.id);
    navigate(targetFor(notification));
  };

  const today = Date.now();
  const groups: Array<{ label: string; items: AppNotification[] }> = [
    { label: 'Today', items: filtered.filter((item) => today - item.createdAt < 24 * 60 * 60 * 1000) },
    { label: 'This week', items: filtered.filter((item) => today - item.createdAt >= 24 * 60 * 60 * 1000 && today - item.createdAt < 7 * 24 * 60 * 60 * 1000) },
    { label: 'Earlier', items: filtered.filter((item) => today - item.createdAt >= 7 * 24 * 60 * 60 * 1000) },
  ];

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <section className="relative overflow-hidden rounded-[30px] border border-white/[0.07] bg-gradient-to-br from-[#21183d] via-[#151527] to-[#101c2c] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-primary/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-sky/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-primary-soft">
                <Bell className="size-3" /> Notifications
              </span>
              <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold', modeMeta.border, modeMeta.chip)}>
                <span className={cn('grid size-4 place-items-center rounded bg-gradient-to-br text-[9px]', accentGradient(activeMode?.accent))}>
                  {activeMode?.icon ?? '🌙'}
                </span>
                {activeMode?.name ?? 'Friends'} · {modeKindMeta.label} mode
              </span>
            </div>
            <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-cream sm:text-[32px] balance">
              Your <span className="text-gradient">Notifications.</span>
            </h2>
            <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted pretty">
              New Likes, Comments, Follow requests, Anonymous discussions and Privacy alerts — all in one place. This list only shows notifications for your{' '}
              <span className="font-semibold text-cream">{activeMode?.name ?? 'active'} mode</span> identity — private information from other modes never appears here.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/nijta')}
              className="tap inline-flex h-11 items-center gap-1.5 rounded-2xl border border-white/[0.09] bg-white/[0.04] px-4 text-xs font-bold text-cream hover:bg-white/[0.08]"
            >
              <Settings2 className="size-4 text-sky-300" /> Notification settings
            </button>
            <button
              type="button"
              onClick={markAllNotificationsRead}
              disabled={unread.length === 0}
              className={cn(
                'tap inline-flex h-11 items-center gap-2 rounded-2xl px-4 text-xs font-extrabold transition',
                unread.length > 0
                  ? 'bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110'
                  : 'cursor-not-allowed bg-white/[0.05] text-muted',
              )}
            >
              <CheckCheck className="size-4" /> Mark all as read
            </button>
          </div>
        </div>

        <div className="relative mt-6 grid grid-cols-3 gap-2.5">
          <SanketStat icon={<BellRing className="size-4" />} value={`${unread.length}`} label="Unread" hint="Still to read" />
          <SanketStat icon={<Heart className="size-4" />} value={`${countByType('dil') + countByType('boli')}`} label="Likes & Comments" hint="On your Posts" />
          <SanketStat icon={<LockKeyhole className="size-4" />} value={state.privacy.notificationPreview ? 'Preview ON' : 'Preview OFF'} label="Lock screen" hint="Change in Privacy" />
        </div>
      </section>

      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.06] bg-white/[0.025] p-1.5">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            aria-pressed={filter === item.id}
            className={cn(
              'tap inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-bold transition sm:text-xs',
              filter === item.id ? 'bg-white/[0.1] text-cream shadow-sm' : 'text-muted hover:text-cream',
            )}
          >
            {item.label}
            <span className={cn('rounded-full px-1.5 py-0.5 text-[9px] font-extrabold', filter === item.id ? 'bg-primary/25 text-primary-soft' : 'bg-white/[0.06] text-muted')}>
              {item.count}
            </span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bell className="size-6" />}
          title={filter === 'unread' ? "You've read all notifications! 🎉" : 'No notifications in this filter'}
          text={
            filter === 'unread'
              ? 'No new notifications right now. When someone Likes your Posts, writes a Comment or sends a Follow request, it will show up here.'
              : 'Change the filter or choose “All”. New notifications will appear here as soon as they arrive.'
          }
          action={
            filter !== 'sab' ? (
              <button
                type="button"
                onClick={() => setFilter('sab')}
                className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
              >
                See all notifications
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-5">
          {groups.map((group) =>
            group.items.length === 0 ? null : (
              <section key={group.label}>
                <div className="mb-2 flex items-center gap-2 px-1">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted">{group.label}</h3>
                  <span className="text-[10px] font-semibold text-muted/60">{group.items.length}</span>
                  <div className="h-px flex-1 bg-white/[0.06]" />
                </div>
                <div className="space-y-2">
                  {group.items.map((notification) => (
                    <NotificationRow key={notification.id} notification={notification} onOpen={() => openNotification(notification)} />
                  ))}
                </div>
              </section>
            ),
          )}
        </div>
      )}

      <section className="flex flex-col gap-3 rounded-[24px] border border-white/[0.06] bg-white/[0.025] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-300">
            <ShieldCheck className="size-4.5" />
          </span>
          <div>
            <p className="text-xs font-extrabold text-cream">What shows on the lock screen?</p>
            <p className="mt-0.5 max-w-xl text-[11.5px] leading-relaxed text-muted">
              If “Notification preview” is off, only “New notification” will show — not the Post or Chat text. This keeps your Privacy safe on the lock screen too.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/nijta')}
          className="tap inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.04] px-4 text-xs font-bold text-cream hover:bg-white/[0.08]"
        >
          Change in Privacy
        </button>
      </section>
    </div>
  );
}

function NotificationRow({ notification, onOpen }: { notification: AppNotification; onOpen: () => void }) {
  const meta = TYPE_META[notification.type];
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'surface-card tap group flex w-full items-start gap-3 rounded-[22px] p-3.5 text-left transition hover:border-white/[0.15] sm:gap-4 sm:p-4',
        !notification.read ? cn('bg-white/[0.045]', meta.ring) : 'opacity-85 hover:opacity-100',
      )}
    >
      <span className={cn('relative grid size-11 shrink-0 place-items-center rounded-2xl', meta.tone)}>
        {meta.icon}
        {!notification.read && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-pink ring-2 ring-card" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-muted">{meta.label}</span>
          {!notification.read && <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[9px] font-extrabold text-primary-soft">New</span>}
          <span className="ml-auto text-[10px] font-medium text-muted/70">{timeAgo(notification.createdAt)}</span>
        </div>
        <p className={cn('mt-1.5 text-[13.5px] leading-snug', notification.read ? 'font-semibold text-cream/80' : 'font-extrabold text-cream')}>{notification.title}</p>
        <p className="mt-1 text-[12px] leading-relaxed text-muted pretty">{notification.body}</p>
      </div>
      <span className="hidden size-8 shrink-0 place-items-center rounded-full bg-white/[0.04] text-muted transition group-hover:bg-primary/20 group-hover:text-primary-soft sm:grid">
        {notification.read ? <Check className="size-3.5" /> : <Sparkles className="size-3.5" />}
      </span>
    </button>
  );
}

function SanketStat({ icon, value, label, hint }: { icon: ReactNode; value: string; label: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-black/20 px-3 py-3 backdrop-blur">
      <span className="inline-flex items-center gap-1.5 text-primary-soft">
        {icon}
        <span className="font-display text-lg font-extrabold leading-tight text-cream sm:text-xl">{value}</span>
      </span>
      <p className="mt-0.5 text-[11px] font-bold text-cream/90 sm:text-[11.5px]">{label}</p>
      <p className="hidden text-[10px] text-muted/75 sm:block">{hint}</p>
    </div>
  );
}
