import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bookmark,
  Check,
  Flag,
  Heart,
  LockKeyhole,
  MessageCircle,
  MoreHorizontal,
  Send,
  Share2,
  UserMinus,
  UserPlus,
  UsersRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Avatar } from './ui/Avatar';
import { ImageWithFallback } from './ui/ImageWithFallback';
import { Modal } from './ui/Modal';
import { accentGradient, MODE_KIND_META } from '../lib/brand';
import { cn, formatCount, timeAgo } from '../lib/utils';
import type { Post } from '../types';

export function PostCard({ post }: { post: Post }) {
  const {
    state,
    activeLayer,
    activeMode,
    toggleLike,
    addComment,
    toggleSave,
    crossPost,
    followLayer,
    muteLayer,
    blockLayer,
    showToast,
    openReport,
  } = useApp();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAllComments, setShowAllComments] = useState(false);
  const [comment, setComment] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareTargetId, setShareTargetId] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState('');

  if (!state || !activeLayer) return null;
  const layer = state.layers.find((item) => item.id === post.layerId);
  if (!layer) return null;

  const isFollowing = state.followingLayerIds.includes(post.layerId);
  const isMuted = state.mutedLayerIds.includes(post.layerId);
  const isOwn = Boolean(layer.isOwn);
  const isInactiveOwn = isOwn && post.layerId !== activeLayer.id;
  const circle = post.circleId ? state.circles.find((item) => item.id === post.circleId) : undefined;
  const sourceModeKind = layer.modeKind ?? (post.layerId === activeLayer.id ? activeMode?.kind : undefined) ?? 'friends';
  const crossTargets = (state.lifeModes ?? []).filter(
    (mode) => !mode.deactivated && mode.kind !== 'secret' && mode.layerId !== post.layerId,
  );
  const canCrossPost = isOwn && post.audience !== 'circle' && sourceModeKind !== 'secret' && crossTargets.length > 0;

  const openProfile = () => navigate(`/roop/${layer.handle.replace('@', '')}`);

  const guardInactiveOwn = () => {
    if (!isInactiveOwn) return true;
    showToast('Ye doosre mode ki Post hai. Pehle wahi mode on karo, phir interact karo.', 'info');
    return false;
  };

  const submitComment = async () => {
    const text = comment.trim();
    if (!text || postingComment) return;
    if (!guardInactiveOwn()) return;
    setPostingComment(true);
    const posted = await addComment(post.id, text);
    setPostingComment(false);
    if (!posted) return;
    setComment('');
    setShowAllComments(true);
  };

  const handleShareToMode = async () => {
    if (!shareTargetId) {
      setShareError('Pehle ek target mode chuno.');
      return;
    }
    setShareBusy(true);
    setShareError('');
    const result = await crossPost(post.id, shareTargetId);
    setShareBusy(false);
    if (!result.ok) {
      setShareError(result.error ?? 'Cross-mode share nahi hua. Dobara try karo.');
      return;
    }
    setShareOpen(false);
    setShareTargetId('');
  };

  const handleShare = async () => {
    const shareText = `${layer.name} on NOVA: “${post.caption}”`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'NOVA Post', text: shareText });
        return;
      }
      await navigator.clipboard.writeText(shareText);
      showToast('Post ka text copy ho gaya — apne logon ko bhejo!', 'success');
    } catch {
      showToast('Share cancel ho gaya.', 'info');
    }
  };

  const audienceLabel = () => {
    if (post.audience === 'circle') return circle ? `Circle · ${circle.name}` : 'Circles';
    const modeName = state.lifeModes?.find((mode) => mode.layerId === post.layerId)?.name;
    if (sourceModeKind === 'creator' || sourceModeKind === 'campus') {
      return `${modeName ?? (sourceModeKind === 'campus' ? 'Campus' : 'Creator')} · Public`;
    }
    return layer.privacy === 'niji' ? 'Private Followers' : 'Followers';
  };

  const AudienceIcon = post.audience === 'circle' ? LockKeyhole : isFollowing || isOwn ? Check : UserPlus;
  const visibleComments = showAllComments ? post.comments : post.comments.slice(-2);

  return (
    <article className="surface-card relative rounded-[26px] animate-fade-up">
      <div className="flex items-start gap-3 px-4 pb-3 pt-4 sm:px-5">
        <button type="button" onClick={openProfile} aria-label={`${layer.name} ki profile kholo`} className="tap shrink-0 rounded-full">
          <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="md" online={isOwn && state.privacy.onlineStatus} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <button type="button" onClick={openProfile} className="truncate text-left font-display text-[14.5px] font-bold text-cream hover:underline">
              {layer.name}
            </button>
            {layer.verifiedCampus && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-400/15 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                <Check className="size-2.5" strokeWidth={3} /> Campus
              </span>
            )}
            <span className="text-[12px] text-muted">· {timeAgo(post.createdAt)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted">
            <span className="truncate">{layer.handle}</span>
            {post.location && <span className="truncate text-muted/75">· {post.location}</span>}
          </div>
        </div>

        <span
          className={cn(
            'hidden shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold sm:inline-flex',
            post.audience === 'circle'
              ? 'border-pink-400/20 bg-pink-400/10 text-pink-200'
              : 'border-white/[0.08] bg-white/[0.04] text-muted',
          )}
          title={`Audience: ${audienceLabel()}`}
        >
          <AudienceIcon className="size-3" />
          <span className="max-w-[150px] truncate">{audienceLabel()}</span>
        </span>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            aria-label="Post options"
            aria-expanded={menuOpen}
            className="tap grid size-8 place-items-center rounded-full text-muted hover:bg-white/[0.07] hover:text-cream"
          >
            <MoreHorizontal className="size-5" />
          </button>
          {menuOpen && (
            <>
              <button type="button" aria-label="Menu band karo" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-40 cursor-default" />
              <div className="glass-strong absolute right-0 top-9 z-50 w-52 rounded-2xl border border-white/10 p-1.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)] animate-scale-in">
                {!isOwn ? (
                  <>
                    <MenuItem
                      icon={isFollowing ? UserMinus : UserPlus}
                      label={isFollowing ? 'Unfollow' : 'Follow'}
                      onClick={() => {
                        followLayer(post.layerId);
                        setMenuOpen(false);
                      }}
                    />
                    <MenuItem
                      icon={isMuted ? Volume2 : VolumeX}
                      label={isMuted ? 'Unmute' : 'Mute'}
                      hint="Unhe pata nahi chalega"
                      onClick={() => {
                        muteLayer(post.layerId);
                        setMenuOpen(false);
                      }}
                    />
                    <MenuItem
                      icon={Flag}
                      label="Report karo"
                      onClick={() => {
                        openReport({ targetType: 'post', targetId: post.id, label: `${layer.name} ki Post` });
                        setMenuOpen(false);
                      }}
                    />
                    <div className="my-1 border-t border-white/[0.06]" />
                    <MenuItem
                      icon={Flag}
                      label="Block"
                      hint="Block — content aur Chat band"
                      danger
                      onClick={() => {
                        blockLayer(post.layerId);
                        setMenuOpen(false);
                      }}
                    />
                  </>
                ) : (
                  <>
                    <MenuItem
                      icon={UsersRound}
                      label="Mera Profile kholo"
                      onClick={() => {
                        setMenuOpen(false);
                        openProfile();
                      }}
                    />
                    <MenuItem
                      icon={Share2}
                      label="Post share karo"
                      onClick={() => {
                        setMenuOpen(false);
                        void handleShare();
                      }}
                    />
                    <MenuItem
                      icon={Share2}
                      label="Share to another mode"
                      hint={
                        post.audience === 'circle'
                          ? 'Circle Post share nahi ho sakti'
                          : sourceModeKind === 'secret'
                            ? 'Secret content share nahi hoti'
                            : canCrossPost
                              ? 'Explicit confirmation ke saath'
                              : 'Koi doosra mode available nahi'
                      }
                      disabled={!canCrossPost}
                      onClick={() => {
                        setMenuOpen(false);
                        if (!canCrossPost) {
                          if (post.audience === 'circle') showToast('Circle-only Post doosre mode par share nahi ho sakti.', 'info');
                          else if (sourceModeKind === 'secret') showToast('Secret mode ki content share nahi ho sakti.', 'info');
                          else showToast('Abhi koi doosra mode available nahi hai.', 'info');
                          return;
                        }
                        setShareTargetId('');
                        setShareError('');
                        setShareOpen(true);
                      }}
                    />
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {isOwn && post.sharedFromPostId && (
        <div className="flex items-center gap-2 border-b border-white/[0.05] bg-white/[0.025] px-4 py-2 text-[10.5px] font-medium text-muted sm:px-5">
          <Share2 className="size-3 shrink-0 text-primary-soft" />
          Aapne ye Post doosre mode se yahan share ki hai.{' '}
          <span className="text-muted/70">Ye note sirf aapko dikhta hai — audience ko source mode nahi pata chalta.</span>
        </div>
      )}

      {post.video ? (
        <div className="relative bg-black">
          <video src={post.video} controls playsInline className="max-h-[560px] w-full bg-black object-contain" />
        </div>
      ) : post.image ? (
        <ImageWithFallback
          src={post.image}
          alt={post.imageAlt || post.caption || 'NOVA Post'}
          className="aspect-[4/3] w-full"
          fallbackGradient={layer.avatarGradient}
        />
      ) : (
        <div className={cn('relative flex min-h-[280px] flex-col justify-between overflow-hidden bg-gradient-to-br p-6 sm:min-h-[320px] sm:p-7', post.gradient ?? layer.avatarGradient)}>
          <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_18%_18%,white,transparent_34%),radial-gradient(circle_at_82%_78%,white,transparent_30%)]" />
          <span className="relative text-[10px] font-bold uppercase tracking-[0.24em] text-white/70">NOVA · Post</span>
          <p className="relative my-5 max-w-[92%] font-display text-[22px] font-extrabold leading-[1.2] tracking-tight text-white drop-shadow-sm sm:text-[28px] balance">
            {post.caption}
          </p>
          <div className="relative flex items-center gap-2 text-[11px] font-semibold text-white/80">
            <span className="h-px w-6 bg-white/50" />
            {layer.name} · {layer.handle}
          </div>
        </div>
      )}

      <div className="px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              if (!guardInactiveOwn()) return;
              toggleLike(post.id);
            }}
            aria-label={post.likedByMe ? 'Unlike' : 'Like karo'}
            aria-pressed={post.likedByMe}
            disabled={isInactiveOwn}
            className={cn(
              'tap inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-bold transition',
              post.likedByMe ? 'text-pink-400' : 'text-muted hover:bg-white/[0.05] hover:text-cream',
              isInactiveOwn && 'cursor-not-allowed opacity-50 hover:bg-transparent',
            )}
          >
            <Heart className={cn('size-[21px] transition-transform', post.likedByMe && 'scale-110 fill-pink-500 text-pink-500')} />
            {formatCount(post.likes)}
            <span className="hidden sm:inline">Like</span>
          </button>
          <button
            type="button"
            onClick={() => document.getElementById(`comment-${post.id}`)?.focus()}
            className="tap inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-bold text-muted transition hover:bg-white/[0.05] hover:text-cream"
            aria-label="Comments dekho ya likho"
          >
            <MessageCircle className="size-[20px]" />
            {post.comments.length}
            <span className="hidden sm:inline">Comments</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="tap inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-bold text-muted transition hover:bg-white/[0.05] hover:text-cream"
            aria-label="Share Post"
          >
            <Send className="size-[19px]" />
            <span className="hidden sm:inline">Share</span>
          </button>
          <button
            type="button"
            onClick={() => toggleSave(post.id)}
            aria-label={post.saved ? 'Remove from Saved' : 'Save'}
            aria-pressed={post.saved}
            disabled={isInactiveOwn}
            className={cn(
              'tap ml-auto inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-bold transition hover:bg-white/[0.05]',
              post.saved ? 'text-amber-300' : 'text-muted hover:text-cream',
              isInactiveOwn && 'cursor-not-allowed opacity-50 hover:bg-transparent',
            )}
          >
            <Bookmark className={cn('size-[20px]', post.saved && 'fill-amber-300')} />
            <span className="hidden sm:inline">{post.saved ? 'Saved' : 'Save'}</span>
          </button>
        </div>

        <div className="mt-2.5 flex items-start gap-2 text-[13.5px] leading-relaxed">
          <p className="min-w-0 flex-1 text-cream/95 pretty">
            <button type="button" onClick={openProfile} className="mr-1.5 font-display font-bold text-cream hover:underline">
              {layer.name}
            </button>
            {post.image || post.video ? post.caption : null}
          </p>
        </div>

        {post.interests.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {post.interests.map((interest) => (
              <button
                key={interest}
                type="button"
                onClick={() => navigate(`/khoj?ruchi=${encodeURIComponent(interest)}`)}
                className="rounded-full bg-white/[0.045] px-2 py-0.5 text-[10.5px] font-semibold text-sky-200/85 transition hover:bg-sky-400/15 hover:text-sky-100"
              >
                #{interest}
              </button>
            ))}
          </div>
        )}

        {post.comments.length > 0 && (
          <div className="mt-3.5 space-y-2">
            {post.comments.length > 2 && (
              <button
                type="button"
                onClick={() => setShowAllComments((value) => !value)}
                className="text-xs font-semibold text-muted transition hover:text-cream"
              >
                {showAllComments ? 'Kam comments dikhao' : `Saari ${post.comments.length} Comments dekho`}
              </button>
            )}
            {visibleComments.map((item) => {
              const commentLayer = state.layers.find((layerItem) => layerItem.id === item.layerId);
              if (!commentLayer) return null;
              return (
                <div key={item.id} className="flex items-start gap-2 rounded-2xl bg-white/[0.028] px-3 py-2">
                  <Avatar name={commentLayer.name} gradient={commentLayer.avatarGradient} initials={commentLayer.initials} size="xs" className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] leading-relaxed text-cream/90">
                      <button
                        type="button"
                        onClick={() => navigate(`/roop/${commentLayer.handle.replace('@', '')}`)}
                        className="mr-1.5 font-bold text-cream hover:underline"
                      >
                        {commentLayer.name}
                      </button>
                      {item.text}
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted/70">{timeAgo(item.createdAt)}</p>
                  </div>
                  {item.layerId !== activeLayer.id && (
                    <button
                      type="button"
                      onClick={() =>
                        openReport({ targetType: 'comment', targetId: item.id, label: `${commentLayer.name} ka Comment` })
                      }
                      aria-label={`${commentLayer.name} ka Comment report karo`}
                      title="Report karo"
                      className="tap mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-muted/55 transition hover:bg-white/[0.06] hover:text-rose-200"
                    >
                      <Flag className="size-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-3 flex items-center gap-2">
          <Avatar name={activeLayer.name} gradient={activeLayer.avatarGradient} initials={activeLayer.initials} size="xs" />
          <div className="relative min-w-0 flex-1">
            <input
              id={`comment-${post.id}`}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void submitComment();
                }
              }}
              placeholder={
                isInactiveOwn
                  ? 'Doosre mode ki Post — comment ke liye wahi mode on karo'
                  : `Comment likho as ${activeLayer.name}...`
              }
              disabled={isInactiveOwn}
              aria-label="Comment likho"
              className="h-10 w-full rounded-full border border-white/[0.07] bg-white/[0.035] pl-4 pr-11 text-[13px] text-cream placeholder:text-muted/60 transition focus:border-primary/45 focus:bg-white/[0.055] disabled:cursor-not-allowed disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => void submitComment()}
              disabled={!comment.trim() || postingComment}
              aria-label="Comment post karo"
              className={cn(
                'tap absolute right-1 top-1 grid size-8 place-items-center rounded-full transition',
                comment.trim() ? 'bg-primary text-white hover:bg-primary-strong' : 'text-muted/40',
              )}
            >
              <Send className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
      <Modal
        open={shareOpen}
        onClose={() => {
          if (shareBusy) return;
          setShareOpen(false);
        }}
        title="Share to another mode?"
        subtitle="Ye Post target mode ki apni identity se ek nayi copy banegi. Auto cross-post nahi hota — aapko explicitly confirm karna hoga."
        size="md"
      >
        <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted/70">Original Post</p>
            <p className="mt-1.5 line-clamp-2 text-[12.5px] font-semibold text-cream">{post.caption || 'Media Post'}</p>
            <p className="mt-1 text-[10.5px] text-muted">
              Source: {layer.name} ({layer.handle}) · {sourceModeKind === 'custom' ? 'Custom mode' : MODE_KIND_META[sourceModeKind]?.label ?? 'Mode'} mode
            </p>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Kis mode par share karna hai?</p>
            <div className="space-y-2">
              {crossTargets.map((mode) => {
                const targetLayer = state.layers.find((item) => item.id === mode.layerId);
                const selected = shareTargetId === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      setShareTargetId(mode.id);
                      setShareError('');
                    }}
                    aria-pressed={selected}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition',
                      selected ? 'border-primary/55 bg-primary/12' : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.055]',
                    )}
                  >
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-base', accentGradient(mode.accent))}>
                      {mode.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-extrabold text-cream">{mode.name}</span>
                      <span className="block truncate text-[10.5px] text-muted">
                        {targetLayer ? `${targetLayer.name} · ${targetLayer.handle} · ` : ''}
                        {targetLayer?.privacy === 'khula' ? 'Public' : 'Private'} · {targetLayer?.followers ?? 0} followers
                      </span>
                    </span>
                    <span
                      className={cn(
                        'grid size-5 shrink-0 place-items-center rounded-full border',
                        selected ? 'border-primary bg-primary text-white' : 'border-white/20',
                      )}
                    >
                      {selected && <Check className="size-3" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {shareTargetId && (
            <div className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.08] p-3.5 text-[11.5px] leading-relaxed text-amber-100">
              <p className="font-bold">Dhyan se confirm karo</p>
              <p className="mt-1">
                {(() => {
                  const target = crossTargets.find((mode) => mode.id === shareTargetId);
                  const targetLayer = state.layers.find((item) => item.id === target?.layerId);
                  return `Ye Post “${target?.name ?? 'target'}” mode mein ${targetLayer?.name ?? ''} (${targetLayer?.handle ?? ''}) ki identity se publish hogi. ${
                    targetLayer?.privacy === 'khula'
                      ? 'Target Profile public hai, isliye ye copy zyada logon ko dikh sakti hai.'
                      : 'Sirf target ke approved followers isse dekh payenge.'
                  } Original Post apne source mode mein hi rahegi.`;
                })()}
              </p>
            </div>
          )}

          {shareError && (
            <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-semibold text-rose-200" role="alert">
              {shareError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setShareOpen(false)}
              disabled={shareBusy}
              className="tap rounded-xl border border-white/[0.08] px-4 py-2.5 text-[12.5px] font-bold text-muted hover:text-cream disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleShareToMode()}
              disabled={!shareTargetId || shareBusy}
              className="tap inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-4 py-2.5 text-[12.5px] font-extrabold text-white shadow-[0_12px_28px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Share2 className="size-4" />
              {shareBusy ? 'Share ho raha hai...' : 'Confirm & share'}
            </button>
          </div>
        </div>
      </Modal>
    </article>
  );
}

function MenuItem({
  icon: Icon,
  label,
  hint,
  onClick,
  danger,
  disabled,
}: {
  icon: typeof Heart;
  label: string;
  hint?: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition',
        danger ? 'text-rose-300 hover:bg-rose-500/10' : 'text-cream hover:bg-white/[0.06]',
        disabled && 'cursor-not-allowed opacity-55 hover:bg-transparent',
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {hint && <span className="mt-0.5 block text-[10px] font-medium text-muted">{hint}</span>}
      </span>
    </button>
  );
}
