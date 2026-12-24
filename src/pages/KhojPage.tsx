import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Compass,
  EyeOff,
  Heart,
  LockKeyhole,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { Modal } from '../components/ui/Modal';
import { PostCard } from '../components/PostCard';
import { INTERESTS } from '../lib/brand';
import { cn, formatCount } from '../lib/utils';
import type { Post } from '../types';

export function KhojPage() {
  const { state, followLayer } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedInterest = searchParams.get('ruchi');
  const [query, setQuery] = useState('');
  const [openPostId, setOpenPostId] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();

  const setInterest = (name: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (name) next.set('ruchi', name);
    else next.delete('ruchi');
    setSearchParams(next, { replace: true });
  };

  const discovery = useMemo(() => {
    if (!state) return { layers: [], posts: [], threads: [] };
    const hidden = new Set([...state.blockedLayerIds, ...state.mutedLayerIds]);
    const ownVisible = state.privacy.showInKhoj;

    const layers = state.layers
      .filter((layer) => !hidden.has(layer.id) && layer.discoverable && (!layer.isOwn || ownVisible))
      .filter((layer) => {
        const matchesInterest = !selectedInterest || layer.interests.includes(selectedInterest);
        const matchesQuery =
          !needle ||
          layer.name.toLowerCase().includes(needle) ||
          layer.handle.toLowerCase().includes(needle) ||
          layer.bio.toLowerCase().includes(needle) ||
          layer.interests.some((interest) => interest.toLowerCase().includes(needle));
        return matchesInterest && matchesQuery;
      })
      .sort((a, b) => {
        const aFollowed = state.followingLayerIds.includes(a.id) ? 1 : 0;
        const bFollowed = state.followingLayerIds.includes(b.id) ? 1 : 0;
        return aFollowed - bFollowed || b.followers - a.followers;
      });

    const posts = state.posts
      .filter((post) => {
        if (post.audience === 'circle') return false;
        const layer = state.layers.find((item) => item.id === post.layerId);
        if (!layer || hidden.has(layer.id)) return false;
        if (!layer.discoverable) return false;
        if (layer.isOwn && !ownVisible) return false;
        const matchesInterest = !selectedInterest || post.interests.includes(selectedInterest);
        const matchesQuery = !needle || post.caption.toLowerCase().includes(needle) || post.interests.some((item) => item.toLowerCase().includes(needle));
        return matchesInterest && matchesQuery;
      })
      .sort((a, b) => b.createdAt - a.createdAt);

    const threads = state.threads
      .filter((thread) => {
        const matchesQuery =
          !needle || thread.title.toLowerCase().includes(needle) || thread.body.toLowerCase().includes(needle) || thread.tag.toLowerCase().includes(needle);
        const matchesInterest = !selectedInterest || thread.tag.toLowerCase().includes(selectedInterest.toLowerCase());
        return matchesQuery && matchesInterest;
      })
      .sort((a, b) => b.upvotes - a.upvotes);

    return { layers, posts, threads };
  }, [needle, selectedInterest, state]);

  if (!state) return null;

  const openPost = state.posts.find((post) => post.id === openPostId);
  const hasQuery = needle.length > 0;
  const hasFilter = Boolean(selectedInterest) || hasQuery;
  const nothingFound = hasFilter && discovery.layers.length === 0 && discovery.posts.length === 0 && discovery.threads.length === 0;
  const visibleOwnLayers = state.layers.filter((layer) => layer.isOwn && layer.discoverable).length;
  const suggestionLayers = discovery.layers.filter((layer) => !layer.isOwn).slice(0, 6);
  const visiblePosts = discovery.posts.slice(0, 9);
  const visibleThreads = discovery.threads.slice(0, 4);

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <section className="relative overflow-hidden rounded-[28px] border border-white/[0.07] bg-gradient-to-br from-[#1c1834] via-[#151527] to-[#0f1b2a] p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-12 -top-16 size-56 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 size-52 rounded-full bg-sky/10 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/20 bg-sky-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-sky-200">
              <Compass className="size-3" /> Discover
            </span>
            <span className="text-[11px] text-muted">Sirf Public content — aapka Private Profile aur Circle yahan nahi aate.</span>
          </div>
          <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-cream sm:text-3xl balance">
            Apni <span className="text-gradient">Interests</span> ke hisaab se naya dhoondo.
          </h2>
          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Profile, Interests ya Post dhoondo..."
              aria-label="Search Discover"
              className="h-12 w-full rounded-2xl border border-white/[0.09] bg-black/25 pl-11 pr-11 text-sm text-cream placeholder:text-muted/65 backdrop-blur transition focus:border-sky-400/45 focus:bg-black/35"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Search saaf karo"
                className="tap absolute right-3 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-white/[0.07] text-muted hover:text-cream"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setInterest(null)}
              className={cn(
                'tap rounded-full border px-3 py-1.5 text-[11px] font-bold transition',
                !selectedInterest ? 'border-primary/50 bg-primary/20 text-cream' : 'border-white/[0.08] bg-white/[0.03] text-muted hover:text-cream',
              )}
            >
              All Interests
            </button>
            {INTERESTS.slice(0, 12).map((interest) => {
              const active = selectedInterest === interest.name;
              return (
                <button
                  key={interest.name}
                  type="button"
                  onClick={() => setInterest(active ? null : interest.name)}
                  className={cn(
                    'tap inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition',
                    active
                      ? 'border-sky-400/50 bg-sky-400/20 text-sky-50'
                      : 'border-white/[0.08] bg-white/[0.03] text-muted hover:border-sky-400/25 hover:text-cream',
                  )}
                >
                  <span aria-hidden="true">{interest.emoji}</span> {interest.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span className={cn('grid size-8 shrink-0 place-items-center rounded-xl', state.privacy.showInKhoj ? 'bg-emerald-400/15 text-emerald-300' : 'bg-amber-400/15 text-amber-300')}>
            {state.privacy.showInKhoj ? <ShieldCheck className="size-4" /> : <EyeOff className="size-4" />}
          </span>
          <p className="text-xs leading-relaxed text-muted">
            {state.privacy.showInKhoj ? (
              <>
                Aapka {visibleOwnLayers > 0 ? <span className="font-bold text-cream">Public Profile</span> : <span className="font-bold text-cream">Profile</span>} Discover mein dikh raha hai. Private Profile hamesha chhupa rehta hai.
              </>
            ) : (
              <>
                Aapne <span className="font-bold text-cream">Discover se khud ko chhupa liya hai</span>. Aapka Profile ab kisi ko discover nahi hoga.
              </>
            )}
          </p>
        </div>
        <button type="button" onClick={() => navigate('/nijta')} className="tap shrink-0 self-start rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-[11px] font-bold text-cream hover:border-emerald-400/30 sm:self-auto">
          Privacy mein badlo
        </button>
      </section>

      {nothingFound ? (
        <EmptyState
          icon={<Search className="size-6" />}
          tone="sky"
          title="Is search se kuch nahi mila"
          text="Koi aur naam ya Interest try karo. Ya search saaf karke sab kuch dobara dekho."
          action={
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setInterest(null);
              }}
              className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
            >
              Search saaf karo <ArrowRight className="size-3.5" />
            </button>
          }
        />
      ) : (
        <>
          {suggestionLayers.length > 0 && (
            <section>
              <SectionHeading
                icon={<Sparkles className="size-4" />}
                title={hasQuery ? 'Matching Profiles' : 'Aapke liye Profiles'}
                subtitle="Har Profile apni alag pehchaan aur audience ke saath"
                action={hasQuery ? undefined : { label: 'Interests badlo', onClick: () => setInterest(null) }}
              />
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {suggestionLayers.map((layer) => {
                  const following = state.followingLayerIds.includes(layer.id);
                  return (
                    <article key={layer.id} className="surface-card group overflow-hidden rounded-[24px]">
                      <button
                        type="button"
                        onClick={() => navigate(`/roop/${layer.handle.replace('@', '')}`)}
                        aria-label={`${layer.name} ki profile kholo`}
                        className={cn('relative block h-20 w-full overflow-hidden bg-gradient-to-br text-left', layer.coverGradient)}
                      >
                        <div className="absolute inset-0 dot-grid opacity-40" />
                        <span className="absolute right-3 top-3 rounded-full bg-black/25 px-2 py-0.5 text-[9px] font-bold text-white/85 backdrop-blur">
                          {layer.privacy === 'niji' ? 'Private Profile' : 'Public Profile'}
                        </span>
                      </button>
                      <div className="px-4 pb-4">
                        <div className="-mt-7 flex items-end justify-between">
                          <button type="button" onClick={() => navigate(`/roop/${layer.handle.replace('@', '')}`)} className="tap rounded-full ring-4 ring-card" aria-label={`${layer.name} ki profile`}>
                            <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="lg" />
                          </button>
                          <button
                            type="button"
                            onClick={() => followLayer(layer.id)}
                            className={cn(
                              'tap inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition',
                              following
                                ? 'border border-white/[0.1] bg-white/[0.05] text-muted hover:text-cream'
                                : 'bg-primary text-white hover:bg-primary-strong',
                            )}
                          >
                            {following ? <Check className="size-3.5" /> : <UserPlus className="size-3.5" />}
                            {following ? 'Following' : 'Follow'}
                          </button>
                        </div>
                        <div className="mt-2.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/roop/${layer.handle.replace('@', '')}`)}
                            className="truncate text-left font-display text-[15px] font-bold text-cream hover:underline"
                          >
                            {layer.name}
                          </button>
                          {layer.verifiedCampus && <span className="shrink-0 rounded-full bg-sky-400/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">Campus ✓</span>}
                        </div>
                        <p className="text-[11px] text-muted">{layer.handle} · {formatCount(layer.followers)} Followers</p>
                        <p className="mt-2 line-clamp-2 min-h-[36px] text-[12px] leading-relaxed text-cream/75">{layer.bio}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {layer.interests.slice(0, 3).map((interest) => (
                            <button
                              key={interest}
                              type="button"
                              onClick={() => setInterest(interest)}
                              className="rounded-full bg-white/[0.045] px-2 py-0.5 text-[10px] font-semibold text-sky-200/85 hover:bg-sky-400/15"
                            >
                              #{interest}
                            </button>
                          ))}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {visiblePosts.length > 0 && (
            <section>
              <SectionHeading
                icon={<Sparkles className="size-4" />}
                title={hasQuery ? 'Matching Posts' : 'Discover mein Posts'}
                subtitle={selectedInterest ? `#${selectedInterest} wale public Posts` : 'Sirf Public content — private Circles kabhi nahi'}
                action={hasFilter ? { label: 'Clear filters', onClick: () => { setQuery(''); setInterest(null); } } : undefined}
              />
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {visiblePosts.map((post) => (
                  <DiscoveryPostTile key={post.id} post={post} onOpen={() => setOpenPostId(post.id)} />
                ))}
              </div>
            </section>
          )}

          {visibleThreads.length > 0 && (
            <section>
              <SectionHeading icon={<TrendingUp className="size-4" />} title="Trending" subtitle="Anonymous threads — bina pehchaan ke" />
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {visibleThreads.map((thread, index) => {
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => navigate(`/gumnaam/${thread.id}`)}
                      className="surface-card tap group flex items-start gap-3 rounded-[22px] p-4 text-left hover:border-emerald-400/25"
                    >
                      <span className="font-display text-2xl font-extrabold leading-none text-white/12 transition group-hover:text-emerald-300/50">0{index + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[9.5px] font-bold text-emerald-200">Anonymous</span>
                          <span className="text-[10px] text-muted">{thread.tag}</span>
                        </span>
                        <span className="mt-1.5 line-clamp-2 block font-display text-[13.5px] font-bold leading-snug text-cream">{thread.title}</span>
                        <span className="mt-1.5 flex items-center gap-1 text-[10.5px] font-semibold text-muted">
                          <Heart className="size-3 text-pink-300" /> {formatCount(thread.upvotes)} support · {thread.replies.length} jawab
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      <Modal open={Boolean(openPost)} onClose={() => setOpenPostId(null)} title="Post" subtitle="Discover se mila public Post" size="md">
        {openPost && (
          <div className="bg-ink/40 p-3 sm:p-4">
            <PostCard post={openPost} />
          </div>
        )}
      </Modal>
    </div>
  );
}

function SectionHeading({
  icon,
  title,
  subtitle,
  action,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-primary-soft">{icon}</span>
        <div>
          <h3 className="font-display text-[16px] font-bold leading-tight text-cream">{title}</h3>
          <p className="mt-0.5 text-[11px] text-muted">{subtitle}</p>
        </div>
      </div>
      {action && (
        <button type="button" onClick={action.onClick} className="shrink-0 text-[11px] font-bold text-primary-soft hover:text-cream">
          {action.label}
        </button>
      )}
    </div>
  );
}

function DiscoveryPostTile({ post, onOpen }: { post: Post; onOpen: () => void }) {
  const { state } = useApp();
  const layer = state?.layers.find((item) => item.id === post.layerId);
  if (!layer) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Post kholo: ${post.caption}`}
      className="group relative block aspect-[4/5] overflow-hidden rounded-[22px] border border-white/[0.07] bg-card text-left"
    >
      {post.video ? (
        <video src={post.video} muted playsInline className="size-full object-cover transition duration-500 group-hover:scale-[1.04]" />
      ) : (
        <ImageWithFallback
          src={post.image}
          alt={post.imageAlt || post.caption}
          fallbackGradient={post.gradient ?? layer.avatarGradient}
          className="size-full transition duration-500 group-hover:scale-[1.04]"
        />
      )}
      {!post.image && !post.video && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
          <p className="line-clamp-3 text-center font-display text-base font-extrabold leading-snug text-white drop-shadow">{post.caption}</p>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
      <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
        <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="xs" ring />
        <span className="rounded-full bg-black/45 px-2 py-0.5 text-[9.5px] font-bold text-white/90 backdrop-blur">{layer.name}</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 p-3">
        {(post.image || post.video) && <p className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-white drop-shadow">{post.caption}</p>}
        <div className="mt-1.5 flex items-center gap-2 text-[10px] font-bold text-white/80">
          <span className="inline-flex items-center gap-1"><Heart className="size-3 fill-pink-400 text-pink-400" /> {formatCount(post.likes)}</span>
          <span>· {post.comments.length} Comments</span>
        </div>
      </div>
    </button>
  );
}
