import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Heart,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  LockKeyhole,
  MessageCircle,
  Play,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { Layer, LayerModeKind, LifeMode, Post, Story } from '../types';
import { MODE_KIND_META, accentGradient, modeAccent } from '../lib/brand';
import { useUi } from '../store/UiContext';
import { cn, formatCount } from '../lib/utils';
import { Avatar } from './ui/Avatar';
import { EmptyState } from './ui/EmptyState';
import { Modal } from './ui/Modal';
import { PostCard } from './PostCard';

interface ProfileScreenProps {
  layer: Layer;
  mode?: LifeMode | null;
  modeKind: LayerModeKind;
  hideFollowers?: boolean;
  postsCount: number;
  isOwn: boolean;
  backTo?: string;
  backLabel?: string;
  topSubtitle?: string;
  topRight?: ReactNode;
  actions: ReactNode;
  notice?: ReactNode;
  highlights?: ReactNode;
  grid: ReactNode;
  about: ReactNode;
}

export function ProfileScreen({
  layer,
  mode,
  modeKind,
  hideFollowers = false,
  postsCount,
  isOwn,
  backTo,
  backLabel,
  topSubtitle,
  topRight,
  actions,
  notice,
  highlights,
  grid,
  about,
}: ProfileScreenProps) {
  const [tab, setTab] = useState<'posts' | 'about'>('posts');
  const kindMeta = MODE_KIND_META[modeKind] ?? MODE_KIND_META.custom;
  const modeName = mode?.name ?? kindMeta.label;
  const modeIcon = mode?.icon ?? kindMeta.icon;
  const accentKey = mode?.accent ?? kindMeta.accent;
  const meta = modeAccent(accentKey);
  const profilePrivate = layer.privacy === 'niji';

  return (
    <div className="mx-auto w-full max-w-[935px]">
      <section className="surface-card overflow-hidden rounded-[28px]">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {backTo && (
              <Link
                to={backTo}
                aria-label={backLabel || 'Wapas'}
                className="tap grid size-9 shrink-0 place-items-center rounded-full border border-white/[0.08] bg-white/[0.035] text-muted hover:bg-white/[0.07] hover:text-cream"
              >
                <ArrowLeft className="size-4" />
              </Link>
            )}
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-extrabold tracking-tight text-cream">{layer.handle}</p>
              <p className="truncate text-[10.5px] text-muted">{topSubtitle ?? `${modeName} profile`}</p>
            </div>
          </div>
          {topRight}
        </div>

        <div className="relative">
          <div
            className={cn(
              'pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b opacity-25 blur-2xl',
              layer.coverGradient,
            )}
          />
          <div className="relative px-4 pb-5 pt-5 sm:px-8 sm:pb-6 sm:pt-7">
            <div className="flex items-start gap-4 sm:gap-7">
              <div className="relative shrink-0">
                <div className={cn('rounded-full p-[3px]', profilePrivate && !isOwn ? 'story-ring-seen' : 'story-ring')}>
                  <div className="rounded-full border-[3px] border-card bg-card p-[2px]">
                    <Avatar
                      name={layer.name}
                      gradient={layer.avatarGradient}
                      initials={layer.initials}
                      size="2xl"
                    />
                  </div>
                </div>
                <span
                  className={cn(
                    'absolute -bottom-0.5 -right-0.5 grid size-7 place-items-center rounded-full border-2 border-card bg-gradient-to-br text-[13px] shadow-lg',
                    accentGradient(accentKey),
                  )}
                >
                  {modeIcon}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h1 className="truncate font-display text-lg font-extrabold tracking-tight text-cream sm:text-[22px]">
                    {layer.handle}
                  </h1>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-bold',
                      meta.border,
                      meta.chip,
                    )}
                  >
                    <span>{modeIcon}</span> {modeName}
                  </span>
                </div>

                <div className="mt-3 grid max-w-md grid-cols-3 gap-1.5 sm:gap-3">
                  <ProfileStat value={formatCount(postsCount)} label="Posts" />
                  <ProfileStat value={hideFollowers ? 'Hidden' : formatCount(layer.followers)} label="Followers" />
                  <ProfileStat value={hideFollowers ? 'Hidden' : formatCount(layer.following)} label="Following" />
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="font-display text-[15px] font-extrabold text-cream">{layer.name}</p>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-bold',
                    profilePrivate
                      ? 'border-primary/25 bg-primary/10 text-primary-soft'
                      : 'border-sky-400/25 bg-sky-400/10 text-sky-200',
                  )}
                >
                  {profilePrivate ? <LockKeyhole className="size-2.5" /> : <Sparkles className="size-2.5" />}
                  {profilePrivate ? 'Private' : layer.discoverable ? 'Public · Discover' : 'Public'}
                </span>
              </div>

              <p className="max-w-xl whitespace-pre-line text-[13px] leading-relaxed text-cream/85 pretty">
                {layer.bio || 'Abhi koi bio nahi.'}
              </p>

              {layer.interests.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {layer.interests.map((interest) => (
                    <Link
                      key={interest}
                      to={`/khoj?ruchi=${encodeURIComponent(interest)}`}
                      className="rounded-full bg-white/[0.045] px-2.5 py-1 text-[11px] font-semibold text-sky-200/85 transition hover:bg-sky-400/15 hover:text-sky-100"
                    >
                      #{interest}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">{actions}</div>
          </div>
          {notice}
        </div>

        {highlights}

        <div className="grid grid-cols-2 border-y border-white/[0.06]">
          <ProfileTabButton
            active={tab === 'posts'}
            icon={<LayoutGrid className="size-4" />}
            label="Posts"
            count={postsCount}
            onClick={() => setTab('posts')}
          />
          <ProfileTabButton
            active={tab === 'about'}
            icon={<Info className="size-4" />}
            label="About"
            onClick={() => setTab('about')}
          />
        </div>

        <div>{tab === 'posts' ? grid : about}</div>
      </section>
    </div>
  );
}

function ProfileStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center sm:text-left">
      <p className="font-display text-[15px] font-extrabold leading-tight text-cream sm:text-[17px]">{value}</p>
      <p className="mt-0.5 text-[10.5px] font-medium text-muted">{label}</p>
    </div>
  );
}

