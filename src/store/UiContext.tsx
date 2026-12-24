import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ComposerModal, type ComposerPreset } from '../components/ComposerModal';
import { GlossaryModal } from '../components/GlossaryModal';
import { StoryViewer } from '../components/StoryViewer';

interface ComposerState extends ComposerPreset {
  open: boolean;
  mode: 'post' | 'story';
}

interface UiContextValue {
  openComposer: (options?: ComposerPreset & { mode?: 'post' | 'story' }) => void;
  openStory: (storyId: string) => void;
  openGlossary: () => void;
}

const UiContext = createContext<UiContextValue | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [composer, setComposer] = useState<ComposerState>({ open: false, mode: 'post' });
  const [storyId, setStoryId] = useState<string | null>(null);
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  const openComposer = useCallback((options: ComposerPreset & { mode?: 'post' | 'story' } = {}) => {
    setComposer({
      open: true,
      mode: options.mode ?? 'post',
      audience: options.audience,
      circleId: options.circleId,
    });
  }, []);

  const openStory = useCallback((id: string) => setStoryId(id), []);
  const openGlossary = useCallback(() => setGlossaryOpen(true), []);

  const value = useMemo<UiContextValue>(() => ({ openComposer, openStory, openGlossary }), [openComposer, openStory, openGlossary]);

  return (
    <UiContext.Provider value={value}>
      {children}
      <ComposerModal
        open={composer.open}
        onClose={() => setComposer((previous) => ({ ...previous, open: false }))}
        initialMode={composer.mode}
        preset={{ audience: composer.audience, circleId: composer.circleId }}
      />
      <StoryViewer storyId={storyId} onClose={() => setStoryId(null)} onStoryChange={setStoryId} />
      <GlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </UiContext.Provider>
  );
}

export function useUi() {
  const context = useContext(UiContext);
  if (!context) throw new Error('useUi must be used inside UiProvider');
  return context;
}
