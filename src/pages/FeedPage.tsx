import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  EyeOff,
  ImagePlus,
  LockKeyhole,
  Plus,
  RefreshCw,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  Zap,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';
import { PostCard } from '../components/PostCard';
import { StoryBar } from '../components/StoryBar';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { MODE_KIND_META, accentGradient, modeAccent } from '../lib/brand';
import { unreadBlinkCount } from '../lib/blinks';
import { cn, formatCount, timeAgo } from '../lib/utils';

type FeedTab = 'aapke' | 'sathi';

const MODE_CREATE_PROMPT: Record<string, string> = {
  friends: 'What is happening',
  creator: 'What are you making today',
  custom: 'What is happening',
  secret: 'What do you want to ask anonymously',
};

const MODE_LABELS: Record<string, { foryou: string; following: string; hint: string }> = {
  friends: { foryou: 'For You', following: 'Following', hint: 'Friends and close-circle moments' },
  creator: { foryou: 'Discover', following: 'Following', hint: 'Public content, projects and fresh inspiration' },
  custom: { foryou: 'For You', following: 'Following', hint: 'People and content from this mode' },
  secret: { foryou: 'Anonymous', following: 'Following', hint: 'Discussions without a name' },
};

export function FeedPage() {
  const { state, activeLayer, activeMode, followLayer, setModePreferences, recordFeedSeen } = useApp();
  const { openComposer } = useUi();
  const navigate = useNavigate();
  const [tab, setTab] = useState<FeedTab>('aapke');

  const modeKind = activeMode?.kind ?? 'friends';
  const isSecretMode = modeKind === 'secret';
  const meta = modeAccent(activeMode?.accent);
  const kindMeta = MODE_KIND_META[modeKind] ?? MODE_KIND_META.custom;
  const copy = MODE_LABELS[modeKind] ?? MODE_LABELS.friends;
  const feedSort = activeMode?.preferences.feedSort ?? 'foryou';

  const posts = useMemo(() => {
    if (!state || !activeLayer) return [];
    if (isSecretMode) return [];
    const hidden = new Set([...state.blockedLayerIds, ...state.mutedLayerIds]);
    const ownIds = new Set(state.layers.filter((layer) => layer.isOwn).map((layer) => layer.id));
    const following = new Set(state.followingLayerIds);
    const prefs = new Set(activeMode?.preferences.discoveryInterests ?? []);

    // Never leak another own mode's posts into the active mode feed —
    // cross-posted copies live on the target layer and are picked up naturally.
    const base = state.posts.filter(
      (post) => !hidden.has(post.layerId) && (!ownIds.has(post.layerId) || post.layerId === activeLayer.id),
    );

    const filtered = base.filter((post) => {
      if (tab === 'sathi') return following.has(post.layerId) || post.layerId === activeLayer.id;
      if (post.layerId === activeLayer.id) return true;
      const layer = state.layers.find((item) => item.id === post.layerId);
      if (following.has(post.layerId)) return true;
      if (modeKind === 'friends') return !layer?.isOwn;
      if (modeKind === 'creator') return layer?.privacy === 'khula';
      return layer?.privacy === 'khula';
    });

    if (feedSort === 'latest') {
      return [...filtered].sort((a, b) => b.createdAt - a.createdAt);
    }
    return [...filtered].sort((a, b) => {
      const score = (post: (typeof filtered)[number]) => {
        const freshness = Math.max(0, 72 - (Date.now() - post.createdAt) / 3_600_000);
        const interestBonus = post.interests.filter((interest) => prefs.has(interest)).length * 14;
        return post.likes + post.comments.length * 4 + freshness + interestBonus;
      };
      return score(b) - score(a);
    });
  }, [state, activeLayer, activeMode, modeKind, tab, feedSort, isSecretMode]);

  useEffect(() => {
    if (!activeMode || isSecretMode || posts.length === 0) return;
    recordFeedSeen(activeMode.id, posts.map((post) => post.id));
  }, [activeMode, isSecretMode, posts, recordFeedSeen]);

  if (!state || !activeLayer) return null;

  const firstName = state.account.name.split(' ')[0];
  const activeLayerId = activeLayer.id;
  const hiddenIds = new Set([...state.blockedLayerIds, ...state.mutedLayerIds]);
  const discoveryEnabled = activeMode?.preferences.discovery !== false;
  const modeInterests = new Set(activeMode?.preferences.discoveryInterests ?? []);
  const unreadBlinks = modeKind === 'friends' ? unreadBlinkCount(state) : 0;

  const suggestions = state.layers
    .filter((layer) => {
      if (layer.isOwn || hiddenIds.has(layer.id) || state.followingLayerIds.includes(layer.id)) return false;
      if (layer.privacy !== 'khula' || layer.discoverable === false) return false;
      if (modeKind === 'creator') return layer.modeKind === 'creator' || layer.privacy === 'khula';
      return layer.privacy === 'khula';
    })
    .sort((a, b) => {
      const overlap = (layer: (typeof state.layers)[number]) =>
        layer.interests.filter((interest) => modeInterests.has(interest)).length;
      return overlap(b) - overlap(a) || b.followers - a.followers;
    })
    .slice(0, 4);

  const allThreads = isSecretMode ? [...state.threads].sort((a, b) => b.upvotes - a.upvotes) : [];
  const trendingThreads = allThreads.slice(0, 3);

  const tabs: Array<{ id: FeedTab; label: string; hint: string; icon: typeof Sparkles }> = [
    { id: 'aapke', label: copy.foryou, hint: copy.hint, icon: Sparkles },
    { id: 'sathi', label: copy.following, hint: 'People you follow', icon: UserCheck },
  ];

  const switchSort = (next: 'foryou' | 'latest') => {
    if (!activeMode || feedSort === next) return;
    void setModePreferences(activeMode.id, { feedSort: next });
  };

  /* ----------------------------- Secret mode ------------------------------ */

  if (isSecretMode) {
    return (
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="mx-auto w-full min-w-0 max-w-[660px] space-y-4 xl:mx-0">
          <section className={cn('surface-card overflow-hidden rounded-[26px] border', meta.border)}>
            <div className="relative p-5">
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-500/12 via-transparent to-slate-800/20" />
              <div className="relative flex items-start gap-3.5">
                <span className={cn('grid size-14 shrink-0 place-items-center rounded-[20px] bg-gradient-to-br text-2xl shadow-xl', accentGradient(activeMode?.accent ?? 'slate'), meta.glow)}>
                  {activeMode?.icon ?? '🎭'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-extrabold text-cream">Secret mode</h2>
                    <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-slate-200">
                      Alias · {activeLayer.name}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    No names are shown here. This mode only has Anonymous discussions — every thread gets its own new
                    alias for you, not linked to other threads.
                  </p>
                </div>
              </div>
              <div className="relative mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/gumnaam')}
                  className="tap inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-slate-500 via-slate-600 to-slate-800 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg hover:brightness-110"
                >
                  <Plus className="size-4" /> New Anonymous thread
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/gumnaam')}
                  className="tap inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-xs font-bold text-cream hover:bg-white/[0.06]"
                >
                  <EyeOff className="size-4" /> Open Anonymous
                </button>
              </div>
              <div className="relative mt-3.5 flex items-start gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-[11px] leading-relaxed text-muted">
                <LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-slate-300" />
                Secret mode has no named Posts, Stories, Likes or Chat. Other modes' identities are never exposed here.
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <div>
                <h3 className="font-display text-sm font-bold text-cream">Anonymous discussions</h3>
                <p className="text-[10.5px] text-muted">Asked questions, hidden talks — all without a name</p>
              </div>
              <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-bold text-muted">
                {state.threads.length} threads
              </span>
            </div>
            {allThreads.length === 0 ? (
              <EmptyState
                icon={<EyeOff className="size-6" />}
                title="No Anonymous discussions yet"
                text="You can ask the first question in Secret mode — no name, just a new alias."
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/gumnaam')}
                    className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
                  >
                    Open Anonymous <ArrowRight className="size-3.5" />
                  </button>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {allThreads.map((thread) => (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => navigate(`/gumnaam/${thread.id}`)}
                    className="surface-card tap group block w-full rounded-[22px] p-4 text-left transition hover:border-white/[0.14]"
                  >
                    <div className="flex items-center gap-2">
                      <span className={cn('grid size-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-xs font-extrabold text-white', thread.aliasColor)}>
                        {thread.alias.slice(0, 1)}
                      </span>
                      <span className="truncate text-[11.5px] font-bold text-cream">{thread.alias}</span>
                      <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[9.5px] font-bold text-muted">{thread.tag}</span>
                      <span className="ml-auto shrink-0 text-[10px] text-muted">{timeAgo(thread.createdAt)}</span>
                    </div>
                    <h4 className="mt-2.5 font-display text-[15px] font-bold leading-snug text-cream group-hover:text-primary-soft">
                      {thread.title}
                    </h4>
                    <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-muted">{thread.body}</p>
                    <div className="mt-3 flex items-center gap-3 text-[11px] font-semibold text-muted">
                      <span>▲ {formatCount(thread.upvotes)} support</span>
                      <span>💬 {thread.replies.length} replies</span>
                      <span className="ml-auto inline-flex items-center gap-1 font-bold text-primary-soft">
                        Open thread <ArrowRight className="size-3" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="hidden space-y-4 xl:block">
          <div className="sticky top-[84px] space-y-4">
            <section className="surface-card rounded-[24px] p-4">
              <h3 className="font-display text-sm font-bold text-cream">Trending discussions</h3>
              <div className="mt-3 space-y-2">
                {trendingThreads.map((thread, index) => (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => navigate(`/gumnaam/${thread.id}`)}
                    className="tap flex w-full items-start gap-2.5 rounded-2xl px-1.5 py-2 text-left hover:bg-white/[0.04]"
                  >
                    <span className="mt-0.5 font-display text-lg font-extrabold leading-none text-white/15">0{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-xs font-bold leading-snug text-cream">{thread.title}</span>
                      <span className="mt-1 block text-[10px] text-muted">{formatCount(thread.upvotes)} support</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </aside>
      </div>
    );
  }

  /* --------------------------- Named mode feed ---------------------------- */

  const activeModeName = activeMode?.name ?? kindMeta.label;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="mx-auto w-full min-w-0 max-w-[660px] space-y-4 xl:mx-0">
        <section className={cn('surface-card rounded-[26px] p-4 sm:p-5 border', meta.border)}>
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <Avatar name={activeLayer.name} gradient={activeLayer.avatarGradient} initials={activeLayer.initials} size="md" />
              <span className={cn('absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-gradient-to-br text-[10px] ring-2 ring-[#141421]', accentGradient(activeMode?.accent), meta.glow)}>
                {activeMode?.icon ?? '🌙'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openComposer()}
              className="tap h-11 min-w-0 flex-1 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-4 text-left text-sm text-muted transition hover:border-primary/35 hover:bg-white/[0.055] hover:text-cream"
            >
              {MODE_CREATE_PROMPT[modeKind] ?? MODE_CREATE_PROMPT.friends}, {activeLayer.name.split(' ')[0] || firstName}?{' '}
              <span className="text-muted/65">{modeKind === 'creator' ? 'New project or creation...' : 'Create a Post or Story...'}</span>
            </button>
          </div>
          <div className="no-scrollbar mt-3.5 flex gap-2 overflow-x-auto">
            <QuickAction icon={<ImagePlus className="size-4 text-pink-300" />} label="Photo / Video" onClick={() => openComposer({ mode: 'post' })} />
            <QuickAction icon={<Sparkles className="size-4 text-amber-300" />} label="Story" onClick={() => openComposer({ mode: 'story' })} />
            {modeKind === 'friends' && (
              <QuickAction icon={<LockKeyhole className="size-4 text-primary-soft" />} label="Circles" onClick={() => openComposer({ mode: 'post', audience: 'circle' })} />
            )}
            {modeKind === 'friends' && (
              <QuickAction icon={<Zap className="size-4 text-violet-300" />} label="Blinks" onClick={() => navigate('/blink')} />
            )}
            {modeKind === 'creator' && (
              <QuickAction icon={<TrendingUp className="size-4 text-pink-300" />} label="Creator discovery" onClick={() => navigate('/khoj')} />
            )}
            <QuickAction icon={<EyeOff className="size-4 text-emerald-300" />} label="Anonymous" onClick={() => navigate('/gumnaam')} />
          </div>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-white/[0.028] px-3 py-2 text-[11px] text-muted">
            <span className={cn('grid size-5 place-items-center rounded-md bg-gradient-to-br text-[10px]', accentGradient(activeMode?.accent))}>
              {activeMode?.icon ?? '🌙'}
            </span>
            <span>
              Publishing as <span className="font-bold text-cream">{activeLayer.name}</span> · {activeModeName} mode ·{' '}
              {activeLayer.privacy === 'niji' ? 'Private Profile' : 'Public Profile'}
            </span>
            <button type="button" onClick={() => navigate('/roop')} className="ml-auto font-bold text-primary-soft hover:text-cream">
              View Profile
            </button>
          </div>
        </section>

        <StoryBar />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.06] bg-white/[0.025] p-1.5">
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-pressed={active}
                  className={cn(
                    'tap flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition sm:text-[13px]',
                    active ? 'bg-white/[0.09] text-cream shadow-sm' : 'text-muted hover:text-cream',
                  )}
                >
                  <Icon className={cn('size-4', active && 'text-primary-soft')} />
                  <span className="whitespace-nowrap">{item.label}</span>
                  <span className="hidden text-[10px] font-medium text-muted/65 lg:inline">· {item.hint}</span>
                </button>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center gap-1 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-1.5" role="group" aria-label="Feed sort">
            {(['latest', 'foryou'] as const).map((sort) => (
              <button
                key={sort}
                type="button"
                onClick={() => switchSort(sort)}
                aria-pressed={feedSort === sort}
                className={cn(
                  'tap rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition',
                  feedSort === sort ? cn('bg-white/[0.09] text-cream', meta.soft) : 'text-muted hover:text-cream',
                )}
              >
                {sort === 'latest' ? 'Latest' : 'For You'}
              </button>
            ))}
          </div>
        </div>

        {posts.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="size-6" />}
            title={
              tab === 'sathi'
                ? `You are not following anyone in ${activeModeName} mode yet`
                : `The ${activeModeName} mode feed is empty right now`
            }
            text={
              tab === 'sathi'
                ? 'Go to Discover to find new Profiles in this mode and tap Follow — or write the first Post yourself.'
                : modeKind === 'creator'
                  ? 'Publish your first public creation or find new creators in Discover.'
                  : 'The first Post can be yours — a photo, a video or just one line.'
            }
            action={
              <button
                type="button"
                onClick={() => (tab === 'aapke' ? openComposer() : navigate('/khoj'))}
                className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
              >
                {tab === 'aapke' ? 'Create a new Post' : 'Open Discover'} <ArrowRight className="size-3.5" />
              </button>
            }
          />
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
            <div className="flex flex-col items-center gap-2 py-5 text-center">
              <span className="grid size-9 place-items-center rounded-full bg-white/[0.04] text-muted">
                <RefreshCw className="size-4" />
              </span>
              <p className="text-xs font-semibold text-muted">You have seen everything in this mode. Want to explore more?</p>
              <button type="button" onClick={() => navigate('/khoj')} className="text-xs font-bold text-primary-soft hover:text-cream">
                Find more in Discover →
              </button>
            </div>
          </div>
        )}
      </div>

      <aside className="hidden space-y-4 xl:block">
        <div className="sticky top-[84px] space-y-4">
          <section className={cn('surface-card rounded-[24px] p-4 border', meta.border)}>
            <div className="flex items-center gap-2.5">
              <span className={cn('grid size-9 place-items-center rounded-xl bg-gradient-to-br text-base', accentGradient(activeMode?.accent), meta.glow)}>
                {activeMode?.icon ?? '🌙'}
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold leading-tight text-cream">{activeModeName} mode</h3>
                <p className="text-[10px] text-muted">Active now · {activeLayer.handle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/roop')}
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-primary-soft hover:text-cream"
            >
              View this mode's Profile <ArrowRight className="size-3" />
            </button>
          </section>

          {modeKind === 'friends' && (
            <section className="surface-card rounded-[24px] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-cream">Blinks</h3>
                  <p className="text-[10px] text-muted">Photo or video that disappears after one open</p>
                </div>
                <button type="button" onClick={() => navigate('/blink')} className="text-[11px] font-bold text-primary-soft hover:text-cream">
                  Open
                </button>
              </div>
              <button
                type="button"
                onClick={() => navigate('/blink')}
                className="tap mt-3 flex w-full items-center gap-2.5 rounded-2xl border border-violet-400/20 bg-violet-500/10 px-3 py-2.5 text-left transition hover:border-violet-400/40 hover:bg-violet-500/15"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white">
                  <Zap className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold text-cream">
                    {unreadBlinks > 0 ? `${unreadBlinks} new Blink${unreadBlinks === 1 ? '' : 's'} for you` : 'Send a Blink'}
                  </span>
                  <span className="block truncate text-[10px] text-muted">Friends mode only</span>
                </span>
              </button>
            </section>
          )}

          {modeKind === 'friends' && (
            <section className="surface-card rounded-[24px] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-cream">Circles</h3>
                  <p className="text-[10px] text-muted">Just your people, completely private</p>
                </div>
                <button type="button" onClick={() => navigate('/circle')} className="text-[11px] font-bold text-primary-soft hover:text-cream">
                  View all
                </button>
              </div>
              {state.circles.length === 0 ? (
                <button
                  type="button"
                  onClick={() => navigate('/circle')}
                  className="tap mt-3 flex w-full items-center gap-2.5 rounded-2xl border border-dashed border-white/12 px-3 py-3 text-left text-xs text-muted hover:border-primary/35 hover:text-cream"
                >
                  <Plus className="size-4 text-primary-soft" /> Create your first Circle
                </button>
              ) : (
                <div className="mt-3 space-y-1.5">
                  {state.circles.slice(0, 2).map((circle) => (
                    <button
                      key={circle.id}
                      type="button"
                      onClick={() => navigate(`/circle/${circle.id}`)}
                      className="tap flex w-full items-center gap-2.5 rounded-2xl px-1.5 py-2 text-left hover:bg-white/[0.04]"
                    >
                      <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-base', circle.gradient)}>{circle.emoji}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-cream">{circle.name}</span>
                        <span className="block text-[10px] text-muted">{circle.members.length} Friends · private</span>
                      </span>
                      <LockKeyhole className="size-3.5 shrink-0 text-pink-300/70" />
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {modeKind !== 'friends' && (
            <section className="surface-card rounded-[24px] p-4">
              <h3 className="font-display text-sm font-bold text-cream">Anonymous corner</h3>
              <button
                type="button"
                onClick={() => navigate('/gumnaam')}
                className="mt-3 inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11.5px] font-bold text-cream hover:bg-white/[0.06]"
              >
                <EyeOff className="size-3.5 text-emerald-300" /> Open Secret mode
              </button>
            </section>
          )}

          {discoveryEnabled && suggestions.length > 0 && (
            <section className="surface-card rounded-[24px] p-4">
              <h3 className="font-display text-sm font-bold text-cream">
                {modeKind === 'creator' ? 'New creators' : 'You might like these'}
              </h3>
              <p className="mt-0.5 text-[10px] text-muted">
                {modeKind === 'creator'
                  ? 'Public creators, based on your interests'
                  : 'Public Profiles, based on your interests'}
              </p>
              <div className="mt-3 space-y-2.5">
                {suggestions.map((layer) => (
                  <div key={layer.id} className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => navigate(`/roop/${layer.handle.replace('@', '')}`)}
                      className="tap shrink-0 rounded-full"
                      aria-label={`${layer.name}'s profile`}
                    >
                      <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="sm" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/roop/${layer.handle.replace('@', '')}`)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-xs font-bold text-cream">{layer.name}</span>
                      <span className="block truncate text-[10px] text-muted">
                        {layer.handle} · {layer.modeKind === 'creator' ? 'Creator' : 'Public'} ·{' '}
                        {layer.followers} {activeMode?.preferences.showFollowerCount === false ? '' : 'Followers'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => followLayer(layer.id)}
                      aria-label={`Follow ${layer.name}`}
                      className="tap grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 text-primary-soft hover:bg-primary hover:text-white"
                    >
                      <UserPlus className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {!discoveryEnabled && (
            <section className="surface-card rounded-[24px] p-4">
              <h3 className="font-display text-sm font-bold text-cream">Discovery is off</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Discovery is turned off in this mode's preferences. You can turn it on anytime from Mode switcher → Manage Life Modes.
              </p>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}

function QuickAction({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="tap inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[11.5px] font-semibold text-cream transition hover:border-white/[0.15] hover:bg-white/[0.06]"
    >
      {icon}
      {label}
    </button>
  );
}