function ProfileTabButton({
  active,
  icon,
  label,
  count,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'relative flex items-center justify-center gap-1.5 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] transition',
        active ? 'text-cream' : 'text-muted hover:text-cream/80',
      )}
    >
      {icon}
      {label}
      {typeof count === 'number' && count > 0 && (
        <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] font-extrabold text-muted">
          {count}
        </span>
      )}
      {active && (
        <span className="absolute inset-x-5 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-primary via-fuchsia-400 to-sky-400" />
      )}
    </button>
  );
}

interface ProfilePostsGridProps {
  posts: Post[];
  emptyTitle: string;
  emptyText: string;
  emptyAction?: ReactNode;
}

export function ProfilePostsGrid({ posts, emptyTitle, emptyText, emptyAction }: ProfilePostsGridProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = posts.find((post) => post.id === selectedId) ?? null;

  if (posts.length === 0) {
    return (
      <div className="p-4 sm:p-6">
        <EmptyState icon={<Sparkles className="size-6" />} title={emptyTitle} text={emptyText} action={emptyAction} />
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-[2px] bg-ink/35 p-[2px] sm:gap-1 sm:p-1.5">
        {posts.map((post) => (
          <PostTile key={post.id} post={post} onOpen={() => setSelectedId(post.id)} />
        ))}
      </div>
      <Modal open={Boolean(selected)} onClose={() => setSelectedId(null)} title="Post" size="md">
        {selected && (
          <div className="p-3 sm:p-4">
            <PostCard post={selected} />
          </div>
        )}
      </Modal>
    </>
  );
}

function PostTile({ post, onOpen }: { post: Post; onOpen: () => void }) {
  const hasImage = Boolean(post.image);
  const hasVideo = Boolean(post.video);
  const gradient = post.gradient || 'from-violet-500 via-fuchsia-500 to-sky-500';

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={post.caption ? `Post kholo: ${post.caption.slice(0, 60)}` : 'Post kholo'}
      className="group relative aspect-square overflow-hidden rounded-[6px] bg-black/40 text-left sm:rounded-[10px]"
    >
      {hasImage ? (
        <img
          src={post.image}
          alt={post.imageAlt || post.caption.slice(0, 80) || 'NOVA Post'}
          loading="lazy"
          className="size-full object-cover transition duration-500 group-hover:scale-[1.04]"
        />
      ) : hasVideo ? (
        <video src={post.video} muted playsInline preload="metadata" className="size-full object-cover" />
      ) : (
        <div className={cn('flex size-full flex-col justify-between bg-gradient-to-br p-2.5 sm:p-3.5', gradient)}>
          <div className="flex items-center justify-between gap-2 text-white/75">
            <span className="truncate text-[9px] font-bold uppercase tracking-[0.14em]">
              {post.location || 'NOVA'}
            </span>
            <ImageIcon className="size-3.5 shrink-0" />
          </div>
          <p className="line-clamp-4 font-display text-[11px] font-extrabold leading-snug text-white drop-shadow sm:text-[13px]">
            {post.caption || 'NOVA Post'}
          </p>
          <div className="flex flex-wrap gap-1 overflow-hidden">
            {post.interests.slice(0, 1).map((interest) => (
              <span key={interest} className="rounded-full bg-black/20 px-1.5 py-0.5 text-[8.5px] font-bold text-white/85">
                #{interest}
              </span>
            ))}
          </div>
        </div>
      )}

      {hasVideo && (
        <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-black/50 text-white backdrop-blur">
          <Play className="size-3 fill-current" />
        </span>
      )}

      {post.audience === 'circle' && (
        <span className="absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-black/50 text-white backdrop-blur">
          <LockKeyhole className="size-3" />
        </span>
      )}

      <span className="pointer-events-none absolute inset-0 flex items-center justify-center gap-3 bg-black/55 text-[11px] font-extrabold text-white opacity-0 backdrop-blur-[1px] transition group-hover:opacity-100 group-focus-visible:opacity-100 group-active:opacity-100 sm:gap-4 sm:text-xs">
        <span className="inline-flex items-center gap-1">
          <Heart className="size-3.5 fill-white sm:size-4" /> {formatCount(post.likes)}
        </span>
        <span className="inline-flex items-center gap-1">
          <MessageCircle className="size-3.5 sm:size-4" /> {post.comments.length}
        </span>
      </span>
    </button>
  );
}

