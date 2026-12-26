import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  EyeOff,
  Flag,
  Heart,
  MessageCircle,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { EmptyState } from '../components/ui/EmptyState';
import { cn, formatCount, pseudonymForThread, timeAgo } from '../lib/utils';
import type { ThreadReply } from '../types';

export function AnonymousThreadPage() {
  const { threadId } = useParams<{ threadId: string }>();
  const navigate = useNavigate();
  const {
    state,
    activeLayer,
    activeMode,
    switchMode,
    toggleThreadUpvote,
    toggleReplyUpvote,
    addReply,
    showToast,
    openReport,
  } = useApp();
  const [draft, setDraft] = useState('');

  const thread = state?.threads.find((item) => item.id === threadId);

  const otherThreads = useMemo(() => {
    if (!state || !thread) return [];
    return state.threads
      .filter((item) => item.id !== thread.id)
      .sort((a, b) => b.upvotes - a.upvotes)
      .slice(0, 4);
  }, [state, thread]);

  if (!state || !activeLayer) return null;

  if (activeMode?.kind !== 'secret') {
    const secretMode = (state.lifeModes ?? []).find((mode) => mode.kind === 'secret' && !mode.deactivated);
    return (
      <div className="mx-auto max-w-xl">
        <section className="surface-card rounded-[28px] p-6 text-center sm:p-8">
          <span className="mx-auto grid size-16 place-items-center rounded-[22px] bg-gradient-to-br from-slate-500 via-slate-600 to-slate-800 text-3xl shadow-xl">
            🎭
          </span>
          <h2 className="mt-4 font-display text-xl font-extrabold text-cream">Ye Anonymous thread Secret mode mein khulta hai</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            Aap abhi <span className="font-bold text-cream">{activeMode?.name ?? 'Friends'} mode</span> mein ho. Anonymous thread ka apna
            alias hota hai jo aapki named Profile se linked nahi dikhta — isliye ise dekhne aur reply karne ke liye Secret mode on karo.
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
            <Link
              to="/"
              className="tap inline-flex h-11 items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 text-xs font-bold text-cream hover:bg-white/[0.06]"
            >
              Wapas Home
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (!thread) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<EyeOff className="size-6" />}
          tone="emerald"
          title="Ye Anonymous thread nahi mila"
          text="Ho sakta hai thread hata diya gaya ho. Anonymous feed mein wapas jao aur kuch aur dhoondo."
          action={
            <Link to="/gumnaam" className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong">
              Anonymous discussions kholo
            </Link>
          }
        />
      </div>
    );
  }

  const ownAlias = thread.isOwn ? { alias: thread.alias, color: thread.aliasColor } : pseudonymForThread(thread.id, thread.alias);

  const submitReply = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    addReply(thread.id, text);
    setDraft('');
  };

  const shareThread = async () => {
    const url = `${window.location.origin}/gumnaam/${thread.id}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Thread ka link copy ho gaya. Apne logon ke saath share karo.', 'success');
    } catch {
      showToast('Link copy nahi ho paya. Address bar se URL copy kar lo.', 'info');
    }
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/gumnaam"
          className="tap inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.035] px-3.5 py-2 text-xs font-bold text-muted hover:text-cream"
        >
          <ArrowLeft className="size-3.5" /> Anonymous discussions
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-[10.5px] font-bold text-emerald-200">
            <EyeOff className="size-3" /> Anonymous thread
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.035] px-3 py-1.5 text-[10.5px] font-bold text-muted">
            <ShieldCheck className="size-3" /> Public feed · Anonymous
          </span>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_310px]">
        <main className="min-w-0 space-y-4">
          <article className="surface-card overflow-hidden rounded-[28px]">
            <div className="h-1.5 bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400" />
            <div className="p-4 sm:p-6">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
                  <span className="size-2 rounded-full" style={{ backgroundColor: thread.aliasColor }} />
                  {thread.alias}
                </span>
                {thread.isOwn && (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[9.5px] font-bold text-primary-soft">Aapka thread</span>
                )}
                <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] font-semibold text-muted">{thread.tag}</span>
                <span className="text-[10.5px] text-muted/70">· {timeAgo(thread.createdAt)}</span>
              </div>

              <h1 className="mt-3 font-display text-xl font-extrabold leading-snug tracking-tight text-cream sm:text-[26px] balance">{thread.title}</h1>
              <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed text-cream/85 pretty">{thread.body}</p>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
                <button
                  type="button"
                  onClick={() => toggleThreadUpvote(thread.id)}
                  aria-pressed={thread.upvoted}
                  className={cn(
                    'tap inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition',
                    thread.upvoted
                      ? 'border border-pink-400/40 bg-pink-400/15 text-pink-100'
                      : 'border border-white/[0.09] bg-white/[0.04] text-cream hover:border-pink-400/30 hover:text-pink-100',
                  )}
                >
                  <Heart className={cn('size-4', thread.upvoted && 'fill-pink-400 text-pink-400')} />
                  {formatCount(thread.upvotes)} Support
                </button>
                <span className="inline-flex items-center gap-1.5 px-2 text-[11.5px] font-semibold text-muted">
                  <MessageCircle className="size-4 text-sky-300" /> {thread.replies.length} jawab
                </span>
                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={shareThread}
                    className="tap inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3.5 text-[11.5px] font-bold text-muted hover:text-cream"
                  >
                    <Share2 className="size-3.5" /> Share
                  </button>
                  <button
                    type="button"
                    onClick={() => openReport({ targetType: 'thread', targetId: thread.id, label: thread.title })}
                    className="tap inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3.5 text-[11.5px] font-bold text-muted hover:border-rose-400/25 hover:text-rose-200"
                  >
                    <Flag className="size-3.5" /> Report
                  </button>
                </div>
              </div>
            </div>
          </article>

          <section className="space-y-3">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-cream">Anonymous Replies</h2>
                    <p className="mt-0.5 text-xs text-muted">
                      Har jawab apne Anonymous Name se aata hai. Aapka naam is thread mein{' '}
                      <span className="font-bold text-emerald-200">{ownAlias.alias}</span> hoga.
                    </p>
                  </div>
                </div>

                {thread.replies.length === 0 ? (
                  <div className="surface-card flex flex-col items-center rounded-[24px] px-6 py-9 text-center">
                    <span className="grid size-12 place-items-center rounded-2xl bg-sky-400/12 text-sky-300">
                      <MessageCircle className="size-5" />
                    </span>
                    <h3 className="mt-3 text-sm font-extrabold text-cream">Abhi koi jawab nahi</h3>
                    <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
                      Pehla jawab aap do — apna experience share karo ya ek helpful suggestion. Neeche likhna shuru karo.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {thread.replies.map((reply) => (
                      <ReplyCard
                        key={reply.id}
                        reply={reply}
                        threadAlias={thread.alias}
                        onUpvote={() => toggleReplyUpvote(thread.id, reply.id)}
                        onReport={() =>
                          openReport({
                            targetType: 'reply',
                            targetId: reply.id,
                            label: `Anonymous jawab — ${reply.alias}`,
                          })
                        }
                      />
                    ))}
                  </div>
                )}
              </section>

              <section className="surface-card rounded-[26px] p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <span className="relative grid size-10 shrink-0 place-items-center rounded-2xl bg-emerald-400/15">
                    <EyeOff className="size-4.5 text-emerald-300" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-cream">
                      Jawab do as <span className="text-emerald-200">{ownAlias.alias}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                      Aapki asli pehchaan, Profile ka naam ya photo kabhi nahi dikhegi. Sirf is thread mein aapka Anonymous Name dikhega.
                    </p>
                  </div>
                </div>
                <form onSubmit={submitReply} className="mt-3.5">
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    rows={3}
                    maxLength={600}
                    placeholder="Apna jawab ya experience likho... (bina kisi personal detail ke)"
                    aria-label="Anonymous reply likho"
                    className="w-full resize-none rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-sm leading-relaxed text-cream placeholder:text-muted/55 transition focus:border-emerald-400/45"
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] text-muted/70">{draft.length}/600 · Rules yaad rakho: koi personal attack nahi.</span>
                    <button
                      type="submit"
                      disabled={!draft.trim()}
                      className={cn(
                        'tap inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition',
                        draft.trim()
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-emerald-950 shadow-[0_12px_30px_-14px_rgba(52,211,153,0.8)] hover:brightness-110'
                          : 'cursor-not-allowed bg-white/[0.05] text-muted',
                      )}
                    >
                      <Send className="size-3.5" /> Anonymous reply bhejo
                    </button>
                  </div>
                </form>
              </section>

          {otherThreads.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-cream">Aur Anonymous Discussions</h2>
                  <p className="mt-0.5 text-xs text-muted">Anonymous feed ke dusre threads.</p>
                </div>
                <Link to="/gumnaam" className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-bold text-emerald-200 hover:text-cream">
                  View all <ArrowRight className="size-3.5" />
                </Link>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {otherThreads.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(`/gumnaam/${item.id}`)}
                    className="surface-card tap group rounded-[22px] p-4 text-left transition hover:border-emerald-400/25"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2 py-0.5 text-[9.5px] font-bold text-emerald-200">
                        <span className="size-1.5 rounded-full" style={{ backgroundColor: item.aliasColor }} />
                        {item.alias}
                      </span>
                      <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[9px] font-semibold text-muted">{item.tag}</span>
                      <span className="ml-auto text-[9.5px] text-muted/70">{timeAgo(item.createdAt)}</span>
                    </div>
                    <h3 className="mt-2 line-clamp-2 font-display text-[14.5px] font-extrabold leading-snug text-cream group-hover:text-emerald-100">{item.title}</h3>
                    <div className="mt-2.5 flex items-center gap-3 text-[10.5px] font-bold text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Heart className={cn('size-3', item.upvoted && 'fill-pink-400 text-pink-400')} /> {formatCount(item.upvotes)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="size-3 text-sky-300" /> {item.replies.length}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </main>

        <aside className="space-y-4">
          <div className="sticky top-[84px] space-y-4">
            <section className="surface-card rounded-[24px] p-4">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-300">
                  <EyeOff className="size-4.5" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate font-display text-sm font-extrabold text-cream">Is thread ka Anonymous Name</h3>
                  <p className="text-[10.5px] text-muted">Sirf isi discussion ke andar use hoga</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <MiniStat label="Support" value={formatCount(thread.upvotes)} />
                <MiniStat label="Jawab" value={`${thread.replies.length}`} />
              </div>
            </section>

            <section className="rounded-[24px] border border-emerald-400/15 bg-emerald-400/[0.05] p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
                  <EyeOff className="size-4" />
                </span>
                <h3 className="text-xs font-extrabold text-cream">Aapki pehchaan yahan</h3>
              </div>
              <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
                {thread.isOwn ? (
                  <>
                    Ye thread aapne banaya hai. Isliye yahan aapka Anonymous Name{' '}
                    <span className="font-bold text-emerald-200">{thread.alias}</span> hai — aur aapke saare jawab bhi isi naam se dikhenge.
                  </>
                ) : (
                  <>
                    Is thread mein aapka Anonymous Name <span className="font-bold text-emerald-200">{ownAlias.alias}</span> hai. Dusre threads mein aapka naam alag hoga — koi aapko link nahi kar sakta.
                  </>
                )}
              </p>
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-black/15 px-3 py-2.5 text-[10.5px] leading-relaxed text-muted">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-300" />
                Apne thread ya jawab mein apna college, hostel, phone number ya kisi aur ki personal info mat likho.
              </div>
            </section>

            <section className="rounded-[24px] border border-white/[0.06] bg-white/[0.025] p-4">
              <div className="flex items-center gap-2 text-sky-200">
                <Sparkles className="size-4" />
                <h3 className="text-xs font-extrabold text-cream">Achhe Anonymous reply ke tips</h3>
              </div>
              <ul className="mt-3 space-y-2 text-[11.5px] leading-relaxed text-muted">
                <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" /> <span>Apna asli experience share karo, advice sirf suni-suni baaton par nahi.</span></li>
                <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" /> <span>Dusron ko judge mat karo — yahan log honest baat karte hain.</span></li>
                <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" /> <span>Serious baat ho toh professional helpline ya counsellor ka support bhi suggest karo.</span></li>
              </ul>
            </section>
          </div>
        </aside>
      </div>
    </div>
  );
}

function ReplyCard({
  reply,
  threadAlias,
  onUpvote,
  onReport,
}: {
  reply: ThreadReply;
  threadAlias: string;
  onUpvote: () => void;
  onReport: () => void;
}) {
  return (
    <article className="surface-card rounded-[22px] p-4 transition hover:border-white/[0.12]">
      <div className="flex items-start gap-3">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-2xl text-sm font-extrabold text-white"
          style={{ background: `linear-gradient(135deg, ${reply.aliasColor}, rgba(255,255,255,0.12))` }}
        >
          {reply.alias.trim().charAt(0).toUpperCase() || 'G'}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-extrabold text-cream">{reply.alias}</span>
            {reply.alias === threadAlias && (
              <span className="rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-wide text-emerald-200">Thread shuru karne wale</span>
            )}
            {reply.isAuthor && reply.alias !== threadAlias && (
              <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-wide text-primary-soft">Thread Author</span>
            )}
            <span className="text-[10px] text-muted/70">· {timeAgo(reply.createdAt)}</span>
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-cream/85 pretty">{reply.text}</p>
          <div className="mt-2.5 flex items-center gap-1">
            <button
              type="button"
              onClick={onUpvote}
              aria-pressed={reply.upvoted}
              className={cn(
                'tap inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold transition',
                reply.upvoted ? 'bg-pink-400/15 text-pink-200' : 'text-muted hover:bg-white/[0.05] hover:text-pink-200',
              )}
            >
              <Heart className={cn('size-3.5', reply.upvoted && 'fill-pink-400 text-pink-400')} /> {formatCount(reply.upvotes)} Helpful
            </button>
            <button
              type="button"
              onClick={onReport}
              className="tap inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-muted/80 transition hover:bg-rose-500/10 hover:text-rose-200"
            >
              <Flag className="size-3" /> Report
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.03] px-3 py-2">
      <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted/70">{label}</p>
      <p className="mt-0.5 font-display text-sm font-extrabold text-cream">{value}</p>
    </div>
  );
}
