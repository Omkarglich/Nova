import { useMemo, useState, type ReactNode } from 'react';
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
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';
import { PostCard } from '../components/PostCard';
import { StoryBar } from '../components/StoryBar';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { cn, formatCount } from '../lib/utils';

type FeedTab = 'aapke' | 'sathi';

export function FeedPage() {
  const { state, activeLayer, followLayer } = useApp();
  const { openComposer } = useUi();
  const navigate = useNavigate();
  const [tab, setTab] = useState<FeedTab>('aapke');

  const posts = useMemo(() => {
    if (!state) return [];
    const hidden = new Set([...state.blockedLayerIds, ...state.mutedLayerIds]);
    const base = state.posts.filter((post) => !hidden.has(post.layerId));
    const filtered = base.filter((post) => {
      if (tab === 'sathi') {
        return state.followingLayerIds.includes(post.layerId) || state.layers.find((layer) => layer.id === post.layerId)?.isOwn;
      }
      return true;
    });
    return [...filtered].sort((a, b) => b.createdAt - a.createdAt);
  }, [state, tab]);

  if (!state || !activeLayer) return null;

  const firstName = state.account.name.split(' ')[0];
  const trendingThreads = [...state.threads].sort((a, b) => b.upvotes - a.upvotes).slice(0, 3);
  const suggestions = state.layers
    .filter((layer) => !layer.isOwn && !state.followingLayerIds.includes(layer.id) && !state.blockedLayerIds.includes(layer.id))
    .slice(0, 3);

  const tabs: Array<{ id: FeedTab; label: string; hint: string; icon: typeof Sparkles }> = [
    { id: 'aapke', label: 'Aapke Liye', hint: 'Sab kuch', icon: Sparkles },
    { id: 'sathi', label: 'Following', hint: 'Aapke log', icon: UserCheck },
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="mx-auto w-full min-w-0 max-w-[660px] space-y-4 xl:mx-0">
        <section className="surface-card rounded-[26px] p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <Avatar name={activeLayer.name} gradient={activeLayer.avatarGradient} initials={activeLayer.initials} size="md" />
            <button
              type="button"
              onClick={() => openComposer()}
              className="tap h-11 min-w-0 flex-1 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-4 text-left text-sm text-muted transition hover:border-primary/35 hover:bg-white/[0.055] hover:text-cream"
            >
              Kya chal raha hai, {firstName}? <span className="text-muted/65">Post ya Story banao...</span>
            </button>
          </div>
          <div className="no-scrollbar mt-3.5 flex gap-2 overflow-x-auto">
            <QuickAction icon={<ImagePlus className="size-4 text-pink-300" />} label="Tasveer / Video" onClick={() => openComposer({ mode: 'post' })} />
            <QuickAction icon={<Sparkles className="size-4 text-amber-300" />} label="Story" onClick={() => openComposer({ mode: 'story' })} />
            <QuickAction icon={<LockKeyhole className="size-4 text-primary-soft" />} label="Circles" onClick={() => openComposer({ mode: 'post', audience: 'circle' })} />
            <QuickAction icon={<EyeOff className="size-4 text-emerald-300" />} label="Anonymous" onClick={() => navigate('/gumnaam')} />
          </div>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-white/[0.028] px-3 py-2 text-[11px] text-muted">
            <LockKeyhole className="size-3.5 text-primary-soft" />
            <span>
              Post ho raha hai as <span className="font-bold text-cream">{activeLayer.name}</span> · {activeLayer.privacy === 'niji' ? 'Private Profile' : 'Public Profile'}
            </span>
            <button type="button" onClick={() => navigate('/roop')} className="ml-auto font-bold text-primary-soft hover:text-cream">
              Profile dekho
            </button>
          </div>
        </section>

        <StoryBar />

        <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.06] bg-white/[0.025] p-1.5">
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

        {posts.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="size-6" />}
            title={tab === 'sathi' ? 'Aapke following log abhi chup hain' : 'Yahan abhi khaali hai'}
            text={
              tab === 'sathi'
                ? 'Discover mein jaake naye Profiles dhoondo aur “Follow” dabao. Ya khud pehla Post likho.'
                : 'Pehla Post aapka ho sakta hai — photo, video ya sirf ek line.'
            }
            action={
              <button
                type="button"
                onClick={() => (tab === 'aapke' ? openComposer() : navigate('/khoj'))}
                className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
              >
                {tab === 'aapke' ? 'Naya Post banao' : 'Open Discover'} <ArrowRight className="size-3.5" />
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
              <p className="text-xs font-semibold text-muted">Aapne sab dekh liya. Naya kuch dekhna hai?</p>
              <button type="button" onClick={() => navigate('/khoj')} className="text-xs font-bold text-primary-soft hover:text-cream">
                Discover mein aur dhoondo →
              </button>
            </div>
          </div>
        )}
      </div>

      <aside className="hidden space-y-4 xl:block">
        <div className="sticky top-[84px] space-y-4">
          <section className="surface-card rounded-[24px] p-4">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-xl bg-amber-400/15 text-amber-300">
                <TrendingUp className="size-3.5" />
              </span>
              <div>
                <h3 className="font-display text-sm font-bold leading-tight text-cream">Trending</h3>
                <p className="text-[10px] text-muted">Jo abhi sabse zyada discuss ho raha hai</p>
              </div>
            </div>
            <div className="mt-3 space-y-1">
              {trendingThreads.map((thread, index) => {
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => navigate(`/gumnaam/${thread.id}`)}
                    className="tap group flex w-full items-start gap-2.5 rounded-2xl px-1.5 py-2 text-left hover:bg-white/[0.04]"
                  >
                    <span className="mt-0.5 font-display text-lg font-extrabold leading-none text-white/15 transition group-hover:text-primary/60">
                      0{index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-xs font-bold leading-snug text-cream">{thread.title}</span>
                      <span className="mt-1 block text-[10px] text-muted">
                        Anonymous · {formatCount(thread.upvotes)} support
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={() => navigate('/gumnaam')} className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-primary-soft hover:text-cream">
              Aur discussions dekho <ArrowRight className="size-3" />
            </button>
          </section>

          <section className="surface-card rounded-[24px] p-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold text-cream">Circles</h3>
                <p className="text-[10px] text-muted">Sirf apne log, bilkul private</p>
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
                <Plus className="size-4 text-primary-soft" /> Apna pehla Circle banao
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
                      <span className="block text-[10px] text-muted">{circle.members.length} Followers · private</span>
                    </span>
                    <LockKeyhole className="size-3.5 shrink-0 text-pink-300/70" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {suggestions.length > 0 && (
            <section className="surface-card rounded-[24px] p-4">
              <h3 className="font-display text-sm font-bold text-cream">Shayad aapko pasand aayein</h3>
              <p className="mt-0.5 text-[10px] text-muted">New Profiles, aapki Interests ke hisaab se</p>
              <div className="mt-3 space-y-2.5">
                {suggestions.map((layer) => (
                  <div key={layer.id} className="flex items-center gap-2.5">
                    <button type="button" onClick={() => navigate(`/roop/${layer.handle.replace('@', '')}`)} className="tap shrink-0 rounded-full" aria-label={`${layer.name} ki profile`}>
                      <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="sm" />
                    </button>
                    <button type="button" onClick={() => navigate(`/roop/${layer.handle.replace('@', '')}`)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-xs font-bold text-cream">{layer.name}</span>
                      <span className="block truncate text-[10px] text-muted">{layer.handle} · {layer.followers} Followers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => followLayer(layer.id)}
                      aria-label={`${layer.name} ko follow karo`}
                      className="tap grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 text-primary-soft hover:bg-primary hover:text-white"
                    >
                      <UserPlus className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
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
