import { useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { Modal } from './ui/Modal';
import { GLOSSARY, type GlossaryEntry } from '../lib/brand';
import { cn } from '../lib/utils';

const GROUPS: Array<GlossaryEntry['group'] | 'All'> = ['All', 'Core', 'Content', 'Social', 'Privacy'];

const GROUP_LABEL: Record<GlossaryEntry['group'], string> = {
  Core: 'Core',
  Content: 'Content',
  Social: 'Circles & Anonymous',
  Privacy: 'Privacy',
};

const GROUP_STYLE: Record<GlossaryEntry['group'], string> = {
  Core: 'bg-violet-500/15 text-violet-200 border-violet-400/20',
  Content: 'bg-sky-500/15 text-sky-200 border-sky-400/20',
  Social: 'bg-amber-500/15 text-amber-200 border-amber-400/20',
  Privacy: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/20',
};

export function GlossaryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('All');

  const entries = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return GLOSSARY.filter((entry) => {
      const matchesGroup = group === 'All' || entry.group === group;
      const matchesQuery =
        !needle ||
        entry.term.toLowerCase().includes(needle) ||
        entry.english.toLowerCase().includes(needle) ||
        entry.meaning.toLowerCase().includes(needle);
      return matchesGroup && matchesQuery;
    });
  }, [group, query]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="NOVA Feature Guide"
      subtitle="NOVA features — understand them in 2 minutes. Each feature comes with its common name and a simple meaning."
      size="lg"
    >
      <div className="sticky top-0 z-10 space-y-3 border-b border-white/[0.06] bg-[#171725]/95 px-5 py-4 backdrop-blur-xl sm:px-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search features — like Profile, Post, Story, Privacy..."
            className="h-11 w-full rounded-xl border border-white/[0.07] bg-white/[0.04] pl-10 pr-4 text-sm text-cream placeholder:text-muted/70 transition focus:border-primary/50 focus:bg-white/[0.06]"
            aria-label="Search feature guide"
          />
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {GROUPS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setGroup(item)}
              className={cn(
                'tap shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold',
                group === item
                  ? 'border-primary/50 bg-primary/20 text-cream'
                  : 'border-white/[0.07] bg-white/[0.03] text-muted hover:text-cream',
              )}
            >
              {item === 'All' ? 'All' : GROUP_LABEL[item]}
            </button>
          ))}
        </div>
      </div>

      <div className="px-5 py-4 sm:px-6 sm:py-5">
        {entries.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="grid size-12 place-items-center rounded-2xl bg-white/[0.05] text-muted">
              <BookOpen className="size-5" />
            </div>
            <p className="text-sm font-semibold text-cream">No results found for this name</p>
            <p className="max-w-xs text-xs leading-relaxed text-muted">Try another feature name, or open the “All” tab.</p>
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {entries.map((entry) => (
              <div
                key={entry.term}
                className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5 transition hover:border-white/[0.12] hover:bg-white/[0.045]"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-[15px] font-bold text-cream">{entry.term}</h3>
                  <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold', GROUP_STYLE[entry.group])}>
                    {entry.english}
                  </span>
                </div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{entry.meaning}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
