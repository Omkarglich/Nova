import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  EyeOff,
  Heart,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { cn, formatCount, timeAgo } from '../lib/utils';
import type { Thread } from '../types';

type AnonymousTab = 'sab' | 'trending' | 'mere';

const THREAD_TAGS = ['Campus Life', 'Exams', 'Hostel', 'Placement', 'Relationships', 'Events', 'General'];

export function AnonymousPage() {
  const { state, activeMode, switchMode, createThread } = useApp();
  const navigate = useNavigate();
  const secretMode = (state?.lifeModes ?? []).find((mode) => mode.kind === 'secret' && !mode.deactivated);
  const isSecretMode = activeMode?.kind === 'secret';
  const [tab, setTab] = useState<AnonymousTab>('sab');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tag, setTag] = useState(THREAD_TAGS[0]);
  const [error, setError] = useState('');

  const allThreads = useMemo(() => state?.threads ?? [], [state]);

  const visibleThreads = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = allThreads.filter((thread) => {
      if (tab === 'mere' && !thread.isOwn) return false;
      if (!needle) return true;
      return (
        thread.title.toLowerCase().includes(needle) ||
        thread.body.toLowerCase().includes(needle) ||
        thread.tag.toLowerCase().includes(needle) ||
        thread.alias.toLowerCase().includes(needle)
      );
    });
    if (tab === 'trending') return [...filtered].sort((a, b) => b.upvotes - a.upvotes || b.replies.length - a.replies.length);
    return [...filtered].sort((a, b) => b.createdAt - a.createdAt);
  }, [allThreads, query, tab]);

  if (!state) return null;

  if (!isSecretMode) {
    return (
      <div className="mx-auto max-w-xl">
        <section className="surface-card rounded-[28px] p-6 text-center sm:p-8">
          <span className="mx-auto grid size-16 place-items-center rounded-[22px] bg-gradient-to-br from-slate-500 via-slate-600 to-slate-800 text-3xl shadow-xl">
            🎭
          </span>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-slate-400/25 bg-slate-500/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-200">
            <EyeOff className="size-3" /> Sirf Secret mode mein
          </span>
          <h2 className="mt-3 font-display text-xl font-extrabold text-cream">Anonymous discussions Secret mode mein hoti hain</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            Abhi aap <span className="font-bold text-cream">{activeMode?.name ?? 'Friends'} mode</span> mein ho. Anonymous posts bina naam ke
            hoti hain, isliye NOVA unhe sirf Secret mode ki alag pehchaan se jodta hai — aapka named Profile yahan kabhi expose nahi hota.
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
            {secretMode && (
              <button
                type="button"
                onClick={() => {
                  void switchMode(secretMode.id);
                }}
                className="tap inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-slate-500 via-slate-600 to-slate-800 px-5 text-xs font-extrabold text-white hover:brightness-110"
              >
                🎭 Secret mode on karo
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="tap inline-flex h-11 items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 text-xs font-bold text-cream hover:bg-white/[0.06]"
            >
              Wapas Home
            </button>
          </div>
          <p className="mt-4 text-[10.5px] text-muted/70">Mode switcher se kabhi bhi Secret mode on kar sakte ho.</p>
        </section>
      </div>
    );
  }

  const myThreadsCount = allThreads.filter((thread) => thread.isOwn).length;
  const totalReplies = allThreads.reduce((total, thread) => total + thread.replies.length, 0);
  const hasFilters = Boolean(query.trim()) || tab !== 'sab';

  const openModal = () => {
    setTitle('');
    setBody('');
    setTag(THREAD_TAGS[0]);
    setError('');
    setModalOpen(true);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (title.trim().length < 8) {
      setError('Sawal ka title thoda detail mein likho (kam se kam 8 letters).');
      return;
    }
    if (body.trim().length < 15) {
      setError('Thodi aur detail do (kam se kam 15 letters) — tab log better jawab denge.');
      return;
    }
    const id = createThread({ title: title.trim(), body: body.trim(), tag });
    if (!id) {
      setError('Thread post nahi ho saka. Dobara try karo.');
      return;
    }
    setModalOpen(false);
    navigate(`/gumnaam/${id}`);
  };

  const clearFilters = () => {
    setQuery('');
    setTab('sab');
  };

  const tabs: Array<{ id: AnonymousTab; label: string; icon: ReactNode; count: number }> = [
    { id: 'sab', label: 'Naye Threads', icon: <Sparkles className="size-4" />, count: allThreads.length },
    { id: 'trending', label: 'Trending', icon: <TrendingUp className="size-4" />, count: allThreads.length },
    { id: 'mere', label: 'Mere Threads', icon: <EyeOff className="size-4" />, count: myThreadsCount },
  ];

  return (
    <div className="mx-auto max-w-[1120px] space-y-5">
      <section className="relative overflow-hidden rounded-[30px] border border-white/[0.07] bg-gradient-to-br from-[#12251f] via-[#121a20] to-[#151527] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 size-56 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200">
              <EyeOff className="size-3" /> Anonymous · Ask without a name
            </span>
            <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-cream sm:text-[32px] balance">
              Naam chhupa. <span className="bg-gradient-to-r from-emerald-300 via-teal-200 to-sky-300 bg-clip-text text-transparent">Chat sacchi.</span>
            </h2>
            <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted pretty">
              Placement stress, hostel mess, situationships ya 2 AM ke overthinking — jo cheez dil mein hai, woh bina pehchaan ke poochho. Aur
              har thread mein ek naya <span className="font-semibold text-cream">Anonymous Name</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={openModal}
            className="tap inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 text-xs font-extrabold text-emerald-950 shadow-[0_14px_36px_-14px_rgba(52,211,153,0.8)] hover:brightness-110"
          >
            <Plus className="size-4" /> Naya Anonymous question
          </button>
        </div>

        <div className="relative mt-6 grid grid-cols-3 gap-2.5">
          <AnonymousStat icon={<EyeOff className="size-4" />} value={`${allThreads.length}`} label="Anonymous Threads" hint={`${totalReplies} replies`} />
          <AnonymousStat icon={<Sparkles className="size-4" />} value={`${myThreadsCount}`} label="Aapke Threads" hint="Aapne jo poochha" />
          <AnonymousStat icon={<ShieldCheck className="size-4" />} value="1 thread = 1 naam" label="Naya Anonymous Name" hint="Threads aapas mein link nahi" />
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
          <div className="min-w-0 space-y-4">
            <div className="space-y-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
                  {tabs.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      aria-pressed={tab === item.id}
                      className={cn(
                        'tap inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-[11.5px] font-bold transition',
                        tab === item.id ? 'bg-white/[0.1] text-cream shadow-sm' : 'text-muted hover:text-cream',
                      )}
                    >
                      <span className={cn(tab === item.id && 'text-emerald-300')}>{item.icon}</span>
                      {item.label}
                      <span className={cn('rounded-full px-1.5 py-0.5 text-[9px] font-extrabold', tab === item.id ? 'bg-emerald-400/20 text-emerald-200' : 'bg-white/[0.06] text-muted')}>
                        {item.count}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-[230px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Thread dhoondo..."
                    aria-label="Anonymous thread search karo"
                    className="h-10 w-full rounded-xl border border-white/[0.07] bg-white/[0.035] pl-9 pr-9 text-xs text-cream placeholder:text-muted/60 transition focus:border-emerald-400/45"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Search saaf karo"
                      className="tap absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-white/[0.07] text-muted hover:text-cream"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {visibleThreads.length === 0 ? (
              <EmptyState
                icon={tab === 'mere' && !query.trim() ? <EyeOff className="size-6" /> : <Search className="size-6" />}
                tone="emerald"
                title={
                  tab === 'mere' && !query.trim()
                    ? 'Aapne abhi koi Anonymous thread nahi banaya'
                    : tab === 'trending'
                      ? 'Abhi koi trending thread nahi'
                      : 'Is filter se koi thread nahi mila'
                }
                text={
                  tab === 'mere' && !query.trim()
                    ? 'Pehla sawal aap poochho — bina naam ke. Aapka Anonymous Name sirf us thread mein dikhega, baaki kisi ko aapki pehchaan nahi milegi.'
                    : 'Filter badlo ya search saaf karke saare threads dobara dekho. Ya ek naya Anonymous question poochho.'
                }
                action={
                  hasFilters && !(tab === 'mere' && !query.trim()) ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="tap inline-flex items-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-cream hover:bg-white/[0.08]"
                    >
                      Filters saaf karo
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={openModal}
                      className="tap inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-xs font-extrabold text-emerald-950 hover:brightness-110"
                    >
                      <Plus className="size-4" /> Naya Anonymous question
                    </button>
                  )
                }
              />
            ) : (
              <div className="space-y-3">
                {visibleThreads.map((thread) => (
                  <ThreadCard key={thread.id} thread={thread} onOpen={() => navigate(`/gumnaam/${thread.id}`)} />
                ))}
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <div className="sticky top-[84px] space-y-4">
              <section className="rounded-[24px] border border-emerald-400/15 bg-emerald-400/[0.05] p-4">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
                    <EyeOff className="size-4" />
                  </span>
                  <h3 className="text-xs font-extrabold text-cream">Anonymous kaise kaam karta hai?</h3>
                </div>
                <ol className="mt-3 space-y-2.5">
                  {[
                    { n: '1', t: 'Thread kholo ya banao', d: 'Koi bhi sawal poochho — bina naam ke, bina jhijhak.' },
                    { n: '2', t: 'Naya Anonymous Name milta hai', d: 'Har thread ke liye alag alias — do threads aapas mein link nahi hote.' },
                    { n: '3', t: 'Support karo, jawab do', d: 'Support dabao ya jawab likho. Aapki asli pehchaan kabhi nahi dikhti.' },
                  ].map((step) => (
                    <li key={step.n} className="flex items-start gap-2.5 rounded-2xl bg-black/15 px-3 py-2.5">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-[10px] font-extrabold text-emerald-200">{step.n}</span>
                      <div>
                        <p className="text-xs font-bold text-cream">{step.t}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{step.d}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="surface-card rounded-[24px] p-4">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
                    <MessageCircle className="size-4" />
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-cream">Aapke Threads</h3>
                    <p className="mt-0.5 text-[10.5px] text-muted">Aapne ab tak {myThreadsCount} sawal poochhe hain</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTab('mere');
                    setQuery('');
                  }}
                  className="tap mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-[11px] font-bold text-emerald-200 hover:bg-emerald-400/20"
                >
                  Mere threads dekho <ArrowRight className="size-3.5" />
                </button>
              </section>

              <section className="rounded-[24px] border border-white/[0.06] bg-white/[0.025] p-4">
                <div className="flex items-center gap-2 text-emerald-200">
                  <ShieldCheck className="size-4" />
                  <h3 className="text-xs font-extrabold text-cream">Safety promise</h3>
                </div>
                <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                  Anonymous ka matlab badtameezi nahi. Har thread par NOVA ke rules lagte hain. Harassment, doxxing ya personal attacks par Report bhejo — Moderator action lega.
                </p>
              </section>
            </div>
          </aside>
        </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Naya Anonymous question"
        subtitle="Bina naam ke poochho. Aapka Anonymous Name sirf is thread ke liye hoga."
        size="lg"
      >
        <form onSubmit={submit} className="space-y-4 px-5 py-5 sm:px-6">
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] px-3.5 py-3">
            <EyeOff className="mt-0.5 size-4 shrink-0 text-emerald-300" />
            <p className="text-[11.5px] leading-relaxed text-muted">
              <span className="font-bold text-cream">Aapki pehchaan hidden rahegi.</span> Aapka Profile name, handle ya photo kabhi nahi dikhega. Thread post hone ke baad aapko ek naya
              Anonymous Name milega — wahi is thread mein aapki pehchaan hogi.
            </p>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Sawal ya topic</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              placeholder="Jaise: Placement season mein comparison kaise rokein?"
              className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-emerald-400/45"
            />
            <span className="mt-1 block text-right text-[10px] text-muted/70">{title.length}/120</span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Thodi detail do</span>
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={4}
              maxLength={700}
              placeholder="Kya hua, aap kya jaanna chahte ho, aur kis tarah ka jawab chahiye?"
              className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-sm leading-relaxed text-cream placeholder:text-muted/55 transition focus:border-emerald-400/45"
            />
            <span className="mt-1 block text-right text-[10px] text-muted/70">{body.length}/700</span>
          </label>

          <div>
            <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Topic tag</span>
            <div className="flex flex-wrap gap-1.5">
              {THREAD_TAGS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTag(item)}
                  aria-pressed={tag === item}
                  className={cn(
                    'tap rounded-full border px-3 py-1.5 text-[11px] font-semibold transition',
                    tag === item
                      ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-100'
                      : 'border-white/[0.07] bg-white/[0.03] text-muted hover:text-cream',
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-white/[0.06] pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="tap inline-flex h-11 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 text-xs font-bold text-muted hover:text-cream"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tap inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 text-xs font-extrabold text-emerald-950 shadow-[0_14px_34px_-14px_rgba(52,211,153,0.8)] hover:brightness-110"
            >
              <EyeOff className="size-4" /> Anonymous thread post karo
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function AnonymousStat({ icon, value, label, hint }: { icon: ReactNode; value: string; label: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-black/20 px-3 py-3 backdrop-blur">
      <span className="inline-flex items-center gap-1.5 text-emerald-200">
        {icon}
        <span className="font-display text-lg font-extrabold leading-tight text-cream sm:text-xl">{value}</span>
      </span>
      <p className="mt-0.5 text-[11px] font-bold text-cream/90 sm:text-[11.5px]">{label}</p>
      <p className="hidden text-[10px] text-muted/75 sm:block">{hint}</p>
    </div>
  );
}

function ThreadCard({ thread, onOpen }: { thread: Thread; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="surface-card tap group block w-full rounded-[24px] p-4 text-left transition hover:border-emerald-400/25 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
          <span className="size-1.5 rounded-full" style={{ backgroundColor: thread.aliasColor }} />
          {thread.alias}
        </span>
        {thread.isOwn && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[9px] font-bold text-primary-soft">Aapka thread</span>}
        <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[9.5px] font-semibold text-muted">{thread.tag}</span>
        <span className="ml-auto text-[10px] text-muted/70">{timeAgo(thread.createdAt)}</span>
      </div>
      <h4 className="mt-2.5 font-display text-[16px] font-extrabold leading-snug text-cream group-hover:text-emerald-100 sm:text-[17px]">{thread.title}</h4>
      <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted">{thread.body}</p>
      <div className="mt-3 flex items-center gap-3 text-[11px] font-bold text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Heart className={cn('size-3.5', thread.upvoted ? 'fill-pink-400 text-pink-400' : 'text-pink-300')} /> {formatCount(thread.upvotes)} support
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MessageCircle className="size-3.5 text-sky-300" /> {thread.replies.length} jawab
        </span>
        <span className="ml-auto inline-flex items-center gap-1 text-emerald-200/80 transition group-hover:text-emerald-100">
          Thread kholo <ArrowRight className="size-3.5" />
        </span>
      </div>
    </button>
  );
}
