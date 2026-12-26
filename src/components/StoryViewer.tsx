import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Eye, Flag, Send, Sparkles, X } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Avatar } from './ui/Avatar';
import { ImageWithFallback } from './ui/ImageWithFallback';
import { cn, timeAgo } from '../lib/utils';

export function StoryViewer({
  storyId,
  onClose,
  onStoryChange,
}: {
  storyId: string | null;
  onClose: () => void;
  onStoryChange: (storyId: string) => void;
}) {
  const { state, activeLayer, activeMode, markStorySeen, showToast, startConversationWithLayer, sendMessage, openReport } = useApp();
  const [reply, setReply] = useState('');
  const modeKind = activeMode?.kind ?? 'friends';

  const visibleStories = useMemo(() => {
    if (!state || !activeLayer) return [];
    const ownLayerIds = new Set(state.layers.filter((layer) => layer.isOwn).map((layer) => layer.id));
    const own = state.stories.filter((story) => story.layerId === activeLayer.id);
    const others = state.stories.filter((story) => {
      if (ownLayerIds.has(story.layerId)) return false;
      if (state.blockedLayerIds.includes(story.layerId) || state.mutedLayerIds.includes(story.layerId)) return false;
      if (story.expiresAt <= Date.now()) return false;
      const storyLayer = state.layers.find((item) => item.id === story.layerId);
      if (!storyLayer || storyLayer.modeKind === 'secret') return false;
      if (modeKind === 'campus') return storyLayer.modeKind === 'campus' || Boolean(storyLayer.verifiedCampus);
      if (modeKind === 'creator') return storyLayer.modeKind === 'creator' || storyLayer.privacy === 'khula';
      return true;
    });
    return [...own, ...others];
  }, [state, activeLayer, modeKind]);

  const index = storyId ? visibleStories.findIndex((story) => story.id === storyId) : -1;
  const story = index >= 0 ? visibleStories[index] : null;
  const layer = story && state ? state.layers.find((item) => item.id === story.layerId) : null;

  const goNext = () => {
    if (index < 0) return;
    if (index >= visibleStories.length - 1) {
      onClose();
      return;
    }
    const next = visibleStories[index + 1];
    if (next) onStoryChange(next.id);
  };

  const goPrev = () => {
    if (index <= 0) return;
    const prev = visibleStories[index - 1];
    if (prev) onStoryChange(prev.id);
  };

  useEffect(() => {
    if (!story) return;
    markStorySeen(story.id);
    setReply('');
  }, [story, markStorySeen]);

  useEffect(() => {
    if (!storyId) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') goNext();
      if (event.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  });

  if (!story || !layer || !state) return null;

  const isOwn = layer.isOwn;
  const duration = story.video ? 8 : 5;

  const submitReply = async (event: FormEvent) => {
    event.preventDefault();
    const text = reply.trim();
    if (!text) return;
    if (isOwn) {
      showToast('Yeh aapki hi Story hai 😄', 'info');
      return;
    }
    const existing = state.conversations.find(
      (conversation) => conversation.kind === 'dm' && conversation.layerId === layer.id && conversation.myLayerId === activeLayer?.id,
    );
    if (existing?.request) {
      showToast(`Pehle ${layer.name} ki Message Request accept karo, phir Story reply bhejo.`, 'info');
      return;
    }
    const conversationId = await startConversationWithLayer(layer.id);
    if (conversationId) {
      sendMessage(conversationId, `Story reply: ${text}`);
      showToast(`Reply ${layer.name} ki Chat mein bhej diya.`, 'success');
      setReply('');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/92 p-0 backdrop-blur-xl sm:p-6" role="dialog" aria-modal="true" aria-label={`${layer.name} ki Story`}>
      <button type="button" aria-label="Close Story" onClick={onClose} className="absolute inset-0 cursor-default" />

      <div className="relative z-10 flex h-dvh w-full max-w-[440px] flex-col overflow-hidden bg-[#101019] animate-fade-in sm:h-[min(880px,92dvh)] sm:rounded-[30px] sm:border sm:border-white/10 sm:shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)]">
        <div className="absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/75 via-black/30 to-transparent px-3 pb-8 pt-3">
          <div className="flex gap-1.5">
            {visibleStories.map((item, itemIndex) => (
              <div key={item.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25">
                {itemIndex < index && <div className="h-full w-full rounded-full bg-white" />}
                {itemIndex === index && (
                  <div
                    key={`${story.id}-${index}`}
                    className="story-progress h-full rounded-full bg-white"
                    style={{ '--story-duration': `${duration}s` } as CSSProperties}
                    onAnimationEnd={goNext}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-white">{layer.name}</p>
              <p className="flex items-center gap-1 text-[11px] text-white/70">
                <Sparkles className="size-3" /> {activeMode?.name ?? 'Friends'} mode · Story · {timeAgo(story.createdAt)}
                {layer.verifiedCampus && <span className="ml-1 text-sky-300">· Campus verified</span>}
              </p>
            </div>
            {isOwn && (
              <span className="hidden items-center gap-1 rounded-full bg-white/15 px-2 py-1 text-[10px] font-semibold text-white/85 backdrop-blur sm:inline-flex">
                <Eye className="size-3" /> Aapki Story
              </span>
            )}
            {!isOwn && (
              <button
                type="button"
                onClick={() => openReport({ targetType: 'story', targetId: story.id, label: `${layer.name} ki Story` })}
                aria-label="Story report karo"
                title="Story report karo"
                className="tap grid size-9 place-items-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-rose-500/35"
              >
                <Flag className="size-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Band karo"
              className="tap grid size-9 place-items-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20"
            >
              <X className="size-4.5" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 overflow-hidden">
          {story.video ? (
            <video src={story.video} autoPlay playsInline controls className="size-full bg-black object-contain" />
          ) : (
            <ImageWithFallback
              src={story.image}
              alt={story.caption}
              fallbackGradient={story.gradient ?? 'from-violet-600 via-fuchsia-600 to-sky-500'}
              className="size-full"
              eager
            />
          )}
          {!story.image && !story.video && (
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-end p-6 pb-32">
              <p className="font-display text-3xl font-extrabold leading-tight text-white drop-shadow-lg balance">{story.caption}</p>
              <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.24em] text-white/65">NOVA · {layer.handle}</p>
            </div>
          )}
          {story.image && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent px-4 pb-24 pt-16">
              <p className="text-[15px] font-semibold leading-snug text-white drop-shadow">{story.caption}</p>
            </div>
          )}
          {story.video && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/80 to-transparent px-4 pb-24 pt-12">
              <p className="text-[15px] font-semibold leading-snug text-white drop-shadow">{story.caption}</p>
            </div>
          )}

          <button type="button" onClick={goPrev} aria-label="Previous Story" className="absolute inset-y-24 left-0 z-20 flex w-1/3 items-center justify-start pl-2 text-white/0 transition hover:text-white/80">
            <span className="grid size-8 place-items-center rounded-full bg-black/25 backdrop-blur"><ChevronLeft className="size-4.5" /></span>
          </button>
          <button type="button" onClick={goNext} aria-label="Next Story" className="absolute inset-y-24 right-0 z-20 flex w-1/3 items-center justify-end pr-2 text-white/0 transition hover:text-white/80">
            <span className="grid size-8 place-items-center rounded-full bg-black/25 backdrop-blur"><ChevronRight className="size-4.5" /></span>
          </button>
        </div>

        <div className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/85 to-transparent px-3 pb-4 pt-8">
          {isOwn ? (
            <div className="flex items-center justify-between gap-2 rounded-full border border-white/15 bg-black/35 px-4 py-2.5 backdrop-blur-xl">
              <span className="text-xs text-white/80">Yeh aapki Story hai — apne log dekh rahe hain.</span>
              <span className="rounded-full bg-emerald-400/20 px-2.5 py-1 text-[10px] font-bold text-emerald-200">Live · 24h</span>
            </div>
          ) : (
            <form onSubmit={submitReply} className="flex items-center gap-2">
              <input
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                placeholder={`${layer.name.split(' ')[0]} ko Story reply bhejo...`}
                aria-label="Story reply"
                className="h-11 min-w-0 flex-1 rounded-full border border-white/15 bg-black/40 px-4 text-sm text-white placeholder:text-white/55 backdrop-blur-xl focus:border-white/35"
              />
              <button
                type="submit"
                disabled={!reply.trim()}
                aria-label="Reply bhejo"
                className={cn(
                  'tap grid size-11 shrink-0 place-items-center rounded-full transition',
                  reply.trim() ? 'bg-white text-[#11111a] hover:bg-white/90' : 'bg-white/15 text-white/40',
                )}
              >
                <Send className="size-4.5" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
