import { useMemo } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';
import { Avatar } from './ui/Avatar';
import { cn } from '../lib/utils';

export function StoryBar() {
  const { state, activeLayer, activeMode } = useApp();
  const { openStory, openComposer } = useUi();
  const modeKind = activeMode?.kind ?? 'friends';

  const stories = useMemo(() => {
    if (!state || !activeLayer) return [];
    const ownLayerIds = new Set(state.layers.filter((layer) => layer.isOwn).map((layer) => layer.id));
    const own = state.stories.filter((story) => story.layerId === activeLayer.id);
    const others = state.stories.filter((story) => {
      if (ownLayerIds.has(story.layerId)) return false;
      if (state.blockedLayerIds.includes(story.layerId) || state.mutedLayerIds.includes(story.layerId)) return false;
      if (story.expiresAt <= Date.now()) return false;
      const layer = state.layers.find((item) => item.id === story.layerId);
      if (!layer || layer.modeKind === 'secret') return false;
      if (modeKind === 'campus') return layer.modeKind === 'campus' || Boolean(layer.verifiedCampus);
      if (modeKind === 'creator') return layer.modeKind === 'creator' || layer.privacy === 'khula';
      return true;
    });
    return [...own, ...others];
  }, [state, activeLayer, modeKind]);

  if (!state || !activeLayer) return null;
  const ownStory = stories.find((story) => story.layerId === activeLayer.id);
  const otherStories = stories.filter((story) => story.layerId !== activeLayer.id);

  return (
    <section className="surface-card rounded-[26px] px-4 py-4 sm:px-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-xl bg-gradient-to-br from-primary/30 to-pink/25 text-primary-soft">
            <Sparkles className="size-3.5" />
          </span>
          <div>
            <h2 className="font-display text-[15px] font-bold leading-tight text-cream">
              {activeMode?.name ?? 'Friends'} mode ki Stories
            </h2>
            <p className="text-[10.5px] font-medium text-muted">
              24 ghante mein gayab · sirf {activeMode?.name ?? 'is'} mode ki identity se
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => openComposer({ mode: 'story' })}
          className="tap inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-[11px] font-bold text-primary-soft hover:bg-primary/20 hover:text-cream"
        >
          <Plus className="size-3.5" /> Story banao
        </button>
      </div>

      <div className="no-scrollbar -mx-1 flex gap-4 overflow-x-auto px-1 pb-1">
        <div className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => (ownStory ? openStory(ownStory.id) : openComposer({ mode: 'story' }))}
              aria-label={ownStory ? 'Aapki Story dekho' : 'Apni pehli Story banao'}
              className="tap block rounded-full p-[2.5px] story-ring"
            >
              <div className="rounded-full bg-ink p-[2px]">
                <Avatar name={activeLayer.name} gradient={activeLayer.avatarGradient} initials={activeLayer.initials} size="lg" />
              </div>
            </button>
            <button
              type="button"
              onClick={() => openComposer({ mode: 'story' })}
              aria-label="Nayi Story banao"
              className="tap absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border-2 border-card bg-primary text-white hover:bg-primary-strong"
            >
              <Plus className="size-3" strokeWidth={3} />
            </button>
          </div>
          <span className="max-w-full truncate text-[10.5px] font-semibold text-cream">Aapki Story</span>
        </div>

        {otherStories.map((story) => {
          const layer = state.layers.find((item) => item.id === story.layerId);
          if (!layer) return null;
          return (
            <button
              key={story.id}
              type="button"
              onClick={() => openStory(story.id)}
              aria-label={`${layer.name} ki Story dekho${story.seen ? '' : ' — naya'}`}
              className="tap flex w-[68px] shrink-0 flex-col items-center gap-1.5"
            >
              <span className={cn('block rounded-full p-[2.5px] transition', story.seen ? 'story-ring-seen' : 'story-ring')}>
                <span className="block rounded-full bg-ink p-[2px]">
                  <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="lg" />
                </span>
              </span>
              <span className={cn('max-w-full truncate text-[10.5px]', story.seen ? 'font-medium text-muted' : 'font-bold text-cream')}>
                {layer.name.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