export function ProfileStoryHighlights({
  stories,
  isOwn,
  canCreate = false,
}: {
  stories: Story[];
  isOwn: boolean;
  canCreate?: boolean;
}) {
  const { openComposer, openStory } = useUi();
  const activeStories = stories.filter((story) => story.expiresAt > Date.now());

  if (!isOwn && activeStories.length === 0) return null;

  return (
    <div className="no-scrollbar flex gap-4 overflow-x-auto border-t border-white/[0.06] px-4 py-4 sm:px-8">
      {canCreate && (
        <button
          type="button"
          onClick={() => openComposer({ mode: 'story' })}
          aria-label="Nayi Story highlight banao"
          className="group flex w-[76px] shrink-0 flex-col items-center gap-1.5 text-center"
        >
          <span className="grid size-[72px] place-items-center rounded-full border border-dashed border-white/20 bg-white/[0.03] text-muted transition group-hover:border-primary/50 group-hover:text-cream">
            <span className="grid size-[58px] place-items-center rounded-full bg-white/[0.04]">
              <Plus className="size-5" />
            </span>
          </span>
          <span className="max-w-full truncate text-[10.5px] font-semibold text-muted group-hover:text-cream">
            Nayi Story
          </span>
        </button>
      )}

      {activeStories.map((story) => (
        <button
          key={story.id}
          type="button"
          onClick={() => openStory(story.id)}
          aria-label={`${story.caption || 'Story'} highlight dekho`}
          className="group flex w-[76px] shrink-0 flex-col items-center gap-1.5 text-center"
        >
          <span
            className={cn(
              'block rounded-full p-[2.5px] transition',
              story.seen ? 'story-ring-seen' : 'story-ring',
            )}
          >
            <span className="block rounded-full bg-ink p-[2px]">
              <span className="relative block size-[62px] overflow-hidden rounded-full bg-card">
                {story.image ? (
                  <img
                    src={story.image}
                    alt={story.caption || 'Story highlight'}
                    loading="lazy"
                    className="size-full object-cover transition duration-500 group-hover:scale-105"
                  />
                ) : story.video ? (
                  <video
                    src={story.video}
                    muted
                    playsInline
                    preload="metadata"
                    className="size-full object-cover"
                  />
                ) : (
                  <span
                    className={cn(
                      'grid size-full place-items-center bg-gradient-to-br text-white',
                      story.gradient || 'from-violet-600 via-fuchsia-600 to-sky-500',
                    )}
                  >
                    <Sparkles className="size-5" />
                  </span>
                )}
                {story.audience === 'circle' && (
                  <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-black/55 text-white">
                    <LockKeyhole className="size-2.5" />
                  </span>
                )}
              </span>
            </span>
          </span>
          <span className="max-w-full truncate text-[10.5px] font-semibold text-cream/85 group-hover:text-cream">
            {storyHighlightLabel(story)}
          </span>
        </button>
      ))}
    </div>
  );
}

function storyHighlightLabel(story: Story) {
  const caption = story.caption?.trim();
  if (!caption) return 'Story';
  const words = caption.split(/\s+/).slice(0, 3).join(' ');
  return words.length > 18 ? `${words.slice(0, 17)}…` : words;
}
